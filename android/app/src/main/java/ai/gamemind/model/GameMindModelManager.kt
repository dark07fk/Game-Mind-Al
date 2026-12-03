package ai.gamemind.model

import android.content.Context
import android.net.Uri
import com.arm.aichat.AiChat
import com.arm.aichat.InferenceEngine
import com.arm.aichat.gguf.GgufMetadataReader
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.util.UUID

/**
 * Owns the local llama.android engine and imports a user-selected GGUF file.
 *
 * Call loadFromUri() from a lifecycle-aware coroutine. The selected file is
 * copied into app-private storage; no broad storage permission is required.
 */
class GameMindModelManager(context: Context) {
    private val appContext = context.applicationContext
    private val loadMutex = Mutex()

    @Volatile
    private var engine: InferenceEngine? = null

    suspend fun loadFromUri(uri: Uri): InferenceEngine = loadMutex.withLock {
        withContext(Dispatchers.IO) {
            val resolver = appContext.contentResolver
            val metadata = resolver.openInputStream(uri)?.use { input ->
                GgufMetadataReader.create().readStructuredMetadata(input)
            } ?: error("تعذر فتح ملف النموذج المحدد")

            // Parsing the GGUF header first rejects unrelated or malformed files.
            check(metadata.basic != null) { "ملف GGUF لا يحتوي بيانات أساسية صالحة" }

            val modelsDirectory = File(appContext.filesDir, "models").apply {
                if (!exists() && !mkdirs()) error("تعذر إنشاء مجلد النماذج")
            }
            val modelFile = File(modelsDirectory, "model-${UUID.randomUUID()}.gguf")

            try {
                resolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(modelFile).use { output -> input.copyTo(output) }
                } ?: error("تعذر قراءة ملف النموذج مرة ثانية")

                val activeEngine = engine ?: withContext(Dispatchers.Default) {
                    AiChat.getInferenceEngine(appContext)
                }.also { engine = it }

                activeEngine.loadModel(modelFile.absolutePath)
                activeEngine
            } catch (error: Exception) {
                modelFile.delete()
                throw error
            }
        }
    }

    fun currentEngine(): InferenceEngine? = engine

    fun destroy() {
        engine?.destroy()
        engine = null
    }
}
