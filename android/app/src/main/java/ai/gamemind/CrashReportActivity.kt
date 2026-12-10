package ai.gamemind

import android.app.Activity
import android.app.ActivityManager
import android.content.ComponentName
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.StatFs
import android.provider.Settings
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class CrashReportActivity : Activity() {
    private lateinit var crashReport: File
    private lateinit var diagnosticReport: File
    private lateinit var results: TextView
    private lateinit var summary: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val diagnosticsDir = File(filesDir, "diagnostics")
        if (!diagnosticsDir.exists()) diagnosticsDir.mkdirs()
        crashReport = File(diagnosticsDir, "latest-crash.txt")
        diagnosticReport = File(diagnosticsDir, "latest-checks.txt")

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 28, 24, 24)
        }
        val heading = TextView(this).apply {
            text = "فاحص حالة Game-Mind-Al"
            textSize = 22f
            setPadding(0, 0, 0, 12)
        }
        summary = TextView(this).apply {
            textSize = 16f
            setPadding(0, 0, 0, 12)
        }
        results = TextView(this).apply {
            textSize = 14f
            setTextIsSelectable(true)
        }
        val refresh = Button(this).apply {
            text = "إعادة الفحص"
            setOnClickListener { runDiagnostics() }
        }
        val shareChecks = Button(this).apply {
            text = "مشاركة تقرير الفحص"
            setOnClickListener { shareReport(diagnosticReport, "Game-Mind-Al diagnostic report") }
        }
        val shareCrash = Button(this).apply {
            text = "مشاركة تقرير العطل"
            setOnClickListener { shareReport(crashReport, "Game-Mind-Al crash report") }
        }
        val openApp = Button(this).apply {
            text = "فتح التطبيق الرئيسي"
            setOnClickListener {
                val launch = packageManager.getLaunchIntentForPackage(packageName)
                if (launch != null) startActivity(launch)
            }
        }
        root.addView(heading)
        root.addView(summary)
        root.addView(results, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ))
        root.addView(refresh)
        root.addView(shareChecks)
        root.addView(shareCrash)
        root.addView(openApp)
        setContentView(ScrollView(this).apply { addView(root) })
        runDiagnostics()
    }

    private fun runDiagnostics() {
        val lines = mutableListOf<String>()
        var warnings = 0
        var errors = 0

        fun add(label: String, state: String, detail: String = "") {
            val suffix = if (detail.isBlank()) "" else " — $detail"
            when (state) {
                "سليم" -> lines += "✓ $label: $state$suffix"
                "تحذير" -> {
                    warnings++
                    lines += "⚠ $label: $state$suffix"
                }
                else -> {
                    errors++
                    lines += "✕ $label: $state$suffix"
                }
            }
        }

        val timestamp = SimpleDateFormat("yyyy-MM-dd HH:mm:ss z", Locale.US).format(Date())
        add("تشغيل الفاحص", "سليم", "واجهة التشخيص تعمل")
        add("إصدار Android", "سليم", "SDK ${Build.VERSION.SDK_INT} / ${Build.VERSION.RELEASE}")

        val version = runCatching {
            @Suppress("DEPRECATION")
            packageManager.getPackageInfo(packageName, 0).versionName ?: "غير معروف"
        }.getOrElse {
            add("معلومات التطبيق", "تحذير", "تعذر قراءة رقم الإصدار")
            "غير معروف"
        }
        add("حزمة التطبيق", "سليم", "$packageName — $version")

        val memory = runCatching {
            val info = ActivityManager.MemoryInfo()
            (getSystemService(ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(info)
            Triple(
                info.availMem / (1024L * 1024L),
                info.totalMem / (1024L * 1024L),
                info.lowMemory
            )
        }.getOrNull()
        if (memory == null) {
            add("ذاكرة الجهاز", "تحذير", "تعذر قراءة الذاكرة المتاحة")
        } else {
            val (available, total, low) = memory
            add("ذاكرة الجهاز", if (low || available < 700) "تحذير" else "سليم",
                "متاح تقريباً $available MB من $total MB")
        }

        val storage = runCatching {
            StatFs(filesDir.absolutePath).availableBytes / (1024L * 1024L)
        }.getOrNull()
        if (storage == null) {
            add("مساحة التطبيق", "تحذير", "تعذر قراءة المساحة الحرة")
        } else {
            add("مساحة التطبيق", if (storage < 300) "تحذير" else "سليم",
                "متاح تقريباً $storage MB داخل مساحة التطبيق")
        }

        val accessibilityEnabled = runCatching {
            val enabled = Settings.Secure.getInt(
                contentResolver, Settings.Secure.ACCESSIBILITY_ENABLED, 0
            ) == 1
            val services = Settings.Secure.getString(
                contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ).orEmpty()
            val component = ComponentName(
                this, ai.gamemind.input.GameMindInputAccessibilityService::class.java
            ).flattenToString()
            enabled && services.split(':').any { it.equals(component, ignoreCase = true) }
        }.getOrDefault(false)
        add("خدمة التحكم بإمكانية الوصول",
            if (accessibilityEnabled) "سليم" else "تحذير",
            if (accessibilityEnabled) "الخدمة مفعّلة في إعدادات Android"
            else "الخدمة غير مفعّلة أو لم يمنحها المستخدم الإذن")

        add("سجل الأعطال", if (crashReport.isFile) "تحذير" else "سليم",
            if (crashReport.isFile) "يوجد تقرير عطل محفوظ محلياً" else "لا يوجد تقرير عطل محفوظ")

        lines += ""
        lines += "فحوص تتطلب تشغيل التطبيق الرئيسي:"
        lines += "• اتصال JavaScript Bridge وخدمة التقاط الشاشة لا يمكن تأكيدهما من شاشة التشخيص وحدها."
        lines += "• جاهزية النموذج المحلي وOCR ومعايرة اللمس تحتاج فحصاً أثناء تشغيل ميزاتها."
        lines += "• لا ينفذ هذا الفاحص أي إيماءات أو أوامر داخل اللعبة."
        lines += "• لا يسجل صور الشاشة أو نص OCR أو إحداثيات اللمس."
        lines += "• لا يرسل أي بيانات تلقائياً؛ المشاركة تتم فقط عند ضغطك على الزر."

        summary.text = when {
            errors > 0 -> "النتيجة: $errors أخطاء، $warnings تحذيرات"
            warnings > 0 -> "النتيجة: لا توجد أخطاء مؤكدة، مع $warnings تحذيرات"
            else -> "النتيجة: الفحوص الأساسية سليمة"
        }
        results.text = "وقت الفحص: $timestamp\n" + lines.joinToString("\n")

        runCatching {
            diagnosticReport.writeText(
                "Game-Mind-Al diagnostic report\n" +
                    "Time: $timestamp\n" +
                    "Summary: $errors errors, $warnings warnings\n\n" +
                    lines.joinToString("\n"),
                Charsets.UTF_8
            )
        }.onFailure {
            summary.text = summary.text.toString() + "\nتعذر حفظ التقرير محلياً."
        }
    }

    private fun shareReport(file: File, subject: String) {
        if (!file.isFile) {
            summary.text = "لا يوجد تقرير محفوظ لمشاركته."
            return
        }
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, subject)
            putExtra(Intent.EXTRA_TEXT, file.readText(Charsets.UTF_8))
        }
        startActivity(Intent.createChooser(send, "مشاركة التقرير"))
    }
}
