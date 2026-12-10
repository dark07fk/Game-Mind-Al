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

/** Explicit user-triggered local TTS bridge; no microphone APIs are exposed. */
class GameMindArabicTtsJsBridge(private val webView: WebView) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val closed = AtomicBoolean(false)
    private val jobs = ConcurrentHashMap<String, Job>()
    @Volatile private var engine: ArabicTtsEngine? = null

    @Synchronized
    @JavascriptInterface
    fun speak(requestId: String, text: String) {
        if (closed.get() || !REQUEST_ID.matches(requestId)) {
            reject(requestId.take(64), "معرّف طلب النطق غير صالح"); return
        }
        if (text.isBlank() || text.length > MAX_TEXT_CHARACTERS) {
            reject(requestId, "نص النطق فارغ أو يتجاوز الحد المسموح"); return
        }
        if (jobs.isNotEmpty()) { reject(requestId, "يوجد طلب نطق قيد التشغيل"); return }
        val job = scope.launch(start = CoroutineStart.LAZY) {
            try {
                getEngine().speak(webView.context.applicationContext, text)
                if (!closed.get()) resolve(requestId)
            } catch (_: CancellationException) {
                // Expected on explicit stop or Activity destruction.
            } catch (error: Exception) {
                if (!closed.get()) reject(requestId, error.message ?: "تعذر تشغيل النطق العربي")
            } finally { jobs.remove(requestId) }
        }
        if (jobs.putIfAbsent(requestId, job) != null) {
            job.cancel(); reject(requestId, "يوجد طلب نطق بهذا المعرّف"); return
        }
        job.start()
    }

    @Synchronized
    @JavascriptInterface
    fun stop(): Boolean {
        if (closed.get()) return false
        engine?.stop()
        jobs.forEach { (id, job) -> reject(id, "تم إيقاف النطق"); job.cancel() }
        jobs.clear()
        return true
    }

    private fun getEngine(): ArabicTtsEngine {
        engine?.let { return it }
        return synchronized(this) {
            engine ?: ArabicTtsEngineFactory.create(webView.context).also { engine = it }
        }
    }
    private fun resolve(id: String) = dispatch("_resolveGameMindArabicTts", JSONObject().put("requestId", id).toString())
    private fun reject(id: String, message: String) = dispatch("_rejectGameMindArabicTts", JSONObject().put("requestId", id).put("error", message).toString())
    private fun dispatch(callback: String, payload: String) {
        if (closed.get()) return
        webView.post { if (!closed.get()) webView.evaluateJavascript("window.$callback && window.$callback($payload)", null) }
    }
    fun close() {
        if (!closed.compareAndSet(false, true)) return
        engine?.stop()
        jobs.values.forEach(Job::cancel); jobs.clear()
        engine?.close(); engine = null
        scope.cancel()
    }
    companion object {
        private val REQUEST_ID = Regex("[A-Za-z0-9_-]{1,64}")
        private const val MAX_TEXT_CHARACTERS = 1200
    }
}
