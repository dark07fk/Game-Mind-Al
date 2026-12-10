package ai.gamemind.voice

import android.content.Context
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineMoonshineModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File

/**
 * Local Arabic Moonshine v2 recognizer for Sherpa-ONNX v2.0.3.
 *
 * This class accepts an already captured, explicitly authorized PCM buffer.
 * It does not access the microphone, request permissions, persist audio, or use
 * network access. The caller owns and should clear the input buffer afterwards.
 */
class SherpaArabicMoonshineEngine(context: Context) {
    private val appContext = context.applicationContext
    private val engineMutex = Mutex()

    @Volatile
    private var recognizer: OfflineRecognizer? = null

    /**
     * Recognizes one bounded mono Float32 PCM recording.
     *
     * Audio must be sampled at 16 kHz. Recordings longer than 20 seconds are
     * rejected to keep temporary memory and CPU use bounded on mobile devices.
     */
    suspend fun recognize(samples: FloatArray, sampleRate: Int = SAMPLE_RATE): String =
        engineMutex.withLock {
            withContext(Dispatchers.IO) {
                require(sampleRate == SAMPLE_RATE) { "يتطلب نموذج Moonshine صوتاً بمعدل 16000 هرتز" }
                require(samples.size in MIN_SAMPLE_COUNT..MAX_SAMPLE_COUNT) {
                    "مدة التسجيل يجب أن تكون بين ثانية واحدة و20 ثانية"
                }
                require(samples.all { it.isFinite() }) { "تحتوي بيانات الصوت على قيم غير صالحة" }

                val engine = loadRecognizer()
                val stream = engine.createStream()
                try {
                    stream.acceptWaveform(samples, sampleRate)
                    engine.decode(stream)
                    engine.getResult(stream).text.trim()
                } finally {
                    stream.release()
                }
            }
        }

    private fun loadRecognizer(): OfflineRecognizer {
        recognizer?.let { return it }

        val directory = File(appContext.filesDir, MODEL_DIRECTORY)
        val manifestFile = File(directory, "model-manifest.json")
        check(manifestFile.isFile) { "ثبّت نموذج Moonshine العربي أولاً من إعدادات الصوت" }

        val manifest = JSONObject(manifestFile.readText())
        check(
            manifest.optBoolean("verified", false) &&
                manifest.optString("id") == MODEL_PACKAGE_ID &&
                manifest.optString("revision") == MODEL_REVISION
        ) { "حزمة Moonshine لا تطابق الإصدار المثبت والمعتمد" }

        val encoder = File(directory, ENCODER_FILE)
        val mergedDecoder = File(directory, MERGED_DECODER_FILE)
        val tokens = File(directory, TOKENS_FILE)
        check(encoder.isFile && mergedDecoder.isFile && tokens.isFile) {
            "ملفات نموذج Moonshine غير مكتملة؛ أعد تثبيت الحزمة"
        }

        val config = OfflineRecognizerConfig(
            modelConfig = OfflineModelConfig(
                moonshine = OfflineMoonshineModelConfig(
                    encoder = encoder.absolutePath,
                    mergedDecoder = mergedDecoder.absolutePath
                ),
                tokens = tokens.absolutePath,
                numThreads = THREAD_COUNT,
                provider = "cpu"
            )
        )

        return OfflineRecognizer(config = config).also { created ->
            synchronized(this) {
                if (recognizer == null) {
                    recognizer = created
                } else {
                    created.release()
                }
            }
        }.let { recognizer ?: it }
    }

    /** Release native recognizer state after any active transcription completes. */
    suspend fun release() = engineMutex.withLock {
        withContext(Dispatchers.IO) {
            recognizer?.release()
            recognizer = null
        }
    }

    companion object {
        private const val MODEL_PACKAGE_ID = "moonshine-ar-v2"
        private const val MODEL_REVISION = "00c1062f1b70e4da96658486f4fd79552d8bc22b"
        private const val MODEL_DIRECTORY = "voice-models/moonshine-ar-v2"
        private const val ENCODER_FILE = "encoder_model.ort"
        private const val MERGED_DECODER_FILE = "decoder_model_merged.ort"
        private const val TOKENS_FILE = "tokens.txt"
        private const val SAMPLE_RATE = 16000
        private const val THREAD_COUNT = 2
        private const val MIN_SAMPLE_COUNT = SAMPLE_RATE
        private const val MAX_SAMPLE_COUNT = SAMPLE_RATE * 20
    }
}
