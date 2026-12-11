package com.snugglee.app.live

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.common.LifecycleState
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.lang.ref.WeakReference

class LiveRoomPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(LiveRoomBackground(context))
  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
class LiveRoomBackground(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  companion object { var react = WeakReference<ReactApplicationContext>(null) }
  override fun getName() = "LiveRoomBackground"
  @ReactMethod fun addListener(name: String) {}
  @ReactMethod fun removeListeners(count: Int) {}
  @ReactMethod fun start(title: String, publicId: String, microphone: Boolean, promise: Promise) {
    if (context.lifecycleState != LifecycleState.RESUMED && !LiveRoomService.running) { promise.reject("BACKGROUND_START", "Return to Snugglee to connect background audio."); return }
    val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    if (microphone && !hasMic) { promise.reject("MIC_PERMISSION", "Allow microphone access before speaking."); return }
    if (microphone && !LiveRoomService.microphoneEnabled && context.lifecycleState != LifecycleState.RESUMED) { promise.reject("MIC_FOREGROUND", "Return to Snugglee before activating your microphone."); return }
    try {
      react = WeakReference(context)
      val intent = Intent(context, LiveRoomService::class.java).putExtra("title", title.take(60)).putExtra("publicId", publicId).putExtra("microphone", microphone)
      if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
      promise.resolve(true)
    } catch (e: Exception) { promise.reject("BACKGROUND_AUDIO", "Background room audio could not start.", e) }
  }
  @ReactMethod fun confirmAlive() { LiveRoomService.lastConfirmed = android.os.SystemClock.elapsedRealtime() }
  @ReactMethod fun stop() { LiveRoomService.intentionalStop = true; context.stopService(Intent(context, LiveRoomService::class.java)) }
}
