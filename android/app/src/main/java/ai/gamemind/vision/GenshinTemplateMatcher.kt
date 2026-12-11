package ai.gamemind.vision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.RectF
import com.paddle.ocr.util.OpenCVUtils
import org.opencv.android.Utils
import org.opencv.core.Core
import org.opencv.core.Mat
import org.opencv.core.Point
import org.opencv.imgproc.Imgproc
import kotlin.math.ceil
import kotlin.math.floor

/**
 * Bounded, on-device template matching for visual research.
 *
 * This class only reports a candidate region. It never dispatches taps,
 * movement, camera gestures, or other game input.
 */
class GenshinTemplateMatcher(context: Context) {
    data class Match(
        val confidence: Float,
        val left: Float,
        val top: Float,
        val right: Float,
        val bottom: Float,
    ) {
        val centerX: Float get() = (left + right) / 2f
        val centerY: Float get() = (top + bottom) / 2f
    }

    private val initialized = OpenCVUtils.init(context.applicationContext)

    /**
     * @param frame latest captured screen bitmap
     * @param template user/source supplied crop of the visual feature to locate
     * @param searchArea optional normalized [0,1] search rectangle; defaults to full frame
     * @param minConfidence normalized correlation threshold in [0.75, 0.99]
     */
    fun find(
        frame: Bitmap,
        template: Bitmap,
        searchArea: RectF? = null,
        minConfidence: Float = DEFAULT_MIN_CONFIDENCE,
    ): Match? {
        if (!initialized || !validBitmap(frame) || !validBitmap(template)) return null
        if (!minConfidence.isFinite() ||
            minConfidence < MIN_ALLOWED_CONFIDENCE ||
            minConfidence > MAX_ALLOWED_CONFIDENCE
        ) return null
        if (frame.width.toLong() * frame.height > MAX_FRAME_PIXELS) return null
        if (template.width > MAX_TEMPLATE_EDGE || template.height > MAX_TEMPLATE_EDGE) return null

        val normalizedArea = searchArea ?: RectF(0f, 0f, 1f, 1f)
        if (!validNormalizedRect(normalizedArea)) return null

        val left = floor(normalizedArea.left * frame.width).toInt().coerceIn(0, frame.width)
        val top = floor(normalizedArea.top * frame.height).toInt().coerceIn(0, frame.height)
        val right = ceil(normalizedArea.right * frame.width).toInt().coerceIn(0, frame.width)
        val bottom = ceil(normalizedArea.bottom * frame.height).toInt().coerceIn(0, frame.height)
        val searchWidth = right - left
        val searchHeight = bottom - top
        if (searchWidth <= 0 || searchHeight <= 0 ||
            template.width > searchWidth || template.height > searchHeight
        ) return null

        val frameRgba = Mat()
        val frameGray = Mat()
        val templateRgba = Mat()
        val templateGray = Mat()
        val response = Mat()
        var searchView: Mat? = null
        val mean = Mat()
        val deviation = Mat()

        try {
            Utils.bitmapToMat(frame, frameRgba)
            Utils.bitmapToMat(template, templateRgba)
            Imgproc.cvtColor(frameRgba, frameGray, Imgproc.COLOR_RGBA2GRAY)
            Imgproc.cvtColor(templateRgba, templateGray, Imgproc.COLOR_RGBA2GRAY)

            // Constant/near-constant templates make normalized correlation unstable.
            Core.meanStdDev(templateGray, mean, deviation)
            val templateDeviation = deviation.get(0, 0)?.firstOrNull() ?: return null
            if (!templateDeviation.isFinite() || templateDeviation < MIN_TEMPLATE_DEVIATION) return null

            searchView = frameGray.submat(
                org.opencv.core.Rect(left, top, searchWidth, searchHeight)
            )
            Imgproc.matchTemplate(
                searchView,
                templateGray,
                response,
                Imgproc.TM_CCOEFF_NORMED,
            )
            val extrema = Core.minMaxLoc(response)
            val score = extrema.maxVal
            if (!score.isFinite() || score < minConfidence.toDouble()) return null

            val matchLeft = left + extrema.maxLoc.x.toInt()
            val matchTop = top + extrema.maxLoc.y.toInt()
            return Match(
                confidence = score.toFloat(),
                left = matchLeft.toFloat() / frame.width,
                top = matchTop.toFloat() / frame.height,
                right = (matchLeft + template.width).toFloat() / frame.width,
                bottom = (matchTop + template.height).toFloat() / frame.height,
            )
        } catch (_: Exception) {
            return null
        } finally {
            searchView?.release()
            frameRgba.release()
            frameGray.release()
            templateRgba.release()
            templateGray.release()
            response.release()
            mean.release()
            deviation.release()
        }
    }

    private fun validBitmap(bitmap: Bitmap): Boolean =
        !bitmap.isRecycled &&
            bitmap.width > 0 &&
            bitmap.height > 0 &&
            bitmap.config != Bitmap.Config.HARDWARE

    private fun validNormalizedRect(rect: RectF): Boolean =
        rect.left.isFinite() && rect.top.isFinite() &&
            rect.right.isFinite() && rect.bottom.isFinite() &&
            rect.left >= 0f && rect.top >= 0f &&
            rect.right <= 1f && rect.bottom <= 1f &&
            rect.right > rect.left && rect.bottom > rect.top

    companion object {
        const val DEFAULT_MIN_CONFIDENCE = 0.90f
        private const val MIN_ALLOWED_CONFIDENCE = 0.75f
        private const val MAX_ALLOWED_CONFIDENCE = 0.99f
        private const val MIN_TEMPLATE_DEVIATION = 2.0
        private const val MAX_TEMPLATE_EDGE = 512
        private const val MAX_FRAME_PIXELS = 12_000_000L
    }
}
