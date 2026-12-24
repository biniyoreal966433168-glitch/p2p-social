package com.p2psocial.terminal

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.Process
import java.io.File

/**
 * P2P Social's own foreground runtime supervisor.
 * It deliberately does not invoke Termux or accept arbitrary shell input.
 * Actual PostgreSQL/Bicycle engines must be bundled as Android/ARM64 builds
 * before those services can be launched here.
 */
class NativeRuntimeService : Service() {
    companion object {
        const val ACTION_START = "com.p2psocial.runtime.START"
        const val ACTION_STOP = "com.p2psocial.runtime.STOP"
        const val CHANNEL_ID = "p2p_native_runtime"
        const val NOTIFICATION_ID = 7301
        @Volatile var running: Boolean = false
            private set
        @Volatile var startedAt: Long = 0L
            private set
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        startForeground(NOTIFICATION_ID, buildNotification("P2P Social runtime is active"))
        running = true
        startedAt = System.currentTimeMillis()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                running = false
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_START, null -> {
                running = true
                updateNotification("P2P Social runtime supervisor is running")
            }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "P2P Social Runtime",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Visible status for the P2P Social background runtime"
                setShowBadge(false)
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    private fun buildNotification(message: String): Notification {
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        return builder
            .setSmallIcon(R.drawable.p2p_social_launcher)
            .setContentTitle("P2P Social Runtime")
            .setContentText(message)
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .build()
    }

    private fun updateNotification(message: String) {
        getSystemService(NotificationManager::class.java)
            .notify(NOTIFICATION_ID, buildNotification(message))
    }
}
