package com.p2psocial.terminal

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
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
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false
        webView.settings.javaScriptCanOpenWindowsAutomatically = false
        // Keep the existing JavaScript bridge name so terminal.html remains compatible.
        webView.addJavascriptInterface(NativeBridge(), "P2PTermux")
        webView.addJavascriptInterface(NativeBridge(), "P2PRuntime")
        webView.addJavascriptInterface(AppIconBridge(), "P2PAppIcon")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                return !(uri.scheme == "https" && uri.host == "p2p-social.vercel.app")
            }
        }
        setContentView(webView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        if (savedInstanceState == null) webView.loadUrl(appUrl)
        else webView.restoreState(savedInstanceState)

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


    private inner class AppIconBridge {
        @JavascriptInterface
        fun select(index: Int): String {
            if (index != 0 && index != 30) return "ERROR: Only launcher icons 01 and SANTA are available."
            return try {
                val pm = packageManager
                val selectedNumber = if (index == 30) 31 else 1\n                val selected = ComponentName(this@MainActivity, "com.p2psocial.terminal.Icon${selectedNumber.toString().padStart(2, '0')}")
                val aliases = (1..35).map { number ->
                    ComponentName(this@MainActivity, "com.p2psocial.terminal.Icon${number.toString().padStart(2, '0')}")
                }
                aliases.forEach { component ->
                    pm.setComponentEnabledSetting(
                        component,
                        if (component == selected) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                        else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP
                    )
                }
                "Android launcher icon ${if (index == 30) "SANTA" else "01"} selected. If the launcher caches the old icon, reopen the home screen."
            } catch (e: Exception) {
                "ERROR: Android launcher icon could not be changed: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        @JavascriptInterface
        fun current(): Int {
            return try {
                val pm = packageManager
                (1..35).firstOrNull { number ->
                    val component = ComponentName(this@MainActivity, "com.p2psocial.terminal.Icon${number.toString().padStart(2, '0')}")
                    pm.getComponentEnabledSetting(component) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
                        (number == 1 && pm.getComponentEnabledSetting(component) == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT)
                }?.minus(1) ?: 0
            } catch (_: Exception) { 0 }
        }
    }

    private inner class NativeBridge {
        @JavascriptInterface
        fun run(action: String): String {
            return when (action) {
                "inspect", "status" -> {
                    val filesDir = filesDir.absolutePath
                    val runtimeDir = java.io.File(filesDir, "runtime")
                    val runtimeFiles = runtimeDir.list()?.joinToString(", ") ?: "empty"
                    buildString {
                        appendLine("P2P SOCIAL NATIVE RUNTIME")
                        appendLine("Execution mode: ANDROID NATIVE")
                        appendLine("Termux dependency: NONE")
                        appendLine("Foreground supervisor: ${if (NativeRuntimeService.running) "RUNNING" else "STOPPED"}")
                        appendLine("Runtime directory: $runtimeDir")
                        appendLine("Bundled runtime files: $runtimeFiles")
                        appendLine("PostgreSQL engine: NOT BUNDLED")
                        appendLine("Bicycle engine: NOT BUNDLED")
                        appendLine("Cloudflared: NOT BUNDLED")
                        appendLine("Payment broadcast: DISABLED")
                        appendLine("Android: ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
                    }
                }
                "start-all", "runtime", "start" -> startNativeRuntime()
                "stop", "stop-all" -> stopNativeRuntime()
                "postgres", "bicycle", "cloudflared" ->
                    "NOT_READY: $action engine is not bundled as an Android/ARM64 executable yet. No process was started."
                else -> "ERROR: Unsupported native runtime action."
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
                return "PERMISSION_REQUIRED: Allow notifications, then run start-all again."
            }
            return try {
                val intent = Intent(this@MainActivity, NativeRuntimeService::class.java)
                    .setAction(NativeRuntimeService.ACTION_START)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent)
                else startService(intent)
                "DISPATCHED: Native foreground runtime start requested. Run inspect to verify its state. PostgreSQL and Bicycle are not bundled yet."
            } catch (e: Exception) {
                "ERROR: Could not start native runtime: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun stopNativeRuntime(): String {
            val stopped = stopService(Intent(this@MainActivity, NativeRuntimeService::class.java))
            return if (stopped) "STOP_REQUESTED: Native runtime service stop requested."
            else "INFO: Native runtime service was not running."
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
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
