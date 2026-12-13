package expo.modules.launcherapps

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Build
import android.view.accessibility.AccessibilityEvent

/**
 * 0.4: lets a home screen gesture lock the phone (Android 9+).
 * It reads nothing on screen; Android needs an accessibility service
 * for an app to press the lock button.
 */
class OrbitLockService : AccessibilityService() {
  companion object {
    @Volatile var instance: OrbitLockService? = null
  }

  override fun onServiceConnected() {
    instance = this
  }

  override fun onUnbind(intent: Intent?): Boolean {
    instance = null
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    instance = null
    super.onDestroy()
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {}

  override fun onInterrupt() {}

  fun lock(): Boolean =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN) else false
}
