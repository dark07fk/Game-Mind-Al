package ai.gamemind.voice

import android.content.Context
import java.io.File

/** Sherpa-backed provider kept in the optional runtime source set. */
class SherpaArabicMoonshineProvider(context: Context) : GameMindAsrProvider {
    private val appContext = context.applicationContext
    private val engine = SherpaArabicMoonshineEngine(appContext)

    override fun isModelInstalled(): Boolean {
        val directory = File(appContext.filesDir, "voice-models/moonshine-ar-v2")
        val manifestFile = File(directory, "model-manifest.json")
        if (!manifestFile.isFile) return false
        return runCatching {
            val manifest = org.json.JSONObject(manifestFile.readText())
            manifest.optBoolean("verified", false) &&
                manifest.optString("id") == "moonshine-ar-v2" &&
                manifest.optString("revision") == "00c1062f1b70e4da96658486f4fd79552d8bc22b" &&
                File(directory, "encoder_model.ort").isFile &&
                File(directory, "decoder_model_merged.ort").isFile &&
                File(directory, "tokens.txt").isFile
        }.getOrDefault(false)
    }

    override suspend fun transcribe(samples: FloatArray): String =
        engine.recognize(samples, GameMindLocalPcmRecorder.SAMPLE_RATE)

    override suspend fun release() {
        engine.release()
    }
}
