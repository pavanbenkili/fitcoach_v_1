package expo.modules.workoutnotification

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Keeps one notification with the workout timer on the lock screen. Android draws the clock
 * itself, so it stays correct while the app is asleep; this service only moves the green bar.
 */
class WorkoutService : Service() {
  companion object {
    var instance: WorkoutService? = null
    var wanted = false
    private const val CHANNEL = "workout_timer"
    private const val ID = 4101
  }

  private val handler = Handler(Looper.getMainLooper())
  private var state = Bundle()
  private var wakeLock: PowerManager.WakeLock? = null

  private val tick = object : Runnable {
    override fun run() {
      getSystemService(NotificationManager::class.java).notify(ID, build())
      if (counting() && left() > 0) handler.postDelayed(this, if (state.getBoolean("saver")) 5000L else 1000L)
      else release()
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
    if (Build.VERSION.SDK_INT >= 26) {
      val channel = NotificationChannel(CHANNEL, "Workout timer", NotificationManager.IMPORTANCE_DEFAULT).apply {
        setSound(null, null)
        enableVibration(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
      getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    state = intent?.extras ?: state
    val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
    ServiceCompat.startForeground(this, ID, build(), type)
    // A stop that arrived while the service was still starting.
    if (wanted) apply(state) else finish()
    return START_NOT_STICKY
  }

  fun apply(next: Bundle) {
    state = next
    handler.removeCallbacks(tick)
    release()
    if (counting() && left() > 0 && !state.getBoolean("saver")) {
      wakeLock = getSystemService(PowerManager::class.java)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "fitcoach:timer")
        .apply { acquire(left() + 2000L) }
    }
    tick.run()
  }

  fun finish() {
    handler.removeCallbacks(tick)
    release()
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onTaskRemoved(rootIntent: Intent?) = finish()

  override fun onDestroy() {
    handler.removeCallbacks(tick)
    release()
    instance = null
    super.onDestroy()
  }

  private fun release() {
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
  }

  private fun counting() = state.getString("mode").let { it == "work" || it == "rest" }

  private fun left() = (state.getLong("endAt") - System.currentTimeMillis()).coerceAtLeast(0L)

  private fun build(): Notification {
    val mode = state.getString("mode")
    val duration = state.getLong("duration").coerceAtLeast(1L)
    val remaining = if (counting()) left() else state.getLong("remaining")
    val over = counting() && remaining == 0L
    val title = when {
      over && mode == "rest" -> "REST OVER"
      over -> "TIME’S UP"
      else -> state.getString("title") ?: ""
    }
    val now = SystemClock.elapsedRealtime()
    val total = now - (System.currentTimeMillis() - state.getLong("startedAt")).coerceAtLeast(0L)
    val progress = when (mode) {
      "work", "rest", "paused" -> ((duration - remaining) * 1000 / duration).toInt().coerceIn(0, 1000)
      else -> state.getInt("percent") * 10
    }

    fun views(layout: Int) = RemoteViews(packageName, layout).apply {
      setTextViewText(R.id.wn_title, title)
      setTextViewText(R.id.wn_detail, state.getString("detail"))
      if (mode == "idle") {
        // No countdown: the big clock is the workout time.
        setChronometerCountDown(R.id.wn_clock, false)
        setChronometer(R.id.wn_clock, total, null, true)
      } else {
        setChronometerCountDown(R.id.wn_clock, true)
        setChronometer(R.id.wn_clock, now + remaining, null, counting() && !over)
      }
      setProgressBar(R.id.wn_bar, 1000, progress, false)
    }

    val big = views(R.layout.workout_notification).apply {
      setChronometer(R.id.wn_total, total, "Workout time %s", true)
    }

    val open = packageManager.getLaunchIntentForPackage(packageName)
    val tap = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    return NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.wn_icon)
      .setColor(0xFF34D399.toInt())
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(views(R.layout.workout_notification_small))
      .setCustomBigContentView(big)
      .setContentIntent(tap)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setSilent(true)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .build()
  }
}
