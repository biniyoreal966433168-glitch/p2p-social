package com.p2psocial.terminal

import android.content.Context
import android.os.Build
import java.io.File
import java.util.concurrent.TimeUnit

/**
 * App-owned Android command bootstrap. No Termux calls and no user-supplied
 * shell text execution. This is not yet a full Linux distribution.
 */
class AndroidShellRuntime(context: Context) {
    private val appContext = context.applicationContext
    private val root = File(appContext.filesDir, "linux-runtime").apply { mkdirs() }
    private val home = File(root, "home").apply { mkdirs() }
    private val tmp = File(root, "tmp").apply { mkdirs() }

    fun status(): String = buildString {
        appendLine("P2P SOCIAL INDEPENDENT TERMINAL")
        appendLine("Execution: P2P Social Android app process")
        appendLine("Termux dependency: NONE")
        appendLine("Root access: NOT REQUIRED")
        appendLine("Android: ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
        appendLine("ABI: ${Build.SUPPORTED_ABIS.joinToString()}")
        appendLine("Private runtime: ${root.absolutePath}")
        appendLine("Home: ${home.absolutePath}")
        appendLine("Linux userspace: NOT INSTALLED")
        appendLine("Bash / package manager: NOT INSTALLED")
        appendLine("PostgreSQL: NOT INSTALLED")
        appendLine("Bicycle: NOT INSTALLED")
        appendLine("Payment broadcast: DISABLED")
    }.trimEnd()

    fun execute(command: String): String {
        val spec = when (command) {
            "pwd" -> listOf("/system/bin/pwd")
            "whoami" -> listOf("/system/bin/id", "-un")
            "date" -> listOf("/system/bin/date")
            "uname" -> listOf("/system/bin/uname", "-a")
            "disk" -> listOf("/system/bin/df", "-h", appContext.filesDir.absolutePath)
            "memory" -> listOf("/system/bin/sh", "-c", "cat /proc/meminfo | head -n 12")
            "processes" -> listOf("/system/bin/ps", "-A")
            "ls" -> listOf("/system/bin/ls", "-la", home.absolutePath)
            "postgres" -> return "NOT_INSTALLED: PostgreSQL engine is not bundled in this Android build."
            "cloudflared" -> return "NOT_INSTALLED: cloudflared binary is not bundled in this Android build."
            "bicycle" -> return "NOT_INSTALLED: Bicycle ARM64 engine is not bundled in this Android build."
            "help" -> return "Commands: help, status, inspect, pwd, whoami, date, uname, disk, memory, processes, ls, runtime, stop, postgres, cloudflared, bicycle.\\nOnly fixed Android diagnostics are enabled; Termux is not required."
            else -> return "COMMAND_NOT_AVAILABLE: '$command'. Type help."
        }
        return try {
            val process = ProcessBuilder(spec).directory(home).redirectErrorStream(true).apply {
                environment()["HOME"] = home.absolutePath
                environment()["TMPDIR"] = tmp.absolutePath
            }.start()
            if (!process.waitFor(4, TimeUnit.SECONDS)) {
                process.destroyForcibly()
                return "TIMEOUT: command exceeded 4 seconds."
            }
            val output = process.inputStream.bufferedReader().use { it.readText() }
            output.trim().ifEmpty { "(no output)" } + "\nEXIT CODE: " + process.exitValue()
        } catch (e: Exception) {
            "COMMAND_ERROR: ${e.message ?: e.javaClass.simpleName}"
        }
    }
}
