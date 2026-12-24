package com.p2psocial.terminal

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import org.json.JSONObject
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast

class MainActivity : Activity() {
    companion object {
        private const val MEDIA_PERMISSION_REQUEST = 4201
        private const val RUNTIME_PERMISSION_REQUEST = 4202
        private const val TERMUX_PACKAGE = "com.termux"
        private const val TERMUX_BASH = "/data/data/com.termux/files/usr/bin/bash"
        @Volatile private var activeWebView: WebView? = null

        fun deliverTermuxResult(requestId: String, result: String) {
            val target = activeWebView ?: return
            val idJson = JSONObject.quote(requestId)
            val resultJson = JSONObject.quote(result)
            target.post {
                target.evaluateJavascript(
                    "window.P2PTermuxResult && window.P2PTermuxResult($idJson, $resultJson);",
                    null
                )
            }
        }
    }

    private lateinit var webView: WebView
    private val appUrl = BuildConfig.APP_URL

    private fun mediaPermissions(): Array<String> {
        val permissions = mutableListOf(
            Manifest.permission.CAMERA,
            Manifest.permission.RECORD_AUDIO
        )
        if (Build.VERSION.SDK_INT >= 33) {
            permissions += Manifest.permission.READ_MEDIA_IMAGES
            permissions += Manifest.permission.READ_MEDIA_VIDEO
            permissions += Manifest.permission.READ_MEDIA_AUDIO
        } else {
            @Suppress("DEPRECATION")
            permissions += Manifest.permission.READ_EXTERNAL_STORAGE
        }
        if (Build.VERSION.SDK_INT >= 34) {
            permissions += Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
        }
        if (Build.VERSION.SDK_INT >= 33) {
            permissions += Manifest.permission.POST_NOTIFICATIONS
        }
        return permissions.distinct().toTypedArray()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        activeWebView = webView
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = BuildConfig.USE_LOCAL_TERMINAL
        webView.settings.allowContentAccess = false
        webView.settings.javaScriptCanOpenWindowsAutomatically = false
        // Keep the existing JavaScript bridge name so terminal.html remains compatible.
        webView.addJavascriptInterface(NativeBridge(), "P2PTermux")
        webView.addJavascriptInterface(NativeBridge(), "P2PRuntime")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (BuildConfig.USE_LOCAL_TERMINAL &&
                    uri.scheme == "file" &&
                    (uri.path ?: "").startsWith("/android_asset/")) return false
                return !(uri.scheme == "https" && uri.host == "p2p-social.vercel.app")
            }
        }
        setContentView(webView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        if (savedInstanceState == null) {
            if (BuildConfig.USE_LOCAL_TERMINAL) webView.loadUrl("file:///android_asset/terminal.html")
            else webView.loadUrl(appUrl)
        } else {
            webView.restoreState(savedInstanceState)
        }

        showPermissionsIntroduction()
    }

    private fun showPermissionsIntroduction() {
        val missing = mediaPermissions().filter {
            checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isEmpty()) return
        AlertDialog.Builder(this)
            .setIcon(R.drawable.p2p_social_launcher)
            .setTitle("P2P Social · Permissions")
            .setMessage(
                "Allow access when you use these features:\n\n" +
                "• Camera — take photos and videos\n" +
                "• Photos and videos — choose and upload media\n" +
                "• Microphone and audio — record voice messages and select audio\n" +
                "• Notifications — show background runtime status\n\n" +
                "Android controls each permission. You can deny any permission and enable it later in App Settings."
            )
            .setNegativeButton("Not now", null)
            .setPositiveButton("Continue") { _, _ ->
                requestPermissions(mediaPermissions(), MEDIA_PERMISSION_REQUEST)
            }
            .show()
    }

    private inner class NativeBridge {
        @JavascriptInterface
        fun run(action: String, requestId: String): String {
            return when (action.trim().lowercase()) {
                "inspect", "status" -> nativeStatus()
                "runtime" -> startNativeRuntime()
                "stop" -> stopNativeRuntime()
                "start-all", "start" ->
                    "NOT_READY: PostgreSQL, Bicycle and Cloudflared are not packaged as verified Android engines. No service was started."
                else -> runTermuxDiagnostic(action.trim().lowercase(), requestId)
            }
        }

        private fun nativeStatus(): String {
            val filesDir = filesDir.absolutePath
            val runtimeDir = java.io.File(filesDir, "runtime")
            val runtimeFiles = runtimeDir.list()?.joinToString(", ") ?: "empty"
            return buildString {
                appendLine("P2P SOCIAL ANDROID TERMINAL")
                appendLine("Execution mode: ANDROID APP + OPTIONAL TERMUX BRIDGE")
                appendLine("Termux installed: ${isTermuxInstalled()}")
                appendLine("Termux RUN_COMMAND permission: ${checkSelfPermission("com.termux.permission.RUN_COMMAND") == PackageManager.PERMISSION_GRANTED}")
                appendLine("Foreground supervisor: ${if (NativeRuntimeService.running) "RUNNING (supervisor only)" else "STOPPED"}")
                appendLine("Runtime directory: $runtimeDir")
                appendLine("Bundled runtime files: $runtimeFiles")
                appendLine("PostgreSQL engine: NOT BUNDLED")
                appendLine("Bicycle engine: NOT BUNDLED")
                appendLine("Cloudflared: NOT BUNDLED")
                appendLine("Payment broadcast: DISABLED")
                appendLine("Android: ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
            }
        }

        private fun isTermuxInstalled(): Boolean {
            return try {
                @Suppress("DEPRECATION")
                packageManager.getPackageInfo(TERMUX_PACKAGE, 0)
                true
            } catch (_: Exception) {
                false
            }
        }

        private fun runTermuxDiagnostic(action: String, requestId: String): String {
            val command = when (action) {
                "termux-check" ->
                    "printf 'TERMUX BRIDGE OK\\n'; printf 'HOME=%s\\n' \"\$HOME\"; uname -a; printf '\\nTOOLS\\n'; for x in bash go pg_ctl pg_isready psql cloudflared curl; do command -v \"\$x\" || true; done"
                "pwd" -> "pwd"
                "whoami" -> "whoami"
                "date" -> "date"
                "uname" -> "uname -a"
                "disk" -> "df -h \"\$HOME\""
                "memory" -> "free -h 2>&1 || cat /proc/meminfo | head -n 12"
                "processes" ->
                    "ps -A | grep -E '[b]icycle-processor|[p]ostgres|[c]loudflared' || echo 'No matching engine processes found'"
                "postgres" ->
                    "if command -v pg_isready >/dev/null 2>&1; then pg_isready -h 127.0.0.1 -p 5432; else echo 'pg_isready is not installed'; fi; if command -v pg_ctl >/dev/null 2>&1; then pg_ctl status -D \"\$PREFIX/var/lib/postgresql\" 2>&1 || true; fi"
                "bicycle" ->
                    "ps -A | grep '[b]icycle-processor' || echo 'Bicycle processor is not running'; if command -v curl >/dev/null 2>&1; then curl --max-time 3 -sS http://127.0.0.1:8082/v1/system/sync || true; fi"
                "cloudflared" ->
                    "ps -A | grep '[c]loudflared' || echo 'cloudflared process is not running'"
                else -> return "ERROR: Unsupported command. Type help for the supported read-only diagnostics."
            }

            if (!isTermuxInstalled()) {
                return "TERMUX_NOT_INSTALLED: Install Termux from its official source, then try again."
            }
            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") != PackageManager.PERMISSION_GRANTED) {
                return "PERMISSION_REQUIRED: Android Settings > Apps > P2P Social Terminal > Permissions > Additional permissions > Run commands in Termux environment."
            }

            return try {
                val resultIntent = Intent(this@MainActivity, TermuxResultReceiver::class.java)
                    .putExtra(TermuxResultReceiver.EXTRA_REQUEST_ID, requestId)
                val flags = PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_UPDATE_CURRENT or
                    (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
                val pendingResult = PendingIntent.getBroadcast(
                    this@MainActivity,
                    requestId.hashCode(),
                    resultIntent,
                    flags
                )

                val intent = Intent().apply {
                    setClassName(TERMUX_PACKAGE, "com.termux.app.RunCommandService")
                    action = "com.termux.RUN_COMMAND"
                    putExtra("com.termux.RUN_COMMAND_PATH", TERMUX_BASH)
                    putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-lc", command))
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                    putExtra("com.termux.RUN_COMMAND_COMMAND_LABEL", "P2P Social read-only diagnostic")
                    putExtra("com.termux.RUN_COMMAND_COMMAND_DESCRIPTION", "Runs a fixed, read-only device diagnostic.")
                    putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", pendingResult)
                }
                startService(intent)
                "SENT: Read-only '$action' diagnostic sent to Termux. Waiting for output..."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun startNativeRuntime(): String {
            if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread {
                    AlertDialog.Builder(this@MainActivity)
                        .setIcon(R.drawable.p2p_social_launcher)
                        .setTitle("P2P Social · Runtime notification")
                        .setMessage("Android requires notification permission so the foreground runtime can show its ongoing status.")
                        .setNegativeButton("Cancel", null)
                        .setPositiveButton("Allow") { _, _ ->
                            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), RUNTIME_PERMISSION_REQUEST)
                        }
                        .show()
                }
                return "PERMISSION_REQUIRED: Allow notifications, then run runtime again."
            }
            return try {
                val intent = Intent(this@MainActivity, NativeRuntimeService::class.java)
                    .setAction(NativeRuntimeService.ACTION_START)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent)
                else startService(intent)
                "DISPATCHED: Android foreground supervisor requested. This is only a supervisor, not the Bicycle engine."
            } catch (e: Exception) {
                "ERROR: Could not start native runtime: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun stopNativeRuntime(): String {
            val stopped = stopService(Intent(this@MainActivity, NativeRuntimeService::class.java))
            return if (stopped) "STOP_REQUESTED: Native runtime supervisor stop requested."
            else "INFO: Native runtime supervisor was not running."
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == MEDIA_PERMISSION_REQUEST || requestCode == RUNTIME_PERMISSION_REQUEST) {
            val granted = grantResults.count { it == PackageManager.PERMISSION_GRANTED }
            val message = if (granted > 0) {
                "P2P Social permissions updated. Some features may still need individual access."
            } else {
                "Permission not granted. You can enable access later in Android App Settings."
            }
            Toast.makeText(this, message, Toast.LENGTH_LONG).show()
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
        if (::webView.isInitialized) {
            if (activeWebView === webView) activeWebView = null
            webView.destroy()
        }
        super.onDestroy()
    }
}
