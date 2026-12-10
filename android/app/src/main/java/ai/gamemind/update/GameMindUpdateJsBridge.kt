package ai.gamemind.update

import android.webkit.JavascriptInterface
import android.webkit.WebView
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Model-independent update bridge. Downloaded content remains app-private.
 * Approval records review intent only; this bridge never installs or executes content.
 */
class GameMindUpdateJsBridge(
    private val webView: WebView,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val closed = AtomicBoolean(false)
    private val jobs = ConcurrentHashMap<String, Job>()
    private val appContext = webView.context.applicationContext
    private val storageDirectory = File(appContext.filesDir, "update-lab")
    private val downloader by lazy {
        VerifiedUpdateDownloader(
            appContext,
            setOf(
                "github.com",
                "raw.githubusercontent.com",
                "release-assets.githubusercontent.com",
                "objects.githubusercontent.com",
                "huggingface.co",
                "cdn-lfs.huggingface.co",
            )
        )
    }

    @JavascriptInterface
    fun download(requestId: String, id: String, source: String, sha256: String) {
        if (closed.get() || !REQUEST_ID.matches(requestId)) {
            reject(requestId.take(80), "طلب تنزيل غير صالح")
            return
        }
        if (jobs.containsKey(requestId)) {
            reject(requestId, "يوجد طلب تنزيل بهذا المعرّف")
            return
        }
        val job = scope.launch {
            try {
                val artifact = downloader.download(id, source, sha256)
                if (closed.get()) return@launch
                val payload = JSONObject()
                    .put("requestId", requestId)
                    .put("id", artifact.id)
                    .put("fileName", artifact.file.name)
                    .put("sizeBytes", artifact.sizeBytes)
                    .put("sha256", artifact.sha256)
                    .put("verified", true)
                    .put("installed", false)
                    .toString()
                dispatch("_resolveGameMindUpdateDownload", payload)
            } catch (_: CancellationException) {
                // Cancellation is expected when the request or Activity is closed.
            } catch (error: Exception) {
                reject(requestId, error.message ?: "فشل تنزيل التحديث أو التحقق منه")
            } finally {
                jobs.remove(requestId)
            }
        }
        jobs[requestId] = job
    }

    /**
     * Re-hashes the downloaded artifact before recording explicit user approval.
     * The resulting approval is for review/staging only, never installation or execution.
     */
    @JavascriptInterface
    fun approveVerifiedArtifact(id: String, sha256: String, approved: Boolean): String {
        return try {
            check(!closed.get()) { "خدمة مختبر التحديثات غير متاحة" }
            require(ID_PATTERN.matches(id)) { "معرّف التحديث غير صالح" }
            require(SHA256_PATTERN.matches(sha256)) { "بصمة SHA-256 غير صالحة" }
            require(approved) { "يلزم تأكيد الموافقة صراحة" }

            val root = storageDirectory.canonicalFile
            check(root.isDirectory) { "مجلد التحديثات غير موجود" }
            val artifact = File(root, "$id.verified").canonicalFile
            check(artifact.parentFile == root && artifact.isFile) {
                "الملف المتحقق منه غير موجود داخل مساحة التطبيق"
            }
            val digest = MessageDigest.getInstance("SHA-256")
            var size = 0L
            FileInputStream(artifact).use { input ->
                val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    size += count
                    digest.update(buffer, 0, count)
                }
            }
            val actual = digest.digest().joinToString("") { "%02x".format(it) }
            check(actual.equals(sha256, ignoreCase = true)) {
                "تغير محتوى الملف؛ رُفض تسجيل الموافقة"
            }

            val approval = JSONObject()
                .put("id", id)
                .put("fileName", artifact.name)
                .put("sizeBytes", size)
                .put("sha256", actual)
                .put("approvedAt", System.currentTimeMillis())
                .put("status", "approved-for-review-only")
                .put("installed", false)
                .put("executed", false)
            val record = File(root, "$id.approval.json").canonicalFile
            val temporary = File(root, "$id.approval.part").canonicalFile
            check(record.parentFile == root && temporary.parentFile == root) {
                "مسار سجل الموافقة غير آمن"
            }
            FileOutputStream(temporary, false).use { output ->
                output.write(approval.toString().toByteArray(Charsets.UTF_8))
                output.flush()
                output.fd.sync()
            }
            Files.move(
                temporary.toPath(),
                record.toPath(),
                StandardCopyOption.ATOMIC_MOVE,
                StandardCopyOption.REPLACE_EXISTING,
            )
            JSONObject()
                .put("ok", true)
                .put("id", id)
                .put("sha256", actual)
                .put("approvedForReview", true)
                .put("installed", false)
                .put("executed", false)
                .toString()
        } catch (error: Exception) {
            JSONObject().put("ok", false)
                .put("error", error.message ?: "تعذر تسجيل الموافقة")
                .toString()
        }
    }

    /**
     * Discards a downloaded artifact and its review record after an explicit user decision.
     * This only deletes app-private staged files; it never installs or executes them.
     */
    @JavascriptInterface
    fun discardVerifiedArtifact(id: String, approved: Boolean): String {
        return try {
            check(!closed.get()) { "خدمة مختبر التحديثات غير متاحة" }
            require(ID_PATTERN.matches(id)) { "معرّف التحديث غير صالح" }
            require(approved) { "يلزم تأكيد رفض الملف صراحة" }

            val root = storageDirectory.canonicalFile
            check(root.isDirectory) { "مجلد التحديثات غير موجود" }
            val artifact = File(root, "$id.verified").canonicalFile
            val approval = File(root, "$id.approval.json").canonicalFile
            check(artifact.parentFile == root && approval.parentFile == root) {
                "مسار ملف الرفض غير آمن"
            }

            if (artifact.exists()) check(artifact.isFile && artifact.delete()) {
                "تعذر حذف ملف التحديث"
            }
            if (approval.exists()) check(approval.isFile && approval.delete()) {
                "تعذر حذف سجل الموافقة"
            }
            JSONObject().put("ok", true).put("id", id)
                .put("discarded", true).put("installed", false).put("executed", false)
                .toString()
        } catch (error: Exception) {
            JSONObject().put("ok", false)
                .put("error", error.message ?: "تعذر رفض الملف وحذفه")
                .toString()
        }
    }

    @JavascriptInterface
    fun cancel(requestId: String): Boolean {
        if (closed.get() || !REQUEST_ID.matches(requestId)) return false
        return jobs.remove(requestId)?.cancel().let { it != null }
    }

    private fun reject(requestId: String, message: String) {
        dispatch(
            "_rejectGameMindUpdateDownload",
            JSONObject().put("requestId", requestId).put("error", message).toString()
        )
    }

    private fun dispatch(callback: String, payload: String) {
        if (closed.get()) return
        webView.post {
            if (!closed.get()) {
                webView.evaluateJavascript(
                    "window.$callback && window.$callback($payload)",
                    null
                )
            }
        }
    }

    fun close() {
        if (!closed.compareAndSet(false, true)) return
        jobs.values.forEach(Job::cancel)
        jobs.clear()
        scope.cancel()
    }

    companion object {
        private val REQUEST_ID = Regex("[A-Za-z0-9_-]{1,64}")
        private val ID_PATTERN = Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,63}")
        private val SHA256_PATTERN = Regex("[A-Fa-f0-9]{64}")
    }
}
