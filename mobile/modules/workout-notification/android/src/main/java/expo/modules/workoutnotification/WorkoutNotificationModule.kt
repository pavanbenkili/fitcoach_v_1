package expo.modules.workoutnotification

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WorkoutNotificationModule : Module() {
  private val main = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("WorkoutNotification")

    Function("show") { state: Map<String, Any?> ->
      val extras = Bundle().apply {
        putString("title", state["title"] as? String ?: "")
        putString("detail", state["detail"] as? String ?: "")
        putString("mode", state["mode"] as? String ?: "idle")
        putLong("endAt", (state["endAt"] as? Number)?.toLong() ?: 0L)
        putLong("startedAt", (state["startedAt"] as? Number)?.toLong() ?: 0L)
        putLong("duration", (state["duration"] as? Number)?.toLong() ?: 0L)
        putLong("remaining", (state["remaining"] as? Number)?.toLong() ?: 0L)
        putInt("percent", (state["percent"] as? Number)?.toInt() ?: 0)
        putBoolean("saver", state["saver"] as? Boolean ?: false)
      }
      val context = appContext.reactContext ?: return@Function
      main.post {
        WorkoutService.wanted = true
        val running = WorkoutService.instance
        if (running != null) {
          running.apply(extras)
        } else {
          // Android refuses to start this from the background; the next update in the app retries.
          runCatching {
            ContextCompat.startForegroundService(context, Intent(context, WorkoutService::class.java).putExtras(extras))
          }
        }
      }
    }

    Function("stop") {
      main.post {
        WorkoutService.wanted = false
        WorkoutService.instance?.finish()
      }
    }
  }
}
