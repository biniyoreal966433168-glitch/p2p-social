package com.p2psocial.terminal

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast

class MainActivity : Activity() {
    companion object { private const val TERMUX_PERMISSION_REQUEST = 4102 }
    private lateinit var webView: WebView
    private val appUrl = BuildConfig.APP_URL
    private val termuxBash = "/data/data/com.termux/files/usr/bin/bash"
    private val dollar = '$'

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false
        webView.settings.javaScriptCanOpenWindowsAutomatically = false
        // Register the bridge before the first page load. Android injects
        // JavascriptInterface objects into a page only when that page loads;
        // registering from onPageFinished is too late for terminal.html.
        // Navigation is restricted to the trusted P2P Social HTTPS origin below.
        webView.addJavascriptInterface(TermuxBridge(), "P2PTermux")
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
    }

    private inner class TermuxBridge {
        @JavascriptInterface
        fun run(action: String): String {
            val command = when (action) {
                "inspect" -> "echo DEVICE=\$(uname -a); echo PREFIX=\${dollar}PREFIX; echo POSTGRES=\$(command -v pg_ctl || echo missing); echo CLOUDFLARED=\$(command -v cloudflared || echo missing); echo GO=\$(go version 2>/dev/null || echo missing); echo BICYCLE_BINARY=\$([ -x \${dollar}HOME/bicycle/bicycle-mainnet/bicycle-processor ] && echo present || echo missing); echo PROCESSES; pgrep -af 'bicycle-processor|postgres|cloudflared' || true; echo POSTGRES_STATUS; pg_ctl -D \${dollar}PREFIX/var/lib/postgresql status 2>&1 || true; echo BICYCLE_LOG; tail -n 20 \${dollar}HOME/bicycle/bicycle-mainnet/bicycle-runtime.log 2>&1 || true; echo TUNNEL_LOG; tail -n 10 \${dollar}HOME/cloudflared-terminal.log 2>&1 || true"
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

            if (!isTermuxInstalled()) {
                return "ERROR: Termux is not installed. Install Termux from its official source, open it once, then retry."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                runOnUiThread {
                    AlertDialog.Builder(this@MainActivity)
                        .setIcon(R.drawable.p2p_social_launcher)
                        .setTitle("P2P Social · Termux Access")
                        .setMessage("P2P Social needs permission to send approved terminal commands to Termux. Android will show its system permission prompt next. No arbitrary shell commands or payment broadcasts are enabled.")
                        .setNegativeButton("Not now", null)
                        .setPositiveButton("Continue") { _, _ ->
                            requestPermissions(
                                arrayOf("com.termux.permission.RUN_COMMAND"),
                                TERMUX_PERMISSION_REQUEST
                            )
                        }
                        .show()
                }
                return "PERMISSION_REQUIRED: Approve the Android permission prompt, then run the command again."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:P2P Social dispatched '$action'. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start the P2P Social command service: ${e.message ?: e.javaClass.simpleName}"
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

    private fun isTermuxInstalled(): Boolean {
        return try {
            @Suppress("DEPRECATION")
            packageManager.getPackageInfo("com.termux", 0)
            true
        } catch (_: android.content.pm.PackageManager.NameNotFoundException) {
            false
        }
    }

    @Deprecated("Deprecated in Android")
    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == TERMUX_PERMISSION_REQUEST) {
            val granted = grantResults.isNotEmpty() &&
                grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED
            Toast.makeText(
                this,
                if (granted) "Termux command access enabled. Retry your command."
                else "Permission not granted. Check Android permissions and Termux settings.",
                Toast.LENGTH_LONG
            ).show()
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
