package ai.gamemind

import android.app.Application
import android.os.Build
import android.util.Log
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.system.exitProcess

class GameMindApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            try {
                val diagnosticsDir = File(filesDir, "diagnostics")
                if (!diagnosticsDir.exists()) diagnosticsDir.mkdirs()
                val report = File(diagnosticsDir, "latest-crash.txt")
                val trace = StringWriter().also { writer ->
                    throwable.printStackTrace(PrintWriter(writer))
                }.toString()
                val stamp = SimpleDateFormat("yyyy-MM-dd HH:mm:ss z", Locale.US).format(Date())
                val version = packageManager.getPackageInfo(packageName, 0).versionName ?: "unknown"
                report.writeText(
                    "Game-Mind-Al crash report\n" +
                        "Time: $stamp\n" +
                        "App version: $version\n" +
                        "Android: ${Build.VERSION.RELEASE} (SDK ${Build.VERSION.SDK_INT})\n" +
                        "Device: ${Build.MANUFACTURER} ${Build.MODEL}\n" +
                        "ABIs: ${Build.SUPPORTED_ABIS.joinToString()}\n" +
                        "Thread: ${thread.name}\n\n" +
                        trace,
                    Charsets.UTF_8
                )
                Log.e("GameMindCrash", "Uncaught exception saved to private diagnostics file", throwable)
            } catch (writeError: Throwable) {
                Log.e("GameMindCrash", "Could not persist crash report", writeError)
            } finally {
                if (previous != null) {
                    previous.uncaughtException(thread, throwable)
                } else {
                    android.os.Process.killProcess(android.os.Process.myPid())
                    exitProcess(10)
                }
            }
        }
    }
}
