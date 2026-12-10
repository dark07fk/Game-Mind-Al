package ai.gamemind.voice

import android.webkit.JavascriptInterface
import android.webkit.WebView
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineStart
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
 * Explicit, user-triggered installer bridge. It downloads verified model files only;
 * it does not capture audio, request microphone permission, or load an inference runtime.
 */
class GameMindVoiceModelJsBridge(private val webView: WebView) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val closed = AtomicBoolean(false)
    private val jobs = ConcurrentHashMap<String, Job>()

    @JavascriptInterface
    fun install(requestId: String, packageId: String) {
        if (closed.get() || !REQUEST_ID.matches(requestId)) {
            reject(requestId.take(64), "معرّف طلب التثبيت غير صالح")
            return
        }
        val selected = when (packageId) {
            "moonshine-ar-v2" -> ArabicVoiceModelInstaller.Package.MOONSHINE_AR_ASR
            "nabra-82m-msa-int8" -> ArabicVoiceModelInstaller.Package.NABRA_MSA_TTS
            else -> {
                reject(requestId, "حزمة الصوت غير معروفة")
                return
            }
        }
        if (jobs.containsKey(requestId)) {
            reject(requestId, "يوجد طلب تثبيت بهذا المعرّف")
            return
        }
        val job = scope.launch(start = CoroutineStart.LAZY) {
            try {
                val installed = ArabicVoiceModelInstaller.install(webView.context, selected)
                if (closed.get()) return@launch
                val payload = JSONObject()
                    .put("requestId", requestId)
                    .put("packageId", installed.id)
                    .put("revision", installed.revision)
                    .put("verified", true)
                    .put("installed", true)
                    .put("directory", installed.directory.name)
                    .put("files", installed.files.keys.sorted())
                    .toString()
                dispatch("_resolveGameMindVoiceInstall", payload)
            } catch (_: CancellationException) {
                // Expected when the Activity is closed.
            } catch (error: Exception) {
                reject(requestId, error.message ?: "فشل تثبيت ملفات نموذج الصوت")
            } finally {
                jobs.remove(requestId)
            }
        }
        val previous = jobs.putIfAbsent(requestId, job)
        if (previous != null) {
            job.cancel()
            reject(requestId, "يوجد طلب تثبيت بهذا المعرّف")
            return
        }
        job.start()
    }

    @JavascriptInterface
    fun cancel(requestId: String): Boolean {
        if (closed.get() || !REQUEST_ID.matches(requestId)) return false
        return jobs.remove(requestId)?.cancel().let { it != null }
    }

    private fun reject(requestId: String, message: String) {
        dispatch(
            "_rejectGameMindVoiceInstall",
            JSONObject().put("requestId", requestId).put("error", message).toString()
        )
    }

    private fun dispatch(callback: String, payload: String) {
        if (closed.get()) return
        webView.post {
            if (!closed.get()) {
                webView.evaluateJavascript("window.$callback && window.$callback($payload)", null)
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
