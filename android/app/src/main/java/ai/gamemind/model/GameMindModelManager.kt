package ai.gamemind.model

import android.content.Context
import android.net.Uri
import com.arm.aichat.AiChat
import com.arm.aichat.InferenceEngine
import com.arm.aichat.gguf.GgufMetadataReader
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.io.File
import java.io.FileOutputStream
import java.util.UUID

/**
 * Imports a user-selected GGUF model into app-private storage and loads it.
 * Call from a lifecycle-aware coroutine; no broad storage permission is needed.
 */
class GameMindModelManager(context: Context) {
    private val appContext = context.applicationContext
    private val loadMutex = Mutex()

    @Volatile
    private var engine: InferenceEngine? = null
    private var activeModelFile: File? = null

    suspend fun loadFromUri(uri: Uri): InferenceEngine = loadMutex.withLock {
        withContext(Dispatchers.IO) {
            val resolver = appContext.contentResolver
            resolver.openInputStream(uri)?.use { input ->
                GgufMetadataReader.create().readStructuredMetadata(input)
            } ?: error("تعذر فتح ملف النموذج المحدد")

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

                // Recover from a prior model-load error or unload a previous model.
                when (activeEngine.state.value) {
                    is InferenceEngine.State.ModelReady,
                    is InferenceEngine.State.Error -> activeEngine.cleanUp()
                    else -> Unit
                }

                // The native library is initialized asynchronously by llama.android.
                val readyState = withTimeout(120_000) {
                    activeEngine.state.first { state ->
                        state is InferenceEngine.State.Initialized ||
                            state is InferenceEngine.State.Error
                    }
                }
                if (readyState is InferenceEngine.State.Error) throw readyState.exception

                activeEngine.loadModel(modelFile.absolutePath)
                activeModelFile?.takeIf { it != modelFile }?.delete()
                activeModelFile = modelFile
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
        activeModelFile?.delete()
        activeModelFile = null
    }
}
