package ai.gamemind.input

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.util.DisplayMetrics
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent

/**
 * User-enabled gesture provider.
 *
 * Input is accepted only while the explicitly armed game package is the active
 * accessibility window. The service is never enabled programmatically.
 */
class GameMindInputAccessibilityService : AccessibilityService() {
    override fun onServiceConnected() {
        super.onServiceConnected()
        activeService = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit

    override fun onInterrupt() {
        disarm()
    }

    override fun onDestroy() {
        disarm()
        if (activeService === this) activeService = null
        super.onDestroy()
    }

    fun tap(x: Float, y: Float): Boolean {
        if (!isTargetGameActive() || !isInsideScreen(x, y)) return false
        val path = Path().apply { moveTo(x, y) }
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, TAP_DURATION_MS))
            .build()
        return dispatchGesture(gesture, null, null)
    }

    fun swipe(
        startX: Float,
        startY: Float,
        endX: Float,
        endY: Float,
        durationMs: Long
    ): Boolean {
        if (!isTargetGameActive() ||
            !isInsideScreen(startX, startY) ||
            !isInsideScreen(endX, endY)
        ) return false

        val path = Path().apply {
            moveTo(startX, startY)
            lineTo(endX, endY)
        }
        val safeDuration = durationMs.coerceIn(MIN_SWIPE_DURATION_MS, MAX_SWIPE_DURATION_MS)
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, safeDuration))
            .build()
        return dispatchGesture(gesture, null, null)
    }

    private fun isTargetGameActive(): Boolean {
        val expected = targetGamePackage ?: return false
        val activePackage = rootInActiveWindow?.packageName?.toString()
        return activePackage == expected
    }

    private fun isInsideScreen(x: Float, y: Float): Boolean {
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        (getSystemService(WINDOW_SERVICE) as WindowManager).defaultDisplay.getRealMetrics(metrics)
        return x.isFinite() && y.isFinite() &&
            x >= 0f && y >= 0f &&
            x < metrics.widthPixels && y < metrics.heightPixels
    }

    fun disarm() {
        targetGamePackage = null
    }

    companion object {
        private const val TAP_DURATION_MS = 55L
        private const val MIN_SWIPE_DURATION_MS = 100L
        private const val MAX_SWIPE_DURATION_MS = 1000L

        @Volatile
        private var activeService: GameMindInputAccessibilityService? = null

        @Volatile
        private var targetGamePackage: String? = null

        /** Arms input for one package chosen by the user; call only after explicit selection. */
        fun armForPackage(packageName: String): Boolean {
            if (!PACKAGE_NAME.matches(packageName)) return false
            if (activeService == null) return false
            targetGamePackage = packageName
            return true
        }

        /** Reports service availability without arming input. */
        fun isServiceConnected(): Boolean = activeService != null

        /** True only when the selected package is armed and is the active accessibility window. */
        fun isTargetGameActive(packageName: String): Boolean {
            if (targetGamePackage != packageName) return false
            return activeService?.isTargetGameActive() == true
        }

        fun disarmActiveService() {
            activeService?.disarm()
        }

        fun tapActiveGame(x: Float, y: Float): Boolean =
            activeService?.tap(x, y) ?: false

        fun swipeActiveGame(
            startX: Float,
            startY: Float,
            endX: Float,
            endY: Float,
            durationMs: Long
        ): Boolean = activeService?.swipe(
            startX, startY, endX, endY, durationMs
        ) ?: false

        private val PACKAGE_NAME = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+$")
    }
}
