package ai.gamemind

import ai.gamemind.bridge.GameMindJsBridge
import ai.gamemind.model.GameMindModelManager
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewAssetLoader
import com.arm.aichat.InferenceEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {
    private lateinit var modelManager: GameMindModelManager
    private lateinit var webView: WebView
    private lateinit var statusView: TextView
    private var modelEngine: InferenceEngine? = null
    private var jsBridge: GameMindJsBridge? = null
    private var pageReady = false

    private val selectModel = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) loadSelectedModel(uri)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        modelManager = GameMindModelManager(applicationContext)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(16, 23, 19))
        }
        val toolbar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(12, 10, 12, 10)
            setBackgroundColor(Color.rgb(25, 35, 29))
        }
        statusView = TextView(this).apply {
            text = "النموذج المحلي غير محمّل"
            setTextColor(Color.WHITE)
            textSize = 13f
            gravity = android.view.Gravity.CENTER_VERTICAL
        }
        val chooseButton = Button(this).apply {
            text = "اختيار نموذج GGUF"
            setOnClickListener { selectModel.launch(arrayOf("*/*")) }
        }
        toolbar.addView(statusView, LinearLayout.LayoutParams(0, 52, 1f))
        toolbar.addView(chooseButton, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, 52
        ))
        root.addView(toolbar)

        webView = WebView(this)
        webView.setBackgroundColor(Color.rgb(16, 23, 19))
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ) = assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean = request.url.host != "appassets.androidplatform.net"

            override fun onPageFinished(view: WebView, url: String) {
                pageReady = url.startsWith("https://appassets.androidplatform.net/assets/")
                if (pageReady && modelEngine != null) connectJavascriptBridge()
            }
        }
        root.addView(webView, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
        ))
        setContentView(root)
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html")
    }

    private fun loadSelectedModel(uri: android.net.Uri) {
        statusView.text = "جارٍ فحص النموذج وتحميله..."
        lifecycleScope.launch {
            try {
                val loaded = modelManager.loadFromUri(uri)
                modelEngine = loaded
                statusView.text = "النموذج المحلي جاهز"
                if (pageReady) connectJavascriptBridge()
            } catch (error: Exception) {
                statusView.text = "تعذر تحميل النموذج"
                android.widget.Toast.makeText(
                    this@MainActivity,
                    error.message ?: "فشل تحميل النموذج",
                    android.widget.Toast.LENGTH_LONG
                ).show()
            }
        }
    }

    private fun connectJavascriptBridge() {
        val engine = modelEngine ?: return
        jsBridge?.close()
        webView.removeJavascriptInterface("GameMindAndroid")
        jsBridge = GameMindJsBridge(webView, engine)
        webView.addJavascriptInterface(jsBridge!!, "GameMindAndroid")
        webView.evaluateJavascript(
            "window.connectGameMindModel && window.connectGameMindModel();",
            null
        )
    }

    override fun onDestroy() {
        jsBridge?.close()
        webView.removeJavascriptInterface("GameMindAndroid")
        val manager = modelManager
        kotlinx.coroutines.CoroutineScope(
            kotlinx.coroutines.SupervisorJob() + Dispatchers.IO
        ).launch { manager.destroy() }
        super.onDestroy()
    }
}
