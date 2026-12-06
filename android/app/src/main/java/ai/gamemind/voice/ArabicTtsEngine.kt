package ai.gamemind.voice
import android.content.Context
interface ArabicTtsEngine {
    suspend fun speak(context: Context, text: String)
    fun stop()
    fun close()
}
object ArabicTtsEngineFactory {
    fun create(context: Context): ArabicTtsEngine {
        val implementation = Class.forName("ai.gamemind.voice.SherpaArabicNabraEngine")
        return implementation.getConstructor(Context::class.java)
            .newInstance(context.applicationContext) as ArabicTtsEngine
    }
}
