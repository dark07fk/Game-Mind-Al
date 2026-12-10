package ai.gamemind.voice

/** Optional local ASR provider contract; implementations may live in an optional source set. */
interface GameMindAsrProvider {
    fun isModelInstalled(): Boolean
    suspend fun transcribe(samples: FloatArray): String
    suspend fun release()
}
