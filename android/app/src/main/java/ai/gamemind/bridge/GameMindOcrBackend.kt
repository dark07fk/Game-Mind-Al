package ai.gamemind.bridge

import android.graphics.Bitmap
import android.graphics.Rect
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions

/**
 * Pluggable on-device OCR contract. Backends must report boxes normalized
 * against the exact bitmap passed to recognize(), never the WebView viewport.
 */
interface GameMindOcrBackend {
    val name: String
    val script: String

    fun recognize(
        bitmap: Bitmap,
        onSuccess: (GameMindOcrResult) -> Unit,
        onFailure: (Exception) -> Unit
    )

    fun close()
}

data class GameMindOcrBox(
    val left: Float,
    val top: Float,
    val right: Float,
    val bottom: Float
)

data class GameMindOcrLine(
    val text: String,
    val box: Rect,
    val normalizedBox: GameMindOcrBox
)

data class GameMindOcrResult(
    val text: String,
    val script: String,
    val lines: List<GameMindOcrLine>,
    val textOrder: String? = null
)

/** Existing ML Kit provider, deliberately limited to Latin-script OCR. */
class MlKitLatinOcrBackend : GameMindOcrBackend {
    override val name: String = "mlkit-latin"
    override val script: String = "latin"

    private val recognizer: TextRecognizer =
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

    override fun recognize(
        bitmap: Bitmap,
        onSuccess: (GameMindOcrResult) -> Unit,
        onFailure: (Exception) -> Unit
    ) {
        recognizer.process(InputImage.fromBitmap(bitmap, 0))
            .addOnSuccessListener { result ->
                val lines = result.textBlocks.flatMap { block ->
                    block.lines.mapNotNull { line ->
                        val bounds = line.boundingBox ?: return@mapNotNull null

                        // Reject clipped/out-of-frame boxes instead of clamping them.
                        if (bounds.left < 0 || bounds.top < 0 ||
                            bounds.right > bitmap.width || bounds.bottom > bitmap.height ||
                            bounds.right <= bounds.left || bounds.bottom <= bounds.top
                        ) return@mapNotNull null

                        GameMindOcrLine(
                            text = line.text,
                            box = Rect(bounds),
                            normalizedBox = GameMindOcrBox(
                                left = bounds.left.toFloat() / bitmap.width.toFloat(),
                                top = bounds.top.toFloat() / bitmap.height.toFloat(),
                                right = bounds.right.toFloat() / bitmap.width.toFloat(),
                                bottom = bounds.bottom.toFloat() / bitmap.height.toFloat()
                            )
                        )
                    }
                }
                onSuccess(GameMindOcrResult(result.text, script, lines))
            }
            .addOnFailureListener { error ->
                onFailure(error)
            }
            .addOnCompleteListener {
                if (!bitmap.isRecycled) bitmap.recycle()
            }
    }

    override fun close() {
        recognizer.close()
    }
}
