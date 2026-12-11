const {
  withAndroidManifest,
  withDangerousMod,
  withAppBuildGradle,
} = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

const SERVICE_CLASS_SUFFIX = ".notifications.IntriHubFirebaseMessagingService";
const REDIRECT_ACTIVITY_SUFFIX = ".notifications.AppUpdateRedirectActivity";

const DAY_COLORS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <color name="update_card_bg">#F2F5FB</color>
  <color name="update_card_stroke">#E2E8F0</color>
  <color name="update_badge_bg">#FFFFFF</color>
  <color name="update_badge_stroke">#E2E8F0</color>
  <color name="update_brand_text">#0F172A</color>
  <color name="update_time_text">#64748B</color>
  <color name="update_title_text">#0B1220</color>
  <color name="update_cta_bg">#003478</color>
  <color name="update_cta_text">#FFFFFF</color>
</resources>
`;

const NIGHT_COLORS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <color name="update_card_bg">#1B2230</color>
  <color name="update_card_stroke">#2A3447</color>
  <color name="update_badge_bg">#FFFFFF</color>
  <color name="update_badge_stroke">#334155</color>
  <color name="update_brand_text">#E2E8F0</color>
  <color name="update_time_text">#94A3B8</color>
  <color name="update_title_text">#FFFFFF</color>
  <color name="update_cta_bg">#1D63DC</color>
  <color name="update_cta_text">#FFFFFF</color>
</resources>
`;

const BG_CARD_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/update_card_bg" />
  <stroke android:width="1dp" android:color="@color/update_card_stroke" />
  <corners android:radius="20dp" />
</shape>
`;

const BG_BADGE_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/update_badge_bg" />
  <stroke android:width="1dp" android:color="@color/update_badge_stroke" />
  <corners android:radius="14dp" />
</shape>
`;

const BG_CTA_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@color/update_cta_bg" />
  <corners android:radius="999dp" />
</shape>
`;

const NOTIFICATION_LAYOUT_XML = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/update_card_root"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:background="@drawable/bg_update_card"
    android:gravity="center_vertical"
    android:orientation="horizontal"
    android:paddingStart="10dp"
    android:paddingTop="6dp"
    android:paddingEnd="10dp"
    android:paddingBottom="6dp">

  <FrameLayout
      android:id="@+id/update_badge_frame"
      android:layout_width="36dp"
      android:layout_height="36dp"
      android:background="@drawable/bg_update_badge"
      android:padding="4dp">

    <ImageView
        android:id="@+id/iv_update_logo"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:contentDescription="IntriHub"
        android:scaleType="fitCenter"
        android:src="@drawable/ic_update_intri_mark" />
  </FrameLayout>

  <LinearLayout
      android:layout_width="0dp"
      android:layout_height="wrap_content"
      android:layout_marginStart="11dp"
      android:layout_weight="1"
      android:orientation="vertical">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

      <TextView
          android:id="@+id/tv_app_name"
          android:layout_width="0dp"
          android:layout_height="wrap_content"
          android:layout_weight="1"
          android:ellipsize="end"
          android:maxLines="1"
          android:text="IntriHub"
          android:textColor="@color/update_brand_text"
          android:textSize="13sp"
          android:textStyle="bold" />

      <TextView
          android:id="@+id/tv_time_label"
          android:layout_width="wrap_content"
          android:layout_height="wrap_content"
          android:layout_marginStart="8dp"
          android:maxLines="1"
          android:text="now"
          android:textColor="@color/update_time_text"
          android:textSize="12sp" />
    </LinearLayout>

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:gravity="center_vertical"
        android:orientation="horizontal">

      <TextView
          android:id="@+id/tv_update_title"
          android:layout_width="0dp"
          android:layout_height="wrap_content"
          android:layout_marginEnd="10dp"
          android:layout_weight="1"
          android:ellipsize="end"
          android:maxLines="1"
          android:text="Update Available!"
          android:textColor="@color/update_title_text"
          android:textSize="14sp"
          android:textStyle="bold" />

      <TextView
          android:id="@+id/btn_update_now"
          android:layout_width="wrap_content"
          android:layout_height="wrap_content"
          android:background="@drawable/bg_update_cta"
          android:gravity="center"
          android:maxLines="1"
          android:minHeight="24dp"
          android:paddingStart="12dp"
          android:paddingTop="3dp"
          android:paddingEnd="12dp"
          android:paddingBottom="3dp"
          android:text="Update Now"
          android:textColor="@color/update_cta_text"
          android:textSize="11sp"
          android:textStyle="bold" />
    </LinearLayout>
  </LinearLayout>
</LinearLayout>
`;

const NOTIFICATION_RICH_EXPANDED_XML = `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/rich_expanded_root"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:background="@drawable/bg_update_card"
    android:orientation="vertical"
    android:paddingStart="12dp"
    android:paddingTop="8dp"
    android:paddingEnd="12dp"
    android:paddingBottom="8dp">

  <!-- Header Row: Logo + App Name + Time -->
  <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:gravity="center_vertical"
      android:orientation="horizontal">

    <FrameLayout
        android:layout_width="32dp"
        android:layout_height="32dp"
        android:background="@drawable/bg_update_badge"
        android:padding="3dp">
      <ImageView
          android:id="@+id/iv_expanded_logo"
          android:layout_width="match_parent"
          android:layout_height="match_parent"
          android:scaleType="fitCenter"
          android:src="@drawable/ic_update_intri_mark" />
    </FrameLayout>

    <TextView
        android:id="@+id/tv_expanded_app_name"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_marginStart="8dp"
        android:layout_weight="1"
        android:ellipsize="end"
        android:maxLines="1"
        android:text="IntriHub"
        android:textColor="@color/update_brand_text"
        android:textSize="12sp"
        android:textStyle="bold" />

    <TextView
        android:id="@+id/tv_expanded_time"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="now"
        android:textColor="@color/update_time_text"
        android:textSize="11sp" />
  </LinearLayout>

  <!-- Title & Body -->
  <TextView
      android:id="@+id/tv_expanded_title"
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:layout_marginTop="5dp"
      android:ellipsize="end"
      android:maxLines="1"
      android:textColor="@color/update_title_text"
      android:textSize="14sp"
      android:textStyle="bold" />

  <TextView
      android:id="@+id/tv_expanded_body"
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:layout_marginTop="2dp"
      android:ellipsize="end"
      android:maxLines="2"
      android:textColor="@color/update_brand_text"
      android:textSize="12sp" />

  <!-- Optional Banner Image -->
  <ImageView
      android:id="@+id/iv_expanded_banner"
      android:layout_width="match_parent"
      android:layout_height="140dp"
      android:layout_marginTop="8dp"
      android:scaleType="centerCrop"
      android:visibility="gone" />

  <!-- Bottom Action Bar: Countdown + CTA Button -->
  <LinearLayout
      android:layout_width="match_parent"
      android:layout_height="wrap_content"
      android:layout_marginTop="6dp"
      android:gravity="center_vertical"
      android:orientation="horizontal">

    <LinearLayout
        android:id="@+id/layout_countdown"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_weight="1"
        android:gravity="center_vertical"
        android:orientation="horizontal"
        android:visibility="gone">
      <TextView
          android:layout_width="wrap_content"
          android:layout_height="wrap_content"
          android:text="⏰ Ends in: "
          android:textColor="#E11D48"
          android:textSize="11sp"
          android:textStyle="bold" />
      <Chronometer
          android:id="@+id/chronometer_countdown"
          android:layout_width="wrap_content"
          android:layout_height="wrap_content"
          android:countDown="true"
          android:textColor="#E11D48"
          android:textSize="11sp"
          android:textStyle="bold" />
    </LinearLayout>

    <TextView
        android:id="@+id/btn_expanded_cta"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:background="@drawable/bg_update_cta"
        android:gravity="center"
        android:minHeight="32dp"
        android:paddingStart="14dp"
        android:paddingTop="6dp"
        android:paddingEnd="14dp"
        android:paddingBottom="6dp"
        android:text="Shop Now"
        android:textColor="@color/update_cta_text"
        android:textSize="12sp"
        android:textStyle="bold" />
  </LinearLayout>
</LinearLayout>
`;

function renderRedirectActivityKt(packageName) {
  return `package ${packageName}.notifications

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.core.app.NotificationManagerCompat

/**
 * Universal redirect Activity for IntriHub notifications.
 * Seamlessly routes to Google Play for app updates or to MainActivity for in-app whitelisted deep links.
 */
class AppUpdateRedirectActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    val notificationId = intent?.getIntExtra(EXTRA_NOTIFICATION_ID, -1) ?: -1
    if (notificationId != -1) {
      try {
        NotificationManagerCompat.from(this).cancel(notificationId)
      } catch (_: Exception) {}
    }

    val deepLink = intent?.getStringExtra(EXTRA_DEEP_LINK)?.takeIf { it.isNotBlank() }
    val storeUrl = intent?.getStringExtra(EXTRA_STORE_URL)?.takeIf { it.isNotBlank() }
    val webUrl = intent?.getStringExtra(EXTRA_WEB_URL)?.takeIf { it.isNotBlank() }
    val pkg = intent?.getStringExtra(EXTRA_PACKAGE_NAME)?.takeIf { it.isNotBlank() } ?: packageName

    when {
      !storeUrl.isNullOrBlank() -> openPlayStore(storeUrl, webUrl ?: "https://play.google.com/store/apps/details?id=$pkg")
      !deepLink.isNullOrBlank() -> openDeepLink(deepLink, pkg)
      else -> openMainActivity(pkg)
    }

    finish()
  }

  private fun openDeepLink(deepLink: String, pkg: String) {
    try {
      val uri = if (deepLink.startsWith("http://") || deepLink.startsWith("https://") || deepLink.contains("://")) {
        Uri.parse(deepLink)
      } else {
        val scheme = if (pkg.contains("business")) "intrihub-biz" else "intrihub"
        Uri.parse("$scheme://$deepLink")
      }
      val appIntent = Intent(Intent.ACTION_VIEW, uri).apply {
        setPackage(pkg)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      }
      startActivity(appIntent)
    } catch (_: Exception) {
      openMainActivity(pkg)
    }
  }

  private fun openMainActivity(pkg: String) {
    try {
      val launchIntent = packageManager.getLaunchIntentForPackage(pkg)?.apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      }
      if (launchIntent != null) {
        startActivity(launchIntent)
      }
    } catch (_: Exception) {}
  }

  private fun openPlayStore(storeUrl: String, webUrl: String) {
    try {
      val playIntent = Intent(Intent.ACTION_VIEW, Uri.parse(storeUrl)).apply {
        setPackage("com.android.vending")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      startActivity(playIntent)
      return
    } catch (_: Exception) {}

    try {
      val marketIntent = Intent(Intent.ACTION_VIEW, Uri.parse(storeUrl)).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      startActivity(marketIntent)
      return
    } catch (_: Exception) {}

    try {
      val browserIntent = Intent(Intent.ACTION_VIEW, Uri.parse(webUrl)).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      startActivity(browserIntent)
    } catch (_: Exception) {}
  }

  companion object {
    const val EXTRA_DEEP_LINK = "extra_deep_link"
    const val EXTRA_STORE_URL = "extra_store_url"
    const val EXTRA_WEB_URL = "extra_web_url"
    const val EXTRA_PACKAGE_NAME = "extra_package_name"
    const val EXTRA_NOTIFICATION_ID = "extra_notification_id"
  }
}
`;
}

function renderMessagingServiceKt(packageName) {
  return `package ${packageName}.notifications

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.RemoteMessage
import ${packageName}.R
import expo.modules.notifications.service.ExpoFirebaseMessagingService
import org.json.JSONObject
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/**
 * Universal Native Notification Service for IntriHub.
 * Handles high-priority FCM data & notification payloads across all campaign types:
 * APP_UPDATE, OFFER, SALE, WISH, COUNTDOWN, STOCK_ALERT, and order lifecycles.
 * Renders full-colour branding, accent colour, banner image, native chronometer countdown,
 * and deep-link CTA action, with resilient fallback to avoid any crashes on unknown fields.
 */
class IntriHubFirebaseMessagingService : ExpoFirebaseMessagingService() {

  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    wakeUpScreen()
    try {
      val payload = extractPayloadJson(remoteMessage.data)

      val type = payload.optString("type", remoteMessage.data["type"] ?: "").trim().uppercase()
      if (type == "APP_UPDATE" || payload.has("countdownEndsAt")) {
        showRichNativeNotification(payload, remoteMessage)
        return
      }

      // All 24 customer notification types (including item-image & promo pushes)
      // render via our full-width compact per-type styled RemoteViews + original ringtone.
      showStandardNotification(payload, remoteMessage)
    } catch (t: Throwable) {
      try {
        showFallbackNotification(remoteMessage)
      } catch (_: Throwable) {
        try {
          super.onMessageReceived(remoteMessage)
        } catch (_: Throwable) {}
      }
    }
  }

  private fun wakeUpScreen() {
    try {
      val pm = getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager ?: return
      @Suppress("DEPRECATION")
      val wl = pm.newWakeLock(
        android.os.PowerManager.SCREEN_BRIGHT_WAKE_LOCK or android.os.PowerManager.ACQUIRE_CAUSES_WAKEUP,
        "\${packageName}:NotifWakeLock"
      )
      wl.acquire(4500L)
    } catch (_: Throwable) {}
  }

  private fun isJsonObjectString(value: String?): Boolean {
    if (value.isNullOrBlank()) return false
    val trimmed = value.trim()
    return trimmed.startsWith("{") && trimmed.endsWith("}")
  }

  private fun resolveHumanReadableBody(payload: JSONObject, remoteMessage: RemoteMessage, fallback: String): String {
    val candidates = listOf(
      remoteMessage.notification?.body,
      remoteMessage.data["notifText"],
      payload.optString("notifText", ""),
      remoteMessage.data["message"],
      payload.optString("message", ""),
      payload.optString("body", ""),
      remoteMessage.data["body"]
    )
    for (candidate in candidates) {
      if (!candidate.isNullOrBlank() && !isJsonObjectString(candidate)) {
        return candidate.replace(Regex("""\\s{2,}"""), " ").trim()
      }
    }
    return fallback
  }

  private fun extractPayloadJson(data: Map<String, String>): JSONObject {
    val merged = JSONObject()
    val rawBody = data["body"]
    if (!rawBody.isNullOrBlank() && isJsonObjectString(rawBody)) {
      try {
        val parsed = JSONObject(rawBody)
        val keys = parsed.keys()
        while (keys.hasNext()) {
          val k = keys.next()
          merged.put(k, parsed.opt(k))
        }
      } catch (_: Exception) {}
    }
    for ((k, v) in data) {
      if (k != "body" && !merged.has(k)) {
        merged.put(k, v)
      }
    }
    return merged
  }

  private fun showRichNativeNotification(payload: JSONObject, remoteMessage: RemoteMessage) {
    val isBusiness = packageName.contains("business")
    val defaultAppName = if (isBusiness) "IntriHub Business" else "IntriHub"
    val rawAppName = payload.optString("appName", "").ifBlank { defaultAppName }

    val rawTitle = payload.optString("title", "").ifBlank {
      remoteMessage.notification?.title ?: defaultAppName
    }
    val cleanTitle = rawTitle.replace(Regex("""\\s{2,}"""), " ").trim()

    val rawBody = resolveHumanReadableBody(payload, remoteMessage, "Tap to view update")
    val cleanBody = rawBody

    val type = payload.optString("type", "").trim().uppercase()
    val isAppUpdate = type == "APP_UPDATE"

    val defaultCta = if (isAppUpdate) "Update Now" else "Shop Now"
    val ctaLabel = payload.optString("ctaLabel", "").ifBlank { defaultCta }
    val timeLabel = payload.optString("timestampLabel", "").ifBlank { "now" }

    val deepLink = payload.optString("deepLink", "").ifBlank {
      payload.optString("target", "").ifBlank {
        payload.optString("ctaUrl", "")
      }
    }

    val storeUrl = if (isAppUpdate) {
      payload.optString("storeUrl", "").ifBlank { "market://details?id=${packageName}" }
    } else null

    val webUrl = if (isAppUpdate) {
      payload.optString("webUrl", "").ifBlank { "https://play.google.com/store/apps/details?id=${packageName}" }
    } else null

    val accentHex = payload.optString("accentColor", "").ifBlank {
      payload.optString("color", "").ifBlank { if (isBusiness) "#F26522" else "#003478" }
    }
    val accentColorInt = try {
      Color.parseColor(accentHex)
    } catch (_: Throwable) {
      Color.parseColor(if (isBusiness) "#F26522" else "#003478")
    }

    val soundUri = if (isAppUpdate) {
      Uri.parse("\${ContentResolver.SCHEME_ANDROID_RESOURCE}://${packageName}/\${R.raw.ring}")
    } else {
      Uri.parse("\${ContentResolver.SCHEME_ANDROID_RESOURCE}://${packageName}/\${R.raw.user_promo}")
    }
    val defaultChannel = if (isAppUpdate) DEFAULT_UPDATE_CHANNEL_ID else DEFAULT_PROMO_CHANNEL_ID
    val channelId = payload.optString("channelId", "").ifBlank { defaultChannel }
    ensureNotificationChannel(channelId, soundUri, accentColorInt)

    val notificationId = if (isAppUpdate) NOTIFICATION_ID_APP_UPDATE else (System.currentTimeMillis() % 100000).toInt()

    val redirectIntent = Intent(this, AppUpdateRedirectActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra(AppUpdateRedirectActivity.EXTRA_NOTIFICATION_ID, notificationId)
      putExtra(AppUpdateRedirectActivity.EXTRA_PACKAGE_NAME, packageName)
      if (!deepLink.isNullOrBlank()) {
        putExtra(AppUpdateRedirectActivity.EXTRA_DEEP_LINK, deepLink)
      }
      if (!storeUrl.isNullOrBlank()) {
        putExtra(AppUpdateRedirectActivity.EXTRA_STORE_URL, storeUrl)
      }
      if (!webUrl.isNullOrBlank()) {
        putExtra(AppUpdateRedirectActivity.EXTRA_WEB_URL, webUrl)
      }
    }

    val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    val pendingIntent = PendingIntent.getActivity(this, notificationId, redirectIntent, pendingFlags)

    val collapsedViews = RemoteViews(packageName, R.layout.notification_app_update).apply {
      setImageViewResource(R.id.iv_update_logo, R.drawable.ic_update_intri_mark)
      setTextViewText(R.id.tv_app_name, rawAppName)
      setTextViewText(R.id.tv_time_label, timeLabel)
      setTextViewText(R.id.tv_update_title, cleanTitle)
      setTextViewText(R.id.btn_update_now, ctaLabel)
      setOnClickPendingIntent(R.id.btn_update_now, pendingIntent)
      setOnClickPendingIntent(R.id.update_card_root, pendingIntent)
    }

    val expandedViews = RemoteViews(packageName, R.layout.notification_rich_expanded).apply {
      setImageViewResource(R.id.iv_expanded_logo, R.drawable.ic_update_intri_mark)
      setTextViewText(R.id.tv_expanded_app_name, rawAppName)
      setTextViewText(R.id.tv_expanded_time, timeLabel)
      setTextViewText(R.id.tv_expanded_title, cleanTitle)
      setTextViewText(R.id.tv_expanded_body, cleanBody)
      setTextViewText(R.id.btn_expanded_cta, ctaLabel)
      setOnClickPendingIntent(R.id.btn_expanded_cta, pendingIntent)
      setOnClickPendingIntent(R.id.rich_expanded_root, pendingIntent)
    }

    val rawImageUrl = payload.optString("imageUrl", "").ifBlank {
      payload.optString("image", "").ifBlank { remoteMessage.notification?.imageUrl?.toString() ?: "" }
    }
    val bannerBitmap = downloadBitmap(rawImageUrl)
    if (bannerBitmap != null) {
      expandedViews.setImageViewBitmap(R.id.iv_expanded_banner, bannerBitmap)
      expandedViews.setViewVisibility(R.id.iv_expanded_banner, View.VISIBLE)
    }

    val countdownMillis = parseCountdownMillis(payload.optString("countdownEndsAt", ""))
    val hasCountdown = countdownMillis > System.currentTimeMillis()
    if (hasCountdown) {
      val remaining = countdownMillis - System.currentTimeMillis()
      val baseTime = SystemClock.elapsedRealtime() + remaining
      expandedViews.setViewVisibility(R.id.layout_countdown, View.VISIBLE)
      expandedViews.setChronometer(R.id.chronometer_countdown, baseTime, null, true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        expandedViews.setChronometerCountDown(R.id.chronometer_countdown, true)
      }
    }

    val builder = NotificationCompat.Builder(this, channelId)
      .setSmallIcon(R.drawable.notification_icon)
      .setColor(accentColorInt)
      .setContentTitle(cleanTitle)
      .setContentText(cleanBody)
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(collapsedViews)
      .setCustomBigContentView(expandedViews)
      .setCustomHeadsUpContentView(collapsedViews)
      .setLargeIcon(BitmapFactory.decodeResource(resources, R.drawable.ic_update_intri_mark))
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setSound(soundUri)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)

    if (hasCountdown) {
      builder.setUsesChronometer(true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        builder.setChronometerCountDown(true)
      }
      builder.setWhen(countdownMillis)
    }

    if (
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) {
      return
    }

    NotificationManagerCompat.from(this).notify(notificationId, builder.build())
  }

  private fun showStandardNotification(payload: JSONObject, remoteMessage: RemoteMessage) {
    val isBusiness = packageName.contains("business")
    val defaultAppName = if (isBusiness) "IntriHub Business" else "IntriHub"

    val title = (remoteMessage.notification?.title
      ?: remoteMessage.data["title"]
      ?: payload.optString("title", "")).ifBlank { defaultAppName }
      .replace(Regex("""\\s{2,}"""), " ")
      .trim()

    val body = resolveHumanReadableBody(payload, remoteMessage, "You have a new update.")
    val rawChannelId = payload.optString("channelId", remoteMessage.data["channelId"] ?: "").ifBlank { "default_ring_v2" }
    val channelId = when (rawChannelId) {
      "new_order_ring_v1", "new_order_ring_v2", "new_order_ring_v3" -> "new_order_ring_v4"
      "order_reminder_v1" -> "order_reminder_ring_v2"
      "order_warning_v1" -> "order_warning_ring_v2"
      "money_success_v1" -> "money_success_ring_v2"
      "default_chime_v1" -> "default_ring_v2"
      "user_success_v1" -> "user_success_ring_v2"
      "user_alert_v1" -> "user_alert_ring_v2"
      "user_arrival_v1" -> "user_arrival_ring_v2"
      "user_promo_v1" -> "user_promo_ring_v2"
      "default_v1" -> "default_ring_v2"
      else -> rawChannelId
    }
    val rawDeepLink = payload.optString("deepLink", "").ifBlank {
      payload.optString("target", "").ifBlank { payload.optString("ctaUrl", "") }
    }
    val schemeNormalizedDeepLink = if (packageName.endsWith(".qa") && rawDeepLink.startsWith("intrihub://")) {
      "intrihub-qa://" + rawDeepLink.removePrefix("intrihub://")
    } else {
      rawDeepLink
    }
    val logId = payload.optString("logId", "").ifBlank { payload.optString("notificationId", "") }
    val inAppNotificationId = payload.optString("inAppNotificationId", "")

    val finalDeepLink = if (schemeNormalizedDeepLink.isNotBlank()) {
      val builder = Uri.parse(schemeNormalizedDeepLink).buildUpon()
      if (logId.isNotBlank() && !schemeNormalizedDeepLink.contains("notifLogId=")) {
        builder.appendQueryParameter("notifLogId", logId)
      }
      if (inAppNotificationId.isNotBlank() && !schemeNormalizedDeepLink.contains("inAppNotificationId=")) {
        builder.appendQueryParameter("inAppNotificationId", inAppNotificationId)
      }
      builder.build().toString()
    } else ""

    val notificationId = (System.currentTimeMillis() % 100000).toInt()
    val launchIntent = if (finalDeepLink.isNotBlank()) {
      Intent(Intent.ACTION_VIEW, Uri.parse(finalDeepLink)).apply {
        setPackage(packageName)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
    } else {
      packageManager.getLaunchIntentForPackage(packageName)?.apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
    }

    if (launchIntent != null && logId.isNotBlank()) {
      launchIntent.putExtra("logId", logId)
    }
    if (launchIntent != null && inAppNotificationId.isNotBlank()) {
      launchIntent.putExtra("inAppNotificationId", inAppNotificationId)
    }

    val pendingIntent = if (launchIntent != null) {
      val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      } else {
        PendingIntent.FLAG_UPDATE_CURRENT
      }
      PendingIntent.getActivity(this, notificationId, launchIntent, flags)
    } else null

    val notifType = payload.optString("type", "").uppercase(Locale.US)
    val styleMeta = when (notifType) {
      "ORDER_NEW", "PENDING_VENDOR_APPROVAL" -> Triple("#DC2626", "sans-serif-black", "Accept Order")
      "ORDER_AUTO_ACCEPTED", "ORDER_ACCEPTED" -> Triple("#059669", "sans-serif-black", "Accepted")
      "ORDER_ACCEPT_REMINDER" -> Triple("#EA580C", "sans-serif-black", "Review Now")
      "ORDER_SCHEDULED_DUE" -> Triple("#0D9488", "serif", "Dispatch")
      "ORDER_EXPIRED", "ORDER_CANCELLED_BY_CUSTOMER", "ORDER_CANCELLED", "PAYMENT_FAILED" -> Triple("#EF4444", "monospace", "Details")
      "DELIVERY_PARTNER_ASSIGNED" -> Triple("#2563EB", "sans-serif-condensed", "Track Rider")
      "PICKUP_DELAY" -> Triple("#C2410C", "sans-serif-condensed", "Check SLA")
      "RETURN_REQUEST", "RETURN_STATUS" -> Triple("#7C3AED", "serif", "Review Return")
      "SLOT_FULL" -> Triple("#D97706", "sans-serif-black", "Manage Slots")
      "LOW_STOCK" -> Triple("#F97316", "sans-serif-black", "Restock")
      "PAYOUT_SETTLED", "REFUND_COMPLETED" -> Triple("#047857", "sans-serif-black", "View Payout")
      "PAYOUT_FAILED" -> Triple("#DC2626", "sans-serif-black", "Fix Bank")
      "PRODUCT_APPROVED" -> Triple("#10B981", "serif", "View Item")
      "PRODUCT_REJECTED" -> Triple("#B91C1C", "monospace", "Fix Listing")
      "NEW_REVIEW", "REVIEW_REQUEST" -> Triple("#B45309", "serif", "View Review")
      "SUPPORT_MESSAGE", "SUPPORT_REPLY" -> Triple("#0EA5E9", "sans-serif-medium", "Reply")
      "KYC_STATUS" -> Triple("#4F46E5", "serif", "View KYC")
      "ORDER_PLACED" -> Triple("#0284C7", "monospace", "Receipt")
      "ORDER_PACKED" -> Triple("#4F46E5", "serif", "Packed")
      "ORDER_DISPATCHED" -> Triple("#2563EB", "sans-serif-condensed", "Track")
      "ORDER_OUT_FOR_DELIVERY" -> Triple("#EA580C", "sans-serif-black", "Live Map")
      "ORDER_ARRIVING_SOON" -> Triple("#D97706", "sans-serif-black", "5m Away")
      "ORDER_DELIVERED" -> Triple("#10B981", "serif", "Summary")
      "SCHEDULED_CONFIRMED" -> Triple("#0D9488", "serif", "Slot")
      "SCHEDULED_REMINDER" -> Triple("#0284C7", "monospace", "1h Left")
      "ORDER_DELAYED" -> Triple("#C2410C", "sans-serif-condensed", "New ETA")
      "REFUND_INITIATED" -> Triple("#7E22CE", "monospace", "Refund")
      "PROMO_OFFER" -> Triple("#E11D48", "sans-serif-black", "20% Off")
      "CART_ABANDONED" -> Triple("#F97316", "sans-serif-black", "Checkout")
      "WISHLIST_PRICE_DROP" -> Triple("#7C3AED", "sans-serif-black", "Grab")
      "BACK_IN_STOCK" -> Triple("#0F766E", "serif", "Order")
      "COUPON_EXPIRING" -> Triple("#CA8A04", "monospace", "Apply")
      "NEW_ARRIVALS" -> Triple("#1E293B", "serif", "Explore")
      else -> Triple("#003478", "sans-serif-black", "Open")
    }
    val accentColor = try {
      android.graphics.Color.parseColor(styleMeta.first)
    } catch (_: Throwable) {
      ContextCompat.getColor(this, R.color.notification_icon_color)
    }
    ensureNotificationChannel(
      channelId,
      Uri.parse("android.resource://$packageName/raw/ring"),
      accentColor
    )
    val logoBitmap = try {
      BitmapFactory.decodeResource(resources, R.drawable.ic_update_intri_mark)
    } catch (_: Throwable) {
      null
    }

    val styledTitle = android.text.SpannableString(title).apply {
      setSpan(android.text.style.ForegroundColorSpan(accentColor), 0, length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      setSpan(android.text.style.TypefaceSpan(styleMeta.second), 0, length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      setSpan(android.text.style.StyleSpan(android.graphics.Typeface.BOLD), 0, length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
    val styledBody = android.text.SpannableString(body).apply {
      setSpan(android.text.style.TypefaceSpan(styleMeta.second), 0, length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }

    val cardBgRes = when (notifType) {
      "ORDER_ACCEPTED", "ORDER_DELIVERED", "SCHEDULED_CONFIRMED", "REFUND_COMPLETED", "BACK_IN_STOCK" -> R.drawable.bg_card_green
      "PAYMENT_FAILED", "ORDER_CANCELLED", "PROMO_OFFER" -> R.drawable.bg_card_red
      "ORDER_OUT_FOR_DELIVERY", "ORDER_ARRIVING_SOON", "ORDER_DELAYED", "CART_ABANDONED", "COUPON_EXPIRING", "REVIEW_REQUEST" -> R.drawable.bg_card_orange
      "ORDER_PACKED", "REFUND_INITIATED", "WISHLIST_PRICE_DROP" -> R.drawable.bg_card_purple
      "NEW_ARRIVALS" -> R.drawable.bg_card_dark
      else -> R.drawable.bg_card_blue
    }
    val ctaBgRes = when (notifType) {
      "ORDER_ACCEPTED", "ORDER_AUTO_ACCEPTED", "ORDER_DELIVERED", "SCHEDULED_CONFIRMED", "REFUND_COMPLETED", "BACK_IN_STOCK", "PAYOUT_SETTLED", "PRODUCT_APPROVED" -> R.drawable.bg_cta_green
      "ORDER_NEW", "PENDING_VENDOR_APPROVAL", "PAYMENT_FAILED", "ORDER_CANCELLED", "ORDER_CANCELLED_BY_CUSTOMER", "ORDER_EXPIRED", "PAYOUT_FAILED", "PRODUCT_REJECTED", "PROMO_OFFER" -> R.drawable.bg_cta_red
      "ORDER_ACCEPT_REMINDER", "ORDER_OUT_FOR_DELIVERY", "ORDER_DELAYED", "PICKUP_DELAY", "LOW_STOCK", "CART_ABANDONED" -> R.drawable.bg_cta_orange
      "ORDER_PACKED", "REFUND_INITIATED", "RETURN_REQUEST", "WISHLIST_PRICE_DROP", "KYC_STATUS" -> R.drawable.bg_cta_purple
      "ORDER_ARRIVING_SOON", "SLOT_FULL", "COUPON_EXPIRING", "NEW_REVIEW", "REVIEW_REQUEST" -> R.drawable.bg_cta_gold
      else -> R.drawable.bg_cta_blue
    }

    val customCard = RemoteViews(packageName, R.layout.notification_app_update).apply {
      setInt(R.id.update_card_root, "setBackgroundColor", android.graphics.Color.TRANSPARENT)
      setImageViewResource(R.id.iv_update_logo, R.drawable.ic_update_intri_mark)
      setTextViewText(R.id.tv_app_name, "$defaultAppName • \${notifType.ifBlank { "UPDATE" }}")
      setTextColor(R.id.tv_app_name, accentColor)
      setTextViewText(R.id.tv_time_label, "now")
      setTextViewText(R.id.tv_update_title, styledTitle)
      setTextViewText(R.id.btn_update_now, styleMeta.third)
      setInt(R.id.btn_update_now, "setBackgroundResource", ctaBgRes)
    }

    val imageUrl = payload.optString("imageUrl", "")
      .ifBlank { remoteMessage.data["imageUrl"] ?: (remoteMessage.notification?.imageUrl?.toString() ?: "") }
    val itemBitmap = downloadBitmap(imageUrl)

    val expandedCard = RemoteViews(packageName, R.layout.notification_rich_expanded).apply {
      setInt(R.id.rich_expanded_root, "setBackgroundColor", android.graphics.Color.TRANSPARENT)
      setViewPadding(R.id.rich_expanded_root, 12, 8, 12, 8)
      setImageViewResource(R.id.iv_expanded_logo, R.drawable.ic_update_intri_mark)
      setTextViewText(R.id.tv_expanded_app_name, defaultAppName)
      setTextViewText(R.id.tv_expanded_title, styledTitle)
      setTextViewText(R.id.tv_expanded_body, styledBody)
      if (itemBitmap != null) {
        setImageViewBitmap(R.id.iv_expanded_banner, itemBitmap)
        setViewVisibility(R.id.iv_expanded_banner, View.VISIBLE)
      } else {
        setViewVisibility(R.id.iv_expanded_banner, View.GONE)
      }
      setTextViewText(R.id.btn_expanded_cta, styleMeta.third)
      setInt(R.id.btn_expanded_cta, "setBackgroundResource", ctaBgRes)
    }

    val isNewOrderAlert = notifType == "ORDER_NEW" || notifType == "PENDING_VENDOR_APPROVAL"
    val builder = NotificationCompat.Builder(this, channelId)
      .setSmallIcon(R.drawable.notification_icon)
      .setColor(accentColor)
      .setContentTitle(styledTitle)
      .setContentText(styledBody)
      .setCustomContentView(customCard)
      .setCustomBigContentView(expandedCard)
      .setCustomHeadsUpContentView(customCard)
      .setPriority(if (isNewOrderAlert) NotificationCompat.PRIORITY_MAX else NotificationCompat.PRIORITY_HIGH)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)

    if (isNewOrderAlert) {
      builder.setCategory(NotificationCompat.CATEGORY_ALARM)
      builder.setOngoing(true)
      if (pendingIntent != null) {
        builder.setFullScreenIntent(pendingIntent, true)
      }
    }

    if (
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) {
      return
    }

    val builtNotification = builder.build()
    if (isNewOrderAlert) {
      builtNotification.flags = builtNotification.flags or android.app.Notification.FLAG_INSISTENT
    }
    NotificationManagerCompat.from(this).notify(notificationId, builtNotification)
  }

  private fun showFallbackNotification(remoteMessage: RemoteMessage) {
    val title = remoteMessage.notification?.title ?: remoteMessage.data["title"] ?: "IntriHub"
    val body = resolveHumanReadableBody(JSONObject(), remoteMessage, "You have a new update.")
    val channelId = DEFAULT_PROMO_CHANNEL_ID

    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val pendingIntent = if (launchIntent != null) {
      val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      } else {
        PendingIntent.FLAG_UPDATE_CURRENT
      }
      PendingIntent.getActivity(this, 9999, launchIntent, flags)
    } else null

    val notification = NotificationCompat.Builder(this, channelId)
      .setSmallIcon(R.drawable.notification_icon)
      .setColor(ContextCompat.getColor(this, R.color.notification_icon_color))
      .setContentTitle(title)
      .setContentText(body)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)
      .build()

    NotificationManagerCompat.from(this).notify(9999, notification)
  }

  private fun downloadBitmap(urlString: String?): Bitmap? {
    if (urlString.isNullOrBlank()) return null
    return try {
      val url = URL(urlString)
      val conn = url.openConnection() as HttpURLConnection
      conn.doInput = true
      conn.connectTimeout = 3500
      conn.readTimeout = 3500
      conn.connect()
      val input: InputStream = conn.inputStream
      BitmapFactory.decodeStream(input)
    } catch (_: Throwable) {
      null
    }
  }

  private fun parseCountdownMillis(raw: String?): Long {
    if (raw.isNullOrBlank()) return 0L
    return try {
      raw.toLong()
    } catch (_: Exception) {
      try {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        sdf.parse(raw)?.time ?: 0L
      } catch (_: Exception) {
        0L
      }
    }
  }

  private fun ensureNotificationChannel(channelId: String, soundUri: Uri, lightColorInt: Int) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = ContextCompat.getSystemService(this, NotificationManager::class.java) ?: return

    val existing = manager.getNotificationChannel(channelId)
    if (existing != null) return

    val audioAttributes = AudioAttributes.Builder()
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .setUsage(if (channelId.startsWith("new_order")) AudioAttributes.USAGE_ALARM else AudioAttributes.USAGE_NOTIFICATION)
      .build()

    val name = when {
      channelId == DEFAULT_UPDATE_CHANNEL_ID -> "App Updates & Important Alerts"
      channelId.startsWith("new_order") -> "New Vendor Orders"
      channelId.startsWith("order_reminder") -> "Order Action Reminders"
      channelId.startsWith("order_warning") -> "Order Warnings & Cancellations"
      channelId.startsWith("money_success") -> "Payouts & Settlements"
      channelId.startsWith("user_success") -> "Order Confirmations & Deliveries"
      channelId.startsWith("user_alert") -> "Order & Payment Alerts"
      channelId.startsWith("user_arrival") -> "Delivery Partner Arriving"
      channelId.startsWith("user_promo") -> "Discounts & Exclusive Offers"
      else -> "IntriHub Business Updates"
    }
    val desc = "IntriHub notifications with official ringtone"

    val channel = NotificationChannel(channelId, name, NotificationManager.IMPORTANCE_HIGH).apply {
      description = desc
      enableLights(true)
      lightColor = lightColorInt
      enableVibration(true)
      vibrationPattern = longArrayOf(0L, 300L, 200L, 300L)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      setSound(soundUri, audioAttributes)
    }

    manager.createNotificationChannel(channel)
  }

  companion object {
    const val DEFAULT_UPDATE_CHANNEL_ID = "app_update_ring_v1"
    const val DEFAULT_PROMO_CHANNEL_ID = "promo_alerts_v1"
    const val NOTIFICATION_ID_APP_UPDATE = 9401
  }
}
`;
}

function writeFileIfChanged(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

function syncKeepNotificationSounds(rawDir) {
  const keepPath = path.join(rawDir, "keep_notification_sounds.xml");
  const requiredTokens = [
    "@raw/ring",
    "@raw/user_promo",
    "@drawable/ic_update_intri_mark",
    "@drawable/bg_update_card",
    "@drawable/bg_update_badge",
    "@drawable/bg_update_cta",
    "@layout/notification_app_update",
    "@layout/notification_rich_expanded",
    "@drawable/bg_card_blue",
    "@drawable/bg_card_green",
    "@drawable/bg_card_red",
    "@drawable/bg_card_orange",
    "@drawable/bg_card_purple",
    "@drawable/bg_card_dark",
    "@drawable/bg_cta_blue",
    "@drawable/bg_cta_green",
    "@drawable/bg_cta_red",
    "@drawable/bg_cta_orange",
    "@drawable/bg_cta_purple",
    "@drawable/bg_cta_gold",
  ];
  let existingTokens = [];
  if (fs.existsSync(keepPath)) {
    const xml = fs.readFileSync(keepPath, "utf8");
    const match = xml.match(/tools:keep="([^"]*)"/);
    if (match && match[1]) {
      existingTokens = match[1].split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  const merged = Array.from(new Set([...existingTokens, ...requiredTokens]));
  const nextXml = `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools"
    tools:keep="${merged.join(",")}" />
`;
  writeFileIfChanged(keepPath, nextXml);
}

function applyNativeFiles({ projectRoot, androidRoot, packageName }) {
  const resRoot = path.join(androidRoot, "app", "src", "main", "res");
  const pkgPath = packageName.replace(/\./g, path.sep);
  const javaNotifRoot = path.join(androidRoot, "app", "src", "main", "java", pkgPath, "notifications");

  writeFileIfChanged(path.join(resRoot, "values", "update_notification_colors.xml"), DAY_COLORS_XML);
  writeFileIfChanged(path.join(resRoot, "values-night", "update_notification_colors.xml"), NIGHT_COLORS_XML);
  writeFileIfChanged(path.join(resRoot, "drawable", "bg_update_card.xml"), BG_CARD_XML);
  writeFileIfChanged(path.join(resRoot, "drawable", "bg_update_badge.xml"), BG_BADGE_XML);
  writeFileIfChanged(path.join(resRoot, "drawable", "bg_update_cta.xml"), BG_CTA_XML);
  const cardThemes = [
    ["bg_card_blue", "#EFF6FF", "#93C5FD"],
    ["bg_card_green", "#ECFDF5", "#6EE7B7"],
    ["bg_card_red", "#FEF2F2", "#FCA5A5"],
    ["bg_card_orange", "#FFF7ED", "#FDBA74"],
    ["bg_card_purple", "#FAF5FF", "#D8B4FE"],
    ["bg_card_dark", "#0F172A", "#334155"],
  ];
  for (const [name, fill, stroke] of cardThemes) {
    writeFileIfChanged(
      path.join(resRoot, "drawable", `${name}.xml`),
      `<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n  <solid android:color="${fill}" />\n  <stroke android:width="1dp" android:color="${stroke}" />\n  <corners android:radius="20dp" />\n</shape>\n`
    );
  }
  const ctaThemes = [
    ["bg_cta_blue", "#0284C7"],
    ["bg_cta_green", "#059669"],
    ["bg_cta_red", "#DC2626"],
    ["bg_cta_orange", "#EA580C"],
    ["bg_cta_purple", "#7C3AED"],
    ["bg_cta_gold", "#D97706"],
  ];
  for (const [name, fill] of ctaThemes) {
    writeFileIfChanged(
      path.join(resRoot, "drawable", `${name}.xml`),
      `<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n  <solid android:color="${fill}" />\n  <corners android:radius="999dp" />\n</shape>\n`
    );
  }
  writeFileIfChanged(path.join(resRoot, "layout", "notification_app_update.xml"), NOTIFICATION_LAYOUT_XML);
  writeFileIfChanged(path.join(resRoot, "layout", "notification_rich_expanded.xml"), NOTIFICATION_RICH_EXPANDED_XML);

  const logoSrc = fs.existsSync(path.join(projectRoot, "assets", "notification-update-mark.png"))
    ? path.join(projectRoot, "assets", "notification-update-mark.png")
    : path.join(projectRoot, "assets", "icon.png");
  if (fs.existsSync(logoSrc)) {
    const logoDest = path.join(resRoot, "drawable-xxhdpi", "ic_update_intri_mark.png");
    fs.mkdirSync(path.dirname(logoDest), { recursive: true });
    fs.copyFileSync(logoSrc, logoDest);
  }

  const rawDir = path.join(resRoot, "raw");
  fs.mkdirSync(rawDir, { recursive: true });

  const ringSrc = path.join(projectRoot, "assets", "sounds", "ring.mp3");
  if (fs.existsSync(ringSrc)) {
    fs.copyFileSync(ringSrc, path.join(rawDir, "ring.mp3"));
  }

  const promoSrc = path.join(projectRoot, "assets", "sounds", "user_promo.wav");
  if (fs.existsSync(promoSrc)) {
    fs.copyFileSync(promoSrc, path.join(rawDir, "user_promo.wav"));
  }

  syncKeepNotificationSounds(rawDir);

  writeFileIfChanged(path.join(javaNotifRoot, "AppUpdateRedirectActivity.kt"), renderRedirectActivityKt(packageName));
  writeFileIfChanged(path.join(javaNotifRoot, "IntriHubFirebaseMessagingService.kt"), renderMessagingServiceKt(packageName));
}

const withCustomUpdateNotification = (config) => {
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;

    // Ensure tools namespace exists
    if (!manifest.$) {
      manifest.$ = {};
    }
    manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";

    // 1. Add market:// query for Android 11+ package visibility
    if (!Array.isArray(manifest.queries)) {
      manifest.queries = [{}];
    }
    const queryBlock = manifest.queries[0] || {};
    if (!Array.isArray(queryBlock.intent)) {
      queryBlock.intent = [];
    }
    const hasMarketQuery = queryBlock.intent.some((i) =>
      Array.isArray(i.data) && i.data.some((d) => d.$?.["android:scheme"] === "market")
    );
    if (!hasMarketQuery) {
      queryBlock.intent.push({
        action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
        category: [{ $: { "android:name": "android.intent.category.BROWSABLE" } }],
        data: [{ $: { "android:scheme": "market" } }],
      });
    }
    manifest.queries[0] = queryBlock;

    // 2. Remove default Expo service & register IntriHubFirebaseMessagingService + redirect Activity
    const app = manifest.application?.[0];
    if (app) {
      if (!Array.isArray(app.service)) {
        app.service = [];
      }

      // Explicitly remove default ExpoFirebaseMessagingService using tools:node="remove"
      const hasExpoRemove = app.service.some((s) => s.$?.["android:name"] === "expo.modules.notifications.service.ExpoFirebaseMessagingService");
      if (!hasExpoRemove) {
        app.service.push({
          $: {
            "android:name": "expo.modules.notifications.service.ExpoFirebaseMessagingService",
            "tools:node": "remove",
          },
        });
      }

      const hasService = app.service.some((s) => s.$?.["android:name"] === SERVICE_CLASS_SUFFIX);
      if (!hasService) {
        app.service.push({
          $: {
            "android:name": SERVICE_CLASS_SUFFIX,
            "android:exported": "false",
          },
          "intent-filter": [
            {
              $: { "android:priority": "999" },
              action: [{ $: { "android:name": "com.google.firebase.MESSAGING_EVENT" } }],
            },
          ],
        });
      }

      if (!Array.isArray(app.activity)) {
        app.activity = [];
      }
      const hasRedirect = app.activity.some((a) => a.$?.["android:name"] === REDIRECT_ACTIVITY_SUFFIX);
      if (!hasRedirect) {
        app.activity.push({
          $: {
            "android:name": REDIRECT_ACTIVITY_SUFFIX,
            "android:exported": "false",
            "android:theme": "@android:style/Theme.Translucent.NoTitleBar",
            "android:excludeFromRecents": "true",
            "android:noHistory": "true",
          },
        });
      }
    }

    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes("com.google.firebase:firebase-messaging")) {
      cfg.modResults.contents += `
dependencies {
    implementation platform('com.google.firebase:firebase-bom:33.10.0')
    implementation 'com.google.firebase:firebase-analytics'
    implementation 'com.google.firebase:firebase-messaging'
}
`;
    }
    return cfg;
  });

  config = withDangerousMod(config, [
    "android",
    async (cfg) => {
      const packageName = cfg.android?.package || "com.intrihub.app";
      applyNativeFiles({
        projectRoot: cfg.modRequest.projectRoot,
        androidRoot: cfg.modRequest.platformProjectRoot,
        packageName,
      });
      return cfg;
    },
  ]);

  return config;
};

withCustomUpdateNotification.applyNativeFiles = applyNativeFiles;
module.exports = withCustomUpdateNotification;
