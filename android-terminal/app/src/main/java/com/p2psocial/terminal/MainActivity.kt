package com.p2psocial.terminal

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import java.io.IOException

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private val appUrl = BuildConfig.APP_URL
    private val termuxBash = "/data/data/com.termux/files/usr/bin/bash"
    private val dollar = '$'
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingSaveBytes: ByteArray? = null
    private var pendingSaveMime = "application/octet-stream"
    private val openFileRequest = 4101
    private val saveFileRequest = 4102

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = true
        webView.settings.javaScriptCanOpenWindowsAutomatically = false
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView,
                filePathCallback: ValueCallback<Array<Uri>>,
                fileChooserParams: FileChooserParams
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = filePathCallback
                return try {
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, false)
                    }
                    startActivityForResult(intent, openFileRequest)
                    true
                } catch (e: Exception) {
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = null
                    false
                }
            }
        }
        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            // Only allow HTTPS downloads from the P2P Social origin.
            val uri = Uri.parse(url)
            if (uri.scheme == "https" && uri.host == "p2p-social.vercel.app") {
                val request = android.app.DownloadManager.Request(uri)
                    .setMimeType(mimeType ?: "application/octet-stream")
                    .setTitle(android.webkit.URLUtil.guessFileName(url, contentDisposition, mimeType))
                    .setDescription("P2P Social file download")
                    .setNotificationVisibility(android.app.DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setAllowedOverMetered(true)
                    .setAllowedOverRoaming(false)
                (getSystemService(DOWNLOAD_SERVICE) as android.app.DownloadManager).enqueue(request)
            } else {
                webView.evaluateJavascript(
                    "window.P2PFiles && window.P2PFiles.onSaveResult && window.P2PFiles.onSaveResult(false,'Only P2P Social HTTPS downloads are allowed')",
                    null
                )
            }
        }
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                return !(uri.scheme == "https" && uri.host == "p2p-social.vercel.app")
            }

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                val uri = Uri.parse(url)
                val isTrustedTerminal = uri.scheme == "https" &&
                    uri.host == "p2p-social.vercel.app" &&
                    uri.path?.endsWith("/terminal.html") == true
                if (isTrustedTerminal) {
                    view.addJavascriptInterface(TerminalBridge(), "P2PTerminal")
                } else {
                    view.removeJavascriptInterface("P2PTerminal")
                }
            }
        }
        setContentView(webView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        if (savedInstanceState == null) webView.loadUrl(appUrl)
        else webView.restoreState(savedInstanceState)
    }

    private inner class TerminalBridge {
        @JavascriptInterface
        fun saveFile(fileName: String, mimeType: String, base64: String) {
            // Bound payload size to avoid exhausting app memory.
            if (base64.length > 28_000_000) {
                notifySave(false, "File is too large for the Android save dialog")
                return
            }
            try {
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                pendingSaveBytes = bytes
                pendingSaveMime = mimeType.ifBlank { "application/octet-stream" }
                runOnUiThread {
                    try {
                        val safeName = fileName.substringAfterLast('/').substringAfterLast('\\')
                            .replace(Regex("[^A-Za-z0-9._-]"), "_").take(100)
                            .ifBlank { "p2p-social-file.txt" }
                        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = pendingSaveMime
                            putExtra(Intent.EXTRA_TITLE, safeName)
                        }
                        startActivityForResult(intent, saveFileRequest)
                    } catch (e: Exception) {
                        pendingSaveBytes = null
                        notifySave(false, e.message ?: "Could not open Android save dialog")
                    }
                }
            } catch (e: Exception) {
                notifySave(false, e.message ?: "Invalid file data")
            }
        }

        @JavascriptInterface
        fun runScript(fileName: String, base64: String): String {
            if (!fileName.lowercase().endsWith(".sh")) return "ERROR: Only .sh scripts can be run from the file picker."
            if (base64.length > 1_400_000) return "ERROR: Script is larger than the 1 MB execution limit."
            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Native command runtime is not configured. The current Android build still requires the Termux command service."
            }
            return try {
                val script = String(Base64.decode(base64, Base64.DEFAULT), Charsets.UTF_8)
                if (script.isBlank()) return "ERROR: Script is empty."
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-lc", script))
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT: Script '" + fileName.take(80) + "' was dispatched to the Termux command service. Check Termux logs for its actual result."
            } catch (e: Exception) {
                "ERROR: Could not dispatch script: " + (e.message ?: e.javaClass.simpleName)
            }
        }

        @JavascriptInterface
        fun run(action: String): String {
            val command = when (action) {
                "postgres" ->
                    """pg_ctl -D "${dollar}PREFIX/var/lib/postgresql" -l "${dollar}PREFIX/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082 > "${dollar}HOME/cloudflared-terminal.log" 2>&1"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "${dollar}PREFIX/var/lib/postgresql" -l "${dollar}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "${dollar}HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported P2P Social command."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Native command runtime is not configured. The current Android build still requires the Termux command service."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-lc", command))
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:P2P Social dispatched '$action'. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start the command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "${dollar}HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="${dollar}HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
    }

    private fun notifySave(success: Boolean, message: String) {
        val safe = org.json.JSONObject.quote(message)
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.P2PFiles && window.P2PFiles.onSaveResult && window.P2PFiles.onSaveResult($success,$safe)",
                    null
                )
            }
        }
    }

    @Deprecated("Deprecated in Android")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == openFileRequest) {
            val result = if (resultCode == RESULT_OK && data?.data != null) arrayOf(data.data!!) else null
            fileChooserCallback?.onReceiveValue(result)
            fileChooserCallback = null
            return
        }
        if (requestCode == saveFileRequest) {
            val bytes = pendingSaveBytes
            pendingSaveBytes = null
            if (resultCode != RESULT_OK || data?.data == null || bytes == null) {
                notifySave(false, "Save cancelled")
                return
            }
            try {
                contentResolver.openOutputStream(data.data!!, "w")?.use { it.write(bytes) }
                    ?: throw IOException("Android could not open the selected destination")
                notifySave(true, "File saved on this device")
            } catch (e: Exception) {
                notifySave(false, e.message ?: "Could not save file")
            }
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    @Deprecated("Deprecated in Android")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack()
        else super.onBackPressed()
    }

    override fun onDestroy() {
        fileChooserCallback?.onReceiveValue(null)
        fileChooserCallback = null
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
