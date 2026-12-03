package ai.gamemind.bridge

import android.graphics.BitmapFactory
import android.util.Base64
import android.webkit.JavascriptInterface
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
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
    private val frameProvider: () -> String? = { null },
    private val tapDispatcher: (Float, Float) -> Boolean = { _, _ -> false },
    private val swipeDispatcher: (Float, Float, Float, Float, Long) -> Boolean =
        { _, _, _, _, _ -> false }
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val inferenceMutex = Mutex()
    private val activeJobs = mutableSetOf<Job>()
    private val textRecognizer: TextRecognizer =
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

    /** Dispatches a normalized tap only when the selected game is the active window. */
    @JavascriptInterface
    fun tap(x: Float, y: Float): Boolean {
        if (!x.isFinite() || !y.isFinite() || x !in 0f..1f || y !in 0f..1f) return false
        return tapDispatcher(x, y)
    }

    /** Dispatches a bounded normalized swipe only to the active selected game. */
    @JavascriptInterface
    fun swipe(
        startX: Float,
        startY: Float,
        endX: Float,
        endY: Float,
        durationMs: Long
    ): Boolean {
        val values = listOf(startX, startY, endX, endY)
        if (values.any { !it.isFinite() || it !in 0f..1f }) return false
        if (durationMs !in 100L..1000L) return false
        return swipeDispatcher(startX, startY, endX, endY, durationMs)
    }

    /** Latest consented screen frame as base64 JPEG; null until a frame is captured. */
    @JavascriptInterface
    fun latestFrameBase64(): String? = frameProvider()

    /**
     * Runs bundled, on-device Latin-script OCR over the latest consented screen frame.
     * The ML Kit Latin recognizer does not recognize Arabic script.
     */
    @JavascriptInterface
    fun recognizeLatestFrame(requestId: String) {
        if (!REQUEST_ID.matches(requestId)) {
            rejectOcr(requestId.take(80), "معرف طلب OCR غير صالح")
            return
        }
        val encoded = frameProvider()
        if (encoded.isNullOrBlank()) {
            rejectOcr(requestId, "لا توجد صورة شاشة حديثة")
            return
        }
        val bitmap = try {
            val bytes = Base64.decode(encoded, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        } catch (_: Exception) {
            null
        }
        if (bitmap == null) {
            rejectOcr(requestId, "تعذر قراءة صورة الشاشة")
            return
        }
        val image = InputImage.fromBitmap(bitmap, 0)
        textRecognizer.process(image)
            .addOnSuccessListener { result ->
                val lines = org.json.JSONArray()
                for (block in result.textBlocks) {
                    for (line in block.lines) {
                        val box = line.boundingBox
                        val item = JSONObject().put("text", line.text)
                        if (box != null) {
                            item.put("box", JSONObject()
                                .put("left", box.left)
                                .put("top", box.top)
                                .put("right", box.right)
                                .put("bottom", box.bottom))
                            item.put("normalizedBox", JSONObject()
                                .put("left", (box.left.toFloat() / bitmap.width).coerceIn(0f, 1f))
                                .put("top", (box.top.toFloat() / bitmap.height).coerceIn(0f, 1f))
                                .put("right", (box.right.toFloat() / bitmap.width).coerceIn(0f, 1f))
                                .put("bottom", (box.bottom.toFloat() / bitmap.height).coerceIn(0f, 1f)))
                        }
                        lines.put(item)
                    }
                }
                val payload = JSONObject()
                    .put("id", requestId)
                    .put("text", result.text)
                    .put("lines", lines)
                    .put("script", "latin")
                    .toString()
                dispatch("_resolveOCR", payload)
            }
            .addOnFailureListener {
                rejectOcr(requestId, "تعذر تحليل نصوص الشاشة")
            }
            .addOnCompleteListener {
                bitmap.recycle()
            }
    }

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

    private fun rejectOcr(id: String, message: String) {
        val payload = JSONObject()
            .put("id", id)
            .put("error", message)
            .toString()
        dispatch("_rejectOCR", payload)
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
        textRecognizer.close()
        synchronized(activeJobs) { activeJobs.toList().forEach { it.cancel() } }
        scope.cancel()
    }

    companion object {
        private const val MAX_PROMPT_CHARS = 12000
        private val REQUEST_ID = Regex("^[A-Za-z0-9_-]{1,80}$")
    }
}
