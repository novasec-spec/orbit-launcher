package expo.modules.launcherapps

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * 0.4: counts unread notifications per app for the dots on icons.
 * Only package names and counts leave this service; nothing in the
 * notifications themselves is read or stored.
 */
class OrbitNotificationService : NotificationListenerService() {
  companion object {
    @Volatile var counts: Map<String, Int> = emptyMap()
    @Volatile var connected = false
    @Volatile var onChange: ((Map<String, Int>) -> Unit)? = null
  }

  override fun onListenerConnected() {
    connected = true
    recount()
  }

  override fun onListenerDisconnected() {
    connected = false
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    recount()
  }

  override fun onNotificationRemoved(sbn: StatusBarNotification?) {
    recount()
  }

  private fun recount() {
    val active = runCatching { activeNotifications }.getOrNull() ?: return
    val m = HashMap<String, Int>()
    for (n in active) {
      if (n.isOngoing || !n.isClearable) continue
      if ((n.notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) continue
      m[n.packageName] = (m[n.packageName] ?: 0) + 1
    }
    if (m != counts) {
      counts = m
      onChange?.invoke(m)
    }
  }
}
