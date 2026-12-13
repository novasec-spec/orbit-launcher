package expo.modules.launcherapps

import android.annotation.SuppressLint
import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.LauncherApps
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.AlarmClock
import android.provider.Settings
import android.service.notification.NotificationListenerService
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream

/**
 * Native side of the Orbit launcher.
 * Lists launchable apps, renders their icons to cached PNG files,
 * launches apps and opens system screens. Additive: new functions
 * are appended, existing ones are kept stable.
 */
class LauncherAppsModule : Module() {
  private var packageReceiver: BroadcastReceiver? = null
  private var torchOn = false

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LauncherApps")

    Events("onPackagesChanged", "onHomePressed", "onNotificationsChanged")

    OnCreate {
      registerPackageReceiver()
      OrbitNotificationService.onChange = { counts -> sendEvent("onNotificationsChanged", mapOf("counts" to counts)) }
    }

    OnDestroy {
      OrbitNotificationService.onChange = null
      packageReceiver?.let { runCatching { context.unregisterReceiver(it) } }
      packageReceiver = null
    }

    // Android delivers a new HOME intent when the user presses Home while
    // the launcher is already in front. JS uses it to reset to page one.
    OnNewIntent { intent ->
      if (intent.hasCategory(Intent.CATEGORY_HOME)) {
        sendEvent("onHomePressed", mapOf("at" to System.currentTimeMillis()))
      }
    }

    AsyncFunction("getInstalledApps") {
      val pm = context.packageManager
      val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
      val self = context.packageName
      pm.queryIntentActivities(main, 0)
        .filter { it.activityInfo.packageName != self }
        .map { ri ->
          val ai = ri.activityInfo
          val appInfo = ai.applicationInfo
          val installed = runCatching { pm.getPackageInfo(ai.packageName, 0).firstInstallTime }.getOrDefault(0L)
          val category = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) categoryName(appInfo.category) else "other"
          mapOf(
            "key" to "${ai.packageName}/${ai.name}",
            "pkg" to ai.packageName,
            "activity" to ai.name,
            "label" to ri.loadLabel(pm).toString(),
            "category" to category,
            "installedAt" to installed.toDouble(),
            "system" to ((appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0)
          )
        }
        .sortedBy { (it["label"] as String).lowercase() }
    }

    // Renders the icon (adaptive icons included) once to the cache dir and
    // returns a file:// URI, so no base64 crosses the bridge.
    AsyncFunction("getAppIcon") { pkg: String, activity: String?, size: Int ->
      val px = size.coerceIn(48, 256)
      val dir = File(context.cacheDir, "orbit-icons").apply { mkdirs() }
      val safe = "${pkg}_${activity ?: "main"}_$px".replace(Regex("[^A-Za-z0-9_.]"), "_")
      val file = File(dir, "$safe.png")
      if (!file.exists()) {
        val pm = context.packageManager
        val drawable: Drawable = runCatching {
          if (activity != null) pm.getActivityIcon(ComponentName(pkg, activity)) else pm.getApplicationIcon(pkg)
        }.getOrElse { pm.defaultActivityIcon }
        val bmp = drawableToBitmap(drawable, px)
        FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
      }
      Uri.fromFile(file).toString()
    }

    // Full-bleed square icon for the Liquid style. Adaptive icons are drawn
    // without the system mask (the JS side clips them to a rounded square),
    // legacy icons sit on a white tile like a home screen that uses one shape.
    AsyncFunction("getAppIconSquare") { pkg: String, activity: String?, size: Int ->
      val px = size.coerceIn(48, 256)
      val dir = File(context.cacheDir, "orbit-icons").apply { mkdirs() }
      val safe = "sq_${pkg}_${activity ?: "main"}_$px".replace(Regex("[^A-Za-z0-9_.]"), "_")
      val file = File(dir, "$safe.png")
      if (!file.exists()) {
        val pm = context.packageManager
        val drawable: Drawable = runCatching {
          if (activity != null) pm.getActivityIcon(ComponentName(pkg, activity)) else pm.getApplicationIcon(pkg)
        }.getOrElse { pm.defaultActivityIcon }
        val bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && drawable is AdaptiveIconDrawable) {
          // Layers are 108dp with the visible 72dp in the middle, so draw them 1.5x and crop.
          val inset = px / 4
          drawable.background?.let { it.setBounds(-inset, -inset, px + inset, px + inset); it.draw(canvas) }
          drawable.foreground?.let { it.setBounds(-inset, -inset, px + inset, px + inset); it.draw(canvas) }
        } else {
          canvas.drawColor(Color.WHITE)
          val pad = (px * 0.16f).toInt()
          drawable.setBounds(pad, pad, px - pad, px - pad)
          drawable.draw(canvas)
        }
        FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
      }
      Uri.fromFile(file).toString()
    }

    AsyncFunction("clearIconCache") {
      File(context.cacheDir, "orbit-icons").deleteRecursively()
      true
    }

    AsyncFunction("launchApp") { pkg: String, activity: String? ->
      val intent = if (activity != null) {
        Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setComponent(ComponentName(pkg, activity))
      } else {
        context.packageManager.getLaunchIntentForPackage(pkg) ?: throw Exceptions.IllegalStateException("No launch intent for $pkg")
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
      startFromBestContext(intent)
      true
    }

    AsyncFunction("openAppInfo") { pkg: String ->
      startFromBestContext(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    AsyncFunction("uninstallApp") { pkg: String ->
      @Suppress("DEPRECATION")
      startFromBestContext(Intent(Intent.ACTION_DELETE, Uri.parse("package:$pkg")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    Function("isDefaultLauncher") {
      val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
      val res = context.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
      res?.activityInfo?.packageName == context.packageName
    }

    AsyncFunction("openHomeSettings") {
      val intent = Intent(Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      runCatching { startFromBestContext(intent) }.getOrElse {
        startFromBestContext(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    }

    // Pulls down the notification shade. EXPAND_STATUS_BAR is a normal
    // permission, so no prompt. Uses reflection because the API is hidden.
    AsyncFunction("expandNotifications") { quickSettings: Boolean ->
      @SuppressLint("WrongConstant")
      val sb = context.getSystemService("statusbar")
      val cls = Class.forName("android.app.StatusBarManager")
      val method = cls.getMethod(if (quickSettings) "expandSettingsPanel" else "expandNotificationsPanel")
      method.invoke(sb)
      true
    }

    // Opens a system settings screen by action name, e.g.
    // android.settings.WIFI_SETTINGS. Falls back to main settings.
    AsyncFunction("openSystemSettings") { action: String ->
      runCatching { startFromBestContext(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.getOrElse {
        startFromBestContext(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    }

    AsyncFunction("openUrl") { url: String ->
      startFromBestContext(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    AsyncFunction("webSearch") { query: String ->
      val intent = Intent(Intent.ACTION_WEB_SEARCH).putExtra("query", query).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      runCatching { startFromBestContext(intent) }.getOrElse {
        startFromBestContext(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/search?q=" + Uri.encode(query))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    }

    AsyncFunction("setTimer") { seconds: Int, message: String? ->
      val intent = Intent(AlarmClock.ACTION_SET_TIMER)
        .putExtra(AlarmClock.EXTRA_LENGTH, seconds)
        .putExtra(AlarmClock.EXTRA_SKIP_UI, false)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (message != null) intent.putExtra(AlarmClock.EXTRA_MESSAGE, message)
      startFromBestContext(intent)
      true
    }

    AsyncFunction("setAlarm") { hour: Int, minute: Int, message: String? ->
      val intent = Intent(AlarmClock.ACTION_SET_ALARM)
        .putExtra(AlarmClock.EXTRA_HOUR, hour)
        .putExtra(AlarmClock.EXTRA_MINUTES, minute)
        .putExtra(AlarmClock.EXTRA_SKIP_UI, false)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      if (message != null) intent.putExtra(AlarmClock.EXTRA_MESSAGE, message)
      startFromBestContext(intent)
      true
    }

    AsyncFunction("openDialer") { number: String ->
      startFromBestContext(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(number))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    AsyncFunction("openClock") {
      startFromBestContext(Intent(AlarmClock.ACTION_SHOW_ALARMS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    AsyncFunction("openCalendar") {
      val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_CALENDAR).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      startFromBestContext(intent)
      true
    }

    AsyncFunction("setTorch") { on: Boolean ->
      val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
      val id = cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }
        ?: throw Exceptions.IllegalStateException("No torch on this device")
      cm.setTorchMode(id, on)
      torchOn = on
      torchOn
    }

    AsyncFunction("toggleTorch") {
      val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
      val id = cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true }
        ?: throw Exceptions.IllegalStateException("No torch on this device")
      torchOn = !torchOn
      cm.setTorchMode(id, torchOn)
      torchOn
    }

    // 0.3: Android's own app usage, so "Most used" works from day one.
    // Needs Usage access, which the user turns on in Android settings.
    Function("hasUsageAccess") { hasUsageAccess() }

    AsyncFunction("getUsageStats") { days: Int ->
      if (!hasUsageAccess()) return@AsyncFunction emptyList<Map<String, Any>>()
      val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
      val end = System.currentTimeMillis()
      val begin = end - days.coerceIn(1, 60).toLong() * 24L * 3600L * 1000L
      val stats = usm.queryAndAggregateUsageStats(begin, end)
      stats.values
        .filter { it.totalTimeInForeground > 0 && it.packageName != context.packageName }
        .map {
          mapOf(
            "pkg" to it.packageName,
            "foregroundMs" to it.totalTimeInForeground.toDouble(),
            "lastUsed" to it.lastTimeUsed.toDouble()
          )
        }
    }

    // 0.4: rounded icon for the Classic look. White plates are swapped for a
    // tinted tile ("dark") or a colour tile ("color").
    AsyncFunction("getAppIconRounded") { pkg: String, activity: String?, size: Int, style: String ->
      val px = size.coerceIn(48, 256)
      val st = if (style == "color") "color" else "dark"
      val dir = File(context.cacheDir, "orbit-icons").apply { mkdirs() }
      val safe = "rd2_${st}_${pkg}_${activity ?: "main"}_$px".replace(Regex("[^A-Za-z0-9_.]"), "_")
      val file = File(dir, "$safe.png")
      if (!file.exists()) {
        val pm = context.packageManager
        val drawable: Drawable = runCatching {
          if (activity != null) pm.getActivityIcon(ComponentName(pkg, activity)) else pm.getApplicationIcon(pkg)
        }.getOrElse { pm.defaultActivityIcon }
        val bmp = IconStyler.rounded(drawable, px, st == "color")
        FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
      }
      Uri.fromFile(file).toString()
    }

    // 0.5: square, cleaned icon for the Liquid look (white plates swapped
    // for a tile). The JS side rounds and glosses it.
    AsyncFunction("getAppIconSquareClean") { pkg: String, activity: String?, size: Int, style: String ->
      val px = size.coerceIn(48, 256)
      val st = if (style == "color") "color" else "dark"
      val dir = File(context.cacheDir, "orbit-icons").apply { mkdirs() }
      val safe = "sqc_${st}_${pkg}_${activity ?: "main"}_$px".replace(Regex("[^A-Za-z0-9_.]"), "_")
      val file = File(dir, "$safe.png")
      if (!file.exists()) {
        val pm = context.packageManager
        val drawable: Drawable = runCatching {
          if (activity != null) pm.getActivityIcon(ComponentName(pkg, activity)) else pm.getApplicationIcon(pkg)
        }.getOrElse { pm.defaultActivityIcon }
        val bmp = IconStyler.square(drawable, px, st == "color")
        FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
      }
      Uri.fromFile(file).toString()
    }

    // 0.4: app shortcuts (long press menu). Android only shares them with
    // the phone's default home app.
    Function("canUseShortcuts") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) false
      else runCatching { (context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as LauncherApps).hasShortcutHostPermission() }.getOrDefault(false)
    }

    AsyncFunction("getShortcuts") { pkg: String ->
      val none = emptyList<Map<String, Any?>>()
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) return@AsyncFunction none
      val la = context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as LauncherApps
      if (!runCatching { la.hasShortcutHostPermission() }.getOrDefault(false)) return@AsyncFunction none
      val q = LauncherApps.ShortcutQuery()
        .setPackage(pkg)
        .setQueryFlags(
          LauncherApps.ShortcutQuery.FLAG_MATCH_DYNAMIC or
            LauncherApps.ShortcutQuery.FLAG_MATCH_MANIFEST or
            LauncherApps.ShortcutQuery.FLAG_MATCH_PINNED
        )
      val list = runCatching { la.getShortcuts(q, Process.myUserHandle()) }.getOrNull() ?: return@AsyncFunction none
      val dir = File(context.cacheDir, "orbit-icons").apply { mkdirs() }
      val density = context.resources.displayMetrics.densityDpi
      list
        .filter { it.isEnabled }
        .sortedWith(compareBy({ if (it.isDynamic) 1 else 0 }, { it.rank }))
        .distinctBy { it.id }
        .take(6)
        .map { si ->
          val safe = "sc_${pkg}_${si.id.hashCode()}_${si.lastChangedTimestamp}".replace(Regex("[^A-Za-z0-9_.-]"), "_")
          val file = File(dir, "$safe.png")
          val icon: String? = runCatching {
            if (!file.exists()) {
              val d = la.getShortcutIconDrawable(si, density) ?: return@runCatching null
              val bmp = drawableToBitmap(d, 96)
              FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
            }
            Uri.fromFile(file).toString()
          }.getOrNull()
          mapOf(
            "id" to si.id,
            "label" to (si.shortLabel?.toString() ?: si.id),
            "longLabel" to si.longLabel?.toString(),
            "icon" to icon
          )
        }
    }

    AsyncFunction("startShortcut") { pkg: String, id: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) throw Exceptions.IllegalStateException("Shortcuts need Android 7.1 or newer")
      val la = context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as LauncherApps
      la.startShortcut(pkg, id, null, null, Process.myUserHandle())
      true
    }

    // 0.4: notification dots. Needs Notification access for Orbit.
    Function("hasNotificationAccess") { hasNotificationAccess() }

    Function("getNotificationCounts") {
      if (hasNotificationAccess() && !OrbitNotificationService.connected && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        runCatching { NotificationListenerService.requestRebind(ComponentName(context, OrbitNotificationService::class.java)) }
      }
      OrbitNotificationService.counts
    }

    AsyncFunction("openNotificationAccess") {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
          .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, ComponentName(context, OrbitNotificationService::class.java).flattenToString())
      } else {
        Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      runCatching { startFromBestContext(intent) }.getOrElse {
        startFromBestContext(Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    }

    // 0.4: lock the screen from a gesture (Android 9+, needs Orbit's
    // accessibility service switched on).
    Function("hasLockAccess") { OrbitLockService.instance != null || lockServiceEnabled() }

    AsyncFunction("lockScreen") {
      val svc = OrbitLockService.instance ?: throw Exceptions.IllegalStateException("Turn on Orbit screen lock in Accessibility settings first")
      svc.lock()
    }

    AsyncFunction("openAccessibilitySettings") {
      startFromBestContext(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    Function("getDeviceInfo") {
      mapOf(
        "release" to Build.VERSION.RELEASE,
        "sdkInt" to Build.VERSION.SDK_INT,
        "model" to Build.MODEL,
        "manufacturer" to Build.MANUFACTURER,
        "abi" to (Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown")
      )
    }
  }

  private fun hasUsageAccess(): Boolean {
    val ops = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
      @Suppress("DEPRECATION")
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  private fun hasNotificationAccess(): Boolean {
    val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: return false
    return enabled.contains(context.packageName + "/")
  }

  private fun lockServiceEnabled(): Boolean {
    val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
    return enabled.split(':').any { it.startsWith(context.packageName + "/") && it.endsWith("OrbitLockService") }
  }

  private fun startFromBestContext(intent: Intent) {
    val activity = appContext.currentActivity
    if (activity != null) activity.startActivity(intent) else context.startActivity(intent)
  }

  private fun registerPackageReceiver() {
    val ctx = appContext.reactContext ?: return
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_PACKAGE_ADDED)
      addAction(Intent.ACTION_PACKAGE_REMOVED)
      addAction(Intent.ACTION_PACKAGE_CHANGED)
      addAction(Intent.ACTION_PACKAGE_REPLACED)
      addDataScheme("package")
    }
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(c: Context?, intent: Intent?) {
        sendEvent("onPackagesChanged", mapOf(
          "action" to (intent?.action ?: ""),
          "pkg" to (intent?.data?.schemeSpecificPart ?: "")
        ))
      }
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ctx.registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
    } else {
      @Suppress("UnspecifiedRegisterReceiverFlag")
      ctx.registerReceiver(receiver, filter)
    }
    packageReceiver = receiver
  }

  private fun drawableToBitmap(d: Drawable, px: Int): Bitmap {
    if (d is BitmapDrawable && d.bitmap != null) {
      return Bitmap.createScaledBitmap(d.bitmap, px, px, true)
    }
    val bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    d.setBounds(0, 0, px, px)
    d.draw(canvas)
    return bmp
  }

  private fun categoryName(c: Int): String = when (c) {
    ApplicationInfo.CATEGORY_GAME -> "games"
    ApplicationInfo.CATEGORY_AUDIO, ApplicationInfo.CATEGORY_VIDEO, ApplicationInfo.CATEGORY_IMAGE -> "media"
    ApplicationInfo.CATEGORY_SOCIAL -> "social"
    ApplicationInfo.CATEGORY_NEWS -> "news"
    ApplicationInfo.CATEGORY_MAPS -> "maps"
    ApplicationInfo.CATEGORY_PRODUCTIVITY -> "work"
    else -> "other"
  }
}
