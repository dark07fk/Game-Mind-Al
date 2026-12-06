package ai.gamemind.voice
import android.content.Context
interface ArabicTtsEngine {
    suspend fun speak(context: Context, text: String)
    fun stop()
    fun close()
}
object ArabicTtsEngineFactory {
    fun create(context: Context): ArabicTtsEngine {
        val implementation = try {
            Class.forName("ai.gamemind.voice.SherpaArabicNabraEngine")
        } catch (_: ClassNotFoundException) {
            throw IllegalStateException("محرك Sherpa-ONNX غير مضمن في هذا البناء التجريبي")
        }
        return implementation.getConstructor(Context::class.java)
            .newInstance(context.applicationContext) as ArabicTtsEngine
    }
}
