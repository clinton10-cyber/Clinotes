package tech.clinton.clinotes

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager

/** Foreground service that keeps Clinotes running while voice clips are being converted, so it works with the app in the background or the screen off. */
class KeepAlive : Service() {
    private var lock: PowerManager.WakeLock? = null

    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(NotificationChannel("convert", "Voice clip conversion", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, "convert")
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentTitle("Clinotes")
            .setContentText("Converting voice clips to text")
            .setContentIntent(open)
            .setOngoing(true)
            .build()
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else startForeground(7, n)
        } catch (_: Throwable) { stopSelf(); return START_NOT_STICKY }
        if (lock == null) {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "clinotes:convert").apply { setReferenceCounted(false); acquire(60 * 60 * 1000L) }
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        try { lock?.release() } catch (_: Throwable) {}
        lock = null
        super.onDestroy()
    }

    companion object {
        fun set(c: Context, on: Boolean) {
            try {
                val i = Intent(c, KeepAlive::class.java)
                if (on) { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i) else c.startService(i) } else c.stopService(i)
            } catch (_: Throwable) {}
        }
    }
}
