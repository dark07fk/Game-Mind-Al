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
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Model-independent WebView bridge for verified update downloads.
 * Downloaded bytes remain app-private and are never installed or executed.
 */
class GameMindUpdateJsBridge(
    private val webView: WebView,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val closed = AtomicBoolean(false)
    private val jobs = ConcurrentHashMap<String, Job>()
    private val downloader by lazy {
        VerifiedUpdateDownloader(
            webView.context.applicationContext,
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
    }
}
