package ai.gamemind.voice

import android.content.Context
import java.io.File

/** Sherpa-backed provider kept in the optional runtime source set. */
class SherpaArabicMoonshineProvider(context: Context) : GameMindAsrProvider {
    private val appContext = context.applicationContext
    private val engine = SherpaArabicMoonshineEngine(appContext)

    override fun isModelInstalled(): Boolean {
        val directory = File(appContext.filesDir, "voice-models/moonshine-ar-v2")
        val manifest = File(directory, "model-manifest.json")
        return manifest.isFile &&
            File(directory, "encoder_model.ort").isFile &&
            File(directory, "decoder_model_merged.ort").isFile &&
            File(directory, "tokens.txt").isFile
    }

    override suspend fun transcribe(samples: FloatArray): String =
        engine.recognize(samples, GameMindLocalPcmRecorder.SAMPLE_RATE)

    override suspend fun release() {
        engine.release()
    }
}
