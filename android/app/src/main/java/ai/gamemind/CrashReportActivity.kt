package ai.gamemind

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import java.io.File

class CrashReportActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val report = File(filesDir, "diagnostics/latest-crash.txt")
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(24, 32, 24, 24)
        }
        val heading = TextView(this).apply {
            text = "تقرير أعطال Game-Mind-Al"
            textSize = 22f
            setPadding(0, 0, 0, 20)
        }
        val details = TextView(this).apply {
            textSize = 15f
            text = if (report.isFile) {
                "تم العثور على سجل عطل محفوظ محلياً. اضغط مشاركة لإرساله بنفسك."
            } else {
                "لا يوجد سجل عطل محفوظ حتى الآن. افتح التطبيق الرئيسي؛ إذا تعطل فارجع إلى هذه الشاشة."
            }
        }
        val share = Button(this).apply {
            text = "مشاركة تقرير العطل"
            isEnabled = report.isFile
            setOnClickListener {
                if (!report.isFile) return@setOnClickListener
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, "Game-Mind-Al crash report")
                    putExtra(Intent.EXTRA_TEXT, report.readText(Charsets.UTF_8))
                }
                startActivity(Intent.createChooser(send, "مشاركة تقرير العطل"))
            }
        }
        val close = Button(this).apply {
            text = "إغلاق"
            setOnClickListener { finish() }
        }
        root.addView(heading)
        root.addView(details)
        root.addView(share)
        root.addView(close)
        setContentView(root)
    }
}
