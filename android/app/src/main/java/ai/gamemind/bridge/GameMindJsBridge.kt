package ai.gamemind.bridge

import android.webkit.JavascriptInterface
import android.webkit.WebView
import com.arm.aichat.InferenceEngine
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject

/**
 * Thin WebView bridge for the already-loaded llama.cpp InferenceEngine.
 *
 * Register only after loading the trusted local Game Mind page and after
 * engine.loadModel(...) has completed. Call close() from the owning Activity.
 */
class GameMindJsBridge(
    private val webView: WebView,
    private val engine: InferenceEngine,
    private val frameProvider: () -> String? = { null }
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val inferenceMutex = Mutex()
    private val activeJobs = mutableSetOf<Job>()

    /** Latest consented screen frame as base64 JPEG; null until a frame is captured. */
    @JavascriptInterface
    fun latestFrameBase64(): String? = frameProvider()

    @JavascriptInterface
    fun generate(prompt: String, requestId: String) {
        if (!REQUEST_ID.matches(requestId)) {
            reject(requestId.take(80), "معرف الطلب غير صالح")
            return
        }
        if (prompt.isBlank() || prompt.length > MAX_PROMPT_CHARS) {
            reject(requestId, "النص فارغ أو يتجاوز الحد المسموح")
            return
        }

        val job = scope.launch {
            try {
                val output = StringBuilder()
                inferenceMutex.withLock {
                    engine.sendUserPrompt(prompt).collect { token ->
                        output.append(token)
                    }
                }
                resolve(requestId, output.toString())
            } catch (_: Exception) {
                reject(requestId, "تعذر إكمال التوليد المحلي")
            }
        }
        synchronized(activeJobs) { activeJobs.add(job) }
        job.invokeOnCompletion { synchronized(activeJobs) { activeJobs.remove(job) } }
    }

    private fun resolve(id: String, text: String) {
        val payload = JSONObject()
            .put("id", id)
            .put("text", text)
            .toString()
        dispatch("_resolve", payload)
    }

    private fun reject(id: String, message: String) {
        val payload = JSONObject()
            .put("id", id)
            .put("error", message)
            .toString()
        dispatch("_reject", payload)
    }

    private fun dispatch(method: String, payload: String) {
        val safelyQuotedPayload = JSONObject.quote(payload)
        webView.post {
            webView.evaluateJavascript(
                "window.GameMindNativeBridge && " +
                    "window.GameMindNativeBridge.$method($safelyQuotedPayload)",
                null
            )
        }
    }

    fun close() {
        synchronized(activeJobs) { activeJobs.toList().forEach { it.cancel() } }
        scope.cancel()
    }

    companion object {
        private const val MAX_PROMPT_CHARS = 12000
        private val REQUEST_ID = Regex("^[A-Za-z0-9_-]{1,80}$")
    }
}
