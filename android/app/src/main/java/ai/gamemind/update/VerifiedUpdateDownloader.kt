package ai.gamemind.update

import android.content.Context
import android.os.StatFs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.Locale

/**
 * Downloads an update payload into app-private storage and verifies its SHA-256.
 *
 * This class deliberately does not install, execute, or activate downloaded content.
 * The caller must present the verified artifact for a separate, explicit user approval.
 */
class VerifiedUpdateDownloader(
    context: Context,
    allowedHosts: Set<String>,
    private val maxBytes: Long = DEFAULT_MAX_BYTES,
    private val reserveBytes: Long = DEFAULT_RESERVE_BYTES,
) {
    private val storageDirectory = File(context.applicationContext.filesDir, "update-lab")
    private val hosts = allowedHosts.map { it.trim().lowercase(Locale.ROOT) }.toSet()

    init {
        require(hosts.isNotEmpty()) { "يجب تحديد مضيفي تنزيل موثوقين" }
        require(hosts.none { it.isBlank() || it.contains('/') || it.contains(':') }) {
            "قائمة المضيفين غير صالحة"
        }
        require(maxBytes in 1..ABSOLUTE_MAX_BYTES) { "حد حجم التنزيل غير صالح" }
        require(reserveBytes >= 0) { "قيمة المساحة الاحتياطية غير صالحة" }
    }

    data class VerifiedArtifact(
        val id: String,
        val file: File,
        val sizeBytes: Long,
        val sha256: String,
    )

    suspend fun download(
        id: String,
        source: String,
        expectedSha256: String,
    ): VerifiedArtifact = withContext(Dispatchers.IO) {
        require(ID_PATTERN.matches(id)) { "معرّف التحديث غير صالح" }
        require(SHA256_PATTERN.matches(expectedSha256)) { "بصمة SHA-256 غير صالحة" }

        var currentUri = validateUri(URI(source))
        storageDirectory.mkdirs()
        check(storageDirectory.isDirectory) { "تعذر إنشاء مجلد التحديثات" }

        val root = storageDirectory.canonicalFile
        val target = File(root, "$id.verified").canonicalFile
        val partial = File(root, "$id.part").canonicalFile
        check(target.parentFile == root && partial.parentFile == root) {
            "مسار ملف التحديث غير آمن"
        }

        var connection: HttpURLConnection? = null
        try {
            var redirects = 0
            while (true) {
                currentCoroutineContext().ensureActive()
                connection = (URL(currentUri.toString()).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    connectTimeout = CONNECT_TIMEOUT_MS
                    readTimeout = READ_TIMEOUT_MS
                    requestMethod = "GET"
                    setRequestProperty("Accept-Encoding", "identity")
                    setRequestProperty("User-Agent", "GameMind-UpdateLab")
                }

                val response = connection.responseCode
                if (response in REDIRECT_CODES) {
                    val location = connection.getHeaderField("Location")
                        ?: error("أعاد خادم التحديث تحويلاً بلا عنوان")
                    check(redirects < MAX_REDIRECTS) { "تجاوز خادم التحديث عدد التحويلات المسموح" }
                    currentUri = validateUri(currentUri.resolve(location))
                    redirects++
                    connection.disconnect()
                    connection = null
                    continue
                }
                check(response in 200..299) { "فشل تنزيل التحديث: HTTP $response" }

                val announcedLength = connection.contentLengthLong
                check(announcedLength <= maxBytes) { "حجم التحديث يتجاوز الحد المسموح" }
                val available = StatFs(root.absolutePath).availableBytes
                check(available > reserveBytes && (announcedLength < 0 ||
                    announcedLength <= available - reserveBytes)) {
                    "المساحة المتاحة لا تكفي لتنزيل التحديث بأمان"
                }

                val digest = MessageDigest.getInstance("SHA-256")
                var total = 0L
                connection.inputStream.use { input ->
                    FileOutputStream(partial, false).use { output ->
                        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
                        while (true) {
                            currentCoroutineContext().ensureActive()
                            val count = input.read(buffer)
                            if (count < 0) break
                            total += count
                            check(total <= maxBytes) { "حجم التحديث تجاوز الحد المسموح أثناء التنزيل" }
                            check(StatFs(root.absolutePath).availableBytes >= count + reserveBytes) {
                                "نفدت المساحة الاحتياطية أثناء التنزيل"
                            }
                            digest.update(buffer, 0, count)
                            output.write(buffer, 0, count)
                        }
                        output.flush()
                        output.fd.sync()
                    }
                }

                check(announcedLength < 0 || total == announcedLength) {
                    "حجم الملف المستلم لا يطابق الحجم المعلن"
                }
                val actualHash = digest.digest().joinToString("") { "%02x".format(it) }
                check(actualHash.equals(expectedSha256, ignoreCase = true)) {
                    "فشلت مطابقة بصمة SHA-256؛ تم رفض الملف"
                }

                try {
                    Files.move(
                        partial.toPath(),
                        target.toPath(),
                        StandardCopyOption.ATOMIC_MOVE,
                        StandardCopyOption.REPLACE_EXISTING,
                    )
                } catch (_: AtomicMoveNotSupportedException) {
                    Files.move(partial.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
                }

                return@withContext VerifiedArtifact(id, target, total, actualHash)
            }
            error("تعذر تنزيل التحديث")
        } catch (error: Throwable) {
            partial.delete()
            throw error
        } finally {
            connection?.disconnect()
        }
    }

    private fun validateUri(uri: URI): URI {
        require(uri.scheme.equals("https", ignoreCase = true)) { "يسمح بالتنزيل عبر HTTPS فقط" }
        require(uri.userInfo == null && uri.host != null) { "عنوان التنزيل غير صالح" }
        require(uri.port == -1 || uri.port == 443) { "منفذ خادم التنزيل غير مسموح" }
        require(uri.host.lowercase(Locale.ROOT) in hosts) { "مضيف التنزيل غير موجود في قائمة السماح" }
        require(uri.fragment == null) { "عنوان التنزيل لا يجب أن يحتوي على جزء إضافي" }
        return uri
    }

    companion object {
        const val DEFAULT_MAX_BYTES = 512L * 1024L * 1024L
        const val DEFAULT_RESERVE_BYTES = 16L * 1024L * 1024L
        private const val ABSOLUTE_MAX_BYTES = 2L * 1024L * 1024L * 1024L
        private const val CONNECT_TIMEOUT_MS = 15_000
        private const val READ_TIMEOUT_MS = 30_000
        private const val MAX_REDIRECTS = 3
        private val REDIRECT_CODES = setOf(301, 302, 303, 307, 308)
        private val ID_PATTERN = Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,63}")
        private val SHA256_PATTERN = Regex("[A-Fa-f0-9]{64}")
    }
}
