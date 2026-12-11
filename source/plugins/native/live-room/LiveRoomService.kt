package com.snugglee.app.live

import android.app.*
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.*
import androidx.core.app.NotificationCompat
import com.facebook.react.modules.core.DeviceEventManagerModule

class LiveRoomService : Service() {
  companion object {
    @Volatile var running = false
    @Volatile var intentionalStop = false
    @Volatile var microphoneEnabled = false
    @Volatile var lastConfirmed = 0L
    private const val CHANNEL = "snugglee_live_audio"
    private const val NOTIFICATION = 49327
  }
  private val handler = Handler(Looper.getMainLooper())
  private var wakeLock: PowerManager.WakeLock? = null
  private val tick = object : Runnable {
    override fun run() {
      if (SystemClock.elapsedRealtime() - lastConfirmed > 90000) { stopSelf(); return }
      try { LiveRoomBackground.react.get()?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)?.emit("LiveRoomTick", null) } catch (_: Exception) {}
      handler.postDelayed(this, 15000)
    }
  }
  override fun onCreate() {
    super.onCreate()
    if (Build.VERSION.SDK_INT >= 26) (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(NotificationChannel(CHANNEL, "Live room audio", NotificationManager.IMPORTANCE_LOW))
    intentionalStop = false
    lastConfirmed = SystemClock.elapsedRealtime()
    wakeLock = (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Snugglee:LiveAudio").apply { setReferenceCounted(false); acquire(90 * 60 * 1000L) }
    handler.postDelayed(tick, 15000)
  }
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent == null) { stopSelf(); return START_NOT_STICKY }
    val publicId = intent.getStringExtra("publicId") ?: ""
    val launch = packageManager.getLaunchIntentForPackage(packageName)?.apply { action = Intent.ACTION_VIEW; data = Uri.parse("snugglee://room/$publicId"); addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP) }
    val pending = launch?.let { PendingIntent.getActivity(this, 49327, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
    val microphone = intent.getBooleanExtra("microphone", false)
    val notification = NotificationCompat.Builder(this, CHANNEL).setSmallIcon(android.R.drawable.ic_btn_speak_now)
      .setContentTitle(intent.getStringExtra("title") ?: "Snugglee live room").setContentText(if (microphone) "Microphone on · Tap to return" else "Listening · Tap to return")
      .setOngoing(true).setOnlyAlertOnce(true).setContentIntent(pending).setCategory(NotificationCompat.CATEGORY_SERVICE).build()
    try {
      if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIFICATION, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK or (if (microphone) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0)) else startForeground(NOTIFICATION, notification)
      running = true; microphoneEnabled = microphone
    } catch (_: Exception) { stopSelf() }
    return START_NOT_STICKY
  }
  override fun onBind(intent: Intent?) = null
  override fun onDestroy() { if (!intentionalStop) { try { LiveRoomBackground.react.get()?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)?.emit("LiveRoomStopped", null) } catch (_: Exception) {} }; running = false; microphoneEnabled = false; handler.removeCallbacks(tick); if (wakeLock?.isHeld == true) wakeLock?.release(); stopForeground(STOP_FOREGROUND_REMOVE); super.onDestroy() }
}
