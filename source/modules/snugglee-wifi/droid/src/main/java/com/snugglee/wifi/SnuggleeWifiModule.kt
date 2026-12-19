package com.snugglee.wifi

import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SnuggleeWifiModule : Module() {
  private val manager: ConnectivityManager?
    get() = appContext.reactContext?.getSystemService(ConnectivityManager::class.java)

  @Volatile private var callback: ConnectivityManager.NetworkCallback? = null
  @Volatile private var watchFailed = false
  private var registeredWith: ConnectivityManager? = null

  override fun definition() = ModuleDefinition {
    Name("SnuggleeWifi")
    Events("onWifiLost")
    AsyncFunction<Boolean>("isWifi") {
      runCatching {
        val service = manager ?: return@runCatching false
        val network = service.activeNetwork ?: return@runCatching false
        !watchFailed && usable(service.getNetworkCapabilities(network))
      }.getOrDefault(false)
    }
    OnStartObserving { start() }
    OnStopObserving { stop() }
    OnDestroy { stop() }
  }

  private fun usable(caps: NetworkCapabilities?): Boolean =
    caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) &&
      !caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) &&
      caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
      caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)

  // Follow the app's default route. A visible but unused Wi-Fi interface does not count.
  @Synchronized private fun start() {
    if (callback != null) return
    val listener = object : ConnectivityManager.NetworkCallback() {
      override fun onLost(network: Network) {
        if (callback === this) sendEvent("onWifiLost")
      }

      override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
        if (callback === this && !usable(caps)) sendEvent("onWifiLost")
      }
    }
    try {
      val service = checkNotNull(manager)
      callback = listener
      service.registerDefaultNetworkCallback(listener)
      registeredWith = service
      watchFailed = false
    } catch (_: RuntimeException) {
      callback = null
      watchFailed = true
      sendEvent("onWifiLost")
    }
  }

  @Synchronized private fun stop() {
    val old = callback
    callback = null
    watchFailed = false
    if (old != null) runCatching { registeredWith?.unregisterNetworkCallback(old) }
    registeredWith = null
  }
}
