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

class CrashReportActivity : Activity() {
    private lateinit var report: File
    private lateinit var results: TextView
    private lateinit var summary: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        report = File(filesDir, "diagnostics/latest-crash.txt")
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
        val share = Button(this).apply {
            text = "مشاركة تقرير العطل"
            setOnClickListener { shareCrashReport() }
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
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
        ))
        root.addView(refresh)
        root.addView(share)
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

        add("تشغيل الفاحص", "سليم", "واجهة التشخيص تعمل")
        add("إصدار Android", "سليم", "SDK \${Build.VERSION.SDK_INT} / \${Build.VERSION.RELEASE}")

        val version = runCatching {
            @Suppress("DEPRECATION")
            packageManager.getPackageInfo(packageName, 0).versionName ?: "غير معروف"
        }.getOrElse {
            add("معلومات التطبيق", "تحذير", "تعذر قراءة رقم الإصدار")
            "غير معروف"
        }
        add("حزمة التطبيق", "سليم", "\$packageName — \$version")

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
                "متاح تقريباً \$available MB من \$total MB")
        }

        val storage = runCatching {
            StatFs(filesDir.absolutePath).availableBytes / (1024L * 1024L)
        }.getOrNull()
        if (storage == null) {
            add("مساحة التطبيق", "تحذير", "تعذر قراءة المساحة الحرة")
        } else {
            add("مساحة التطبيق", if (storage < 300) "تحذير" else "سليم",
                "متاح تقريباً \$storage MB داخل مساحة التطبيق")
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

        add("سجل الأعطال", if (report.isFile) "تحذير" else "سليم",
            if (report.isFile) "يوجد تقرير عطل محفوظ محلياً" else "لا يوجد تقرير عطل محفوظ")

        lines += ""
        lines += "فحوص تتطلب تشغيل التطبيق الرئيسي:"
        lines += "• اتصال JavaScript Bridge وخدمة التقاط الشاشة لا يمكن تأكيدهما من شاشة التشخيص وحدها."
        lines += "• جاهزية النموذج المحلي وOCR ومعايرة اللمس تحتاج فحصاً أثناء تشغيل ميزاتها."
        lines += "• لا ينفذ هذا الفاحص أي إيماءات أو أوامر داخل اللعبة."
        lines += "• لا يرسل أي بيانات تلقائياً؛ المشاركة تتم فقط عند ضغطك على الزر."

        summary.text = when {
            errors > 0 -> "النتيجة: \$errors أخطاء، \$warnings تحذيرات"
            warnings > 0 -> "النتيجة: لا توجد أخطاء مؤكدة، مع \$warnings تحذيرات"
            else -> "النتيجة: الفحوص الأساسية سليمة"
        }
        results.text = lines.joinToString("\\n")
    }

    private fun shareCrashReport() {
        if (!report.isFile) {
            summary.text = "لا يوجد تقرير عطل لمشاركته."
            return
        }
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, "Game-Mind-Al crash report")
            putExtra(Intent.EXTRA_TEXT, report.readText(Charsets.UTF_8))
        }
        startActivity(Intent.createChooser(send, "مشاركة تقرير العطل"))
    }
}
