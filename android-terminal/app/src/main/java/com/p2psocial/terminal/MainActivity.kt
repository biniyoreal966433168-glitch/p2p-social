package com.p2psocial.terminal

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private val appUrl = BuildConfig.APP_URL
    private val termuxBash = "/data/data/com.termux/files/usr/bin/bash"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = false
        webView.settings.javaScriptCanOpenWindowsAutomatically = false
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                return !(uri.scheme == "https" && uri.host == "p2p-social.vercel.app")
            }

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                val uri = android.net.Uri.parse(url)
                val isTrustedTerminal = uri.scheme == "https" &&
                    uri.host == "p2p-social.vercel.app" &&
                    uri.path?.endsWith("/terminal.html") == true
                if (isTrustedTerminal) {
                    view.addJavascriptInterface(TermuxBridge(), "P2PTermux")
                } else {
                    view.removeJavascriptInterface("P2PTermux")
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

    private inner class TermuxBridge {
        @JavascriptInterface
        fun run(action: String): String {
            val command = when (action) {
                "postgres" ->
                    """pg_ctl -D "${'/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "\$PREFIX/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "${'/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "\$PREFIX/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "${'/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "${'/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "\$PREFIX/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "${'/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="${'/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "\$PREFIX/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "${'/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "\$PREFIX/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "${'/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "${'/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "${'/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "${'/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="${'/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "${'/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start"""
                "cloudflared" ->
                    """cloudflared tunnel --url http://127.0.0.1:8082"""
                "bicycle" -> bicycleLoop()
                "start-all" -> """
                    pg_ctl -D "${'/var/lib/postgresql" -l "\$PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "${'/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "${'/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="${'/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql" -l "${'/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "${'/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "${'/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="${'/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "\$HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}PREFIX/var/lib/postgresql/server.log" start || true
                    nohup cloudflared tunnel --url http://127.0.0.1:8082 > "${'/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "\$HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/cloudflared-terminal.log" 2>&1 &
                    sleep 2
                    ${bicycleLoop()}
                """.trimIndent()
                else -> return "ERROR: Unsupported Termux action."
            }

            if (checkSelfPermission("com.termux.permission.RUN_COMMAND") !=
                android.content.pm.PackageManager.PERMISSION_GRANTED) {
                return "ERROR: Termux RUN_COMMAND permission is not granted. Enable external command access in Termux, then reopen/update this P2P Social APK."
            }

            return try {
                val intent = Intent("com.termux.RUN_COMMAND").apply {
                    setClassName("com.termux", "com.termux.app.RunCommandService")
                    putExtra("com.termux.RUN_COMMAND_PATH", termuxBash)
                    putStringArrayListExtra(
                        "com.termux.RUN_COMMAND_ARGUMENTS",
                        arrayListOf("-lc", command)
                    )
                    putExtra("com.termux.RUN_COMMAND_WORKDIR", "/data/data/com.termux/files/home")
                    putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
                }
                startService(intent)
                "SENT:Sent '$action' request to Termux. This confirms dispatch only, not that the process started successfully."
            } catch (e: Exception) {
                "ERROR: Could not start Termux command service: ${e.message ?: e.javaClass.simpleName}"
            }
        }

        private fun bicycleLoop(): String = """
            while true; do
              echo "Starting Bicycle Mainnet..."
              cd "${'/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="\$HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/bicycle/bicycle-mainnet" || exit 1
              set -a
              source .env
              set +a
              LD_LIBRARY_PATH="${'/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
}HOME/tongo-build/lib/linux" ./bicycle-processor 2>&1 | tee -a bicycle-runtime.log
              echo "Bicycle Mainnet stopped. Restarting in 5 seconds..."
              sleep 5
            done
        """.trimIndent()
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
