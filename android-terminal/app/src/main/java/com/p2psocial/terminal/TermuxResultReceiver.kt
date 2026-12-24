package com.p2psocial.terminal

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle

/**
 * Receives the bounded result bundle returned by Termux RUN_COMMAND.
 * Only fixed read-only diagnostics are submitted by MainActivity.
 */
class TermuxResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val requestId = intent.getStringExtra(EXTRA_REQUEST_ID) ?: return
        val result: Bundle? = intent.getBundleExtra("result")
        val output = if (result == null) {
            "TERMUX_ERROR: Termux returned no result bundle. Check Termux version and allow-external-apps."
        } else {
            val stdout = result.getString("stdout").orEmpty()
            val stderr = result.getString("stderr").orEmpty()
            val exitCode = result.getInt("exitCode", -1)
            val error = result.getString("errmsg").orEmpty()
            buildString {
                if (stdout.isNotBlank()) append(stdout.trimEnd())
                if (stderr.isNotBlank()) {
                    if (isNotEmpty()) appendLine()
                    append("STDERR: ").append(stderr.trimEnd())
                }
                if (error.isNotBlank()) {
                    if (isNotEmpty()) appendLine()
                    append("TERMUX ERROR: ").append(error)
                }
                if (isEmpty()) append("(No command output)")
                appendLine()
                append("EXIT CODE: ").append(exitCode)
            }
        }
        MainActivity.deliverTermuxResult(requestId, output)
    }

    companion object {
        const val EXTRA_REQUEST_ID = "p2p_social_termux_request_id"
    }
}
