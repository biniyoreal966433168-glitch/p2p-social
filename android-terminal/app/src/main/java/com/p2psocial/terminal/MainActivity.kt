package com.p2psocial.terminal

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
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
    private lateinit var shellRuntime: AndroidShellRuntime
    private val appUrl = BuildConfig.APP_URL

    private fun mediaPermissions(): Array<String> {
        val permissions = mutableListOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= 33) {
            permissions += Manifest.permission.READ_MEDIA_IMAGES
            permissions += Manifest.permission.READ_MEDIA_VIDEO
            permissions += Manifest.permission.READ_MEDIA_AUDIO
        } else {
            @Suppress("DEPRECATION")
            permissions += Manifest.permission.READ_EXTERNAL_STORAGE
        }
        if (Build.VERSION.SDK_INT >= 34) permissions += Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
        if (Build.VERSION.SDK_INT >= 33) permissions += Manifest.permission.POST_NOTIFICATIONS
        return permissions.distinct().toTypedArray()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        shellRuntime = AndroidShellRuntime(this)
        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = BuildConfig.USE_LOCAL_TERMINAL
        webView.settings.allowContentAccess = false
        webView.settings.javaScriptCanOpenWindowsAutomatically = false
        // The integrated social app owns the native terminal bridge.
        // Route the existing profile.html terminal link to the bundled screen.
        webView.addJavascriptInterface(NativeBridge(), "P2PRuntime")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.scheme == "file" && (uri.path ?: "").startsWith("/android_asset/")) return false
                if (uri.scheme == "https" && uri.host == "p2p-social.vercel.app" &&
                    uri.path?.substringAfterLast('/') == "terminal.html") {
                    view.loadUrl("file:///android_asset/terminal.html")
                    return true
                }
                return !(uri.scheme == "https" && uri.host == "p2p-social.vercel.app")
            }
        }
        setContentView(webView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT
        ))
        if (savedInstanceState == null) {
            webView.loadUrl(appUrl)
        } else webView.restoreState(savedInstanceState)
        showPermissionsIntroduction()
    }

    private fun showPermissionsIntroduction() {
        val missing = mediaPermissions().filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isEmpty()) return
        AlertDialog.Builder(this)
            .setIcon(R.drawable.p2p_social_launcher)
            .setTitle("P2P Social · Permissions")
            .setMessage("Allow access when you use these features:\n\n" +
                "• Camera — take photos and videos\n" +
                "• Photos and videos — choose and upload media\n" +
                "• Microphone and audio — record voice messages and select audio\n" +
                "• Notifications — show background runtime status\n\n" +
                "Android controls each permission. You can deny any permission and enable it later in App Settings.")
            .setNegativeButton("Not now", null)
            .setPositiveButton("Continue") { _, _ -> requestPermissions(mediaPermissions(), MEDIA_PERMISSION_REQUEST) }
            .show()
    }

    private inner class NativeBridge {
        @JavascriptInterface
        fun run(action: String, requestId: String): String = when (action.trim().lowercase()) {
            "inspect", "status" -> shellRuntime.status()
            "runtime", "start" -> startNativeRuntime()
            "stop" -> stopNativeRuntime()
            "start-all" -> "NOT_READY: Linux userspace, PostgreSQL and Bicycle are not installed yet. No service was started."
            else -> shellRuntime.execute(action.trim().lowercase())
        }
    }

    private fun startNativeRuntime(): String {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            runOnUiThread {
                AlertDialog.Builder(this)
                    .setIcon(R.drawable.p2p_social_launcher)
                    .setTitle("P2P Social · Runtime notification")
                    .setMessage("Android requires notification permission for the ongoing runtime status.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Allow") { _, _ ->
                        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), RUNTIME_PERMISSION_REQUEST)
                    }.show()
            }
            return "PERMISSION_REQUIRED: Allow notifications, then run runtime again."
        }
        return try {
            val intent = Intent(this, NativeRuntimeService::class.java).setAction(NativeRuntimeService.ACTION_START)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent) else startService(intent)
            "STARTED: P2P Social's own Android runtime supervisor. Linux services are not installed yet."
        } catch (e: Exception) {
            "ERROR: Could not start runtime: ${e.message ?: e.javaClass.simpleName}"
        }
    }

    private fun stopNativeRuntime(): String {
        val stopped = stopService(Intent(this, NativeRuntimeService::class.java))
        return if (stopped) "STOP_REQUESTED: P2P Social runtime supervisor is stopping."
        else "INFO: P2P Social runtime supervisor is not running."
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == MEDIA_PERMISSION_REQUEST || requestCode == RUNTIME_PERMISSION_REQUEST) {
            val granted = grantResults.count { it == PackageManager.PERMISSION_GRANTED }
            Toast.makeText(this,
                if (granted > 0) "P2P Social permissions updated." else "Permission not granted. You can enable it later in App Settings.",
                Toast.LENGTH_LONG).show()
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    @Deprecated("Deprecated in Android")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
