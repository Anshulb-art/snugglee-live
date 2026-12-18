package expo.modules.privatefriend

import android.content.Context
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.prompt.Feature
import com.google.mlkit.genai.prompt.GenerateContentRequest
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.GenerativeModel
import com.google.mlkit.genai.prompt.SystemInstruction
import com.google.mlkit.genai.prompt.TextPart
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout

class PrivateFriendModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

  // Discovery of voices and model status can run together. Two mic/speaker
  // operations must never coexist. The same applies to model clients.
  private enum class Channel { AUDIO, MODEL }
  private val active = mutableMapOf<Channel, Call>()

  override fun definition() = ModuleDefinition {
    Name("PrivateFriend")

    AsyncFunction("status") { promise: Promise ->
      start(Channel.MODEL, promise, 12_000, "unavailable") {
        when (client().checkStatus()) {
          FeatureStatus.AVAILABLE -> "ready"
          FeatureStatus.DOWNLOADABLE -> "downloadable"
          FeatureStatus.DOWNLOADING -> "downloading"
          else -> "unavailable"
        }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("prepare") { promise: Promise ->
      start(Channel.MODEL, promise, 900_000) {
        val model = client()
        if (model.checkStatus() == FeatureStatus.DOWNLOADABLE) {
          model.download().collect { check(it !is DownloadStatus.DownloadFailed) }
        }
        check(model.checkStatus() == FeatureStatus.AVAILABLE)
        null
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("generate") { instructions: String, prompt: String, locale: String, promise: Promise ->
      start(Channel.MODEL, promise, 90_000) {
        val model = client()
        check(model.checkStatus() == FeatureStatus.AVAILABLE)
        val rules = "$instructions\nReply in ${languageTag(locale)}."
        // Older Nano models support text prompts only. Never set sessionId,
        // a cache name or an implicit cache prefix for a private conversation.
        val builder = if (Feature.SYSTEM_PROMPT in model.getAvailableFeatures()) {
          GenerateContentRequest.Builder(SystemInstruction(rules), TextPart(prompt))
        } else {
          GenerateContentRequest.Builder(TextPart("$rules\n\n$prompt"))
        }
        builder.maxOutputTokens = 240
        val reply = model.generateContent(builder.build()).candidates.firstOrNull()?.text?.trim()
        check(!reply.isNullOrEmpty())
        reply
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("voices") { promise: Promise ->
      start(Channel.AUDIO, promise, 12_000, emptyList<String>()) {
        val speaker = DeviceSpeaker(context)
        release = speaker::close
        speaker.voices()
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("speak") { text: String, voiceId: String, locale: String, promise: Promise ->
      start(Channel.AUDIO, promise, 90_000) {
        guardAudioMode()
        val speaker = DeviceSpeaker(context)
        release = speaker::close
        speaker.speak(text, voiceId, languageTag(locale))
        null
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("listen") { locale: String, promise: Promise ->
      start(Channel.AUDIO, promise, 40_000) {
        guardAudioMode()
        val listener = DeviceListener(context)
        release = listener::close
        listener.listen(languageTag(locale))
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction<Unit>("stop") { stopAll() }.runOnQueue(Queues.MAIN)
    OnActivityEntersBackground { onMain { stopAll() } }
    OnDestroy {
      onMain {
        stopAll()
        scope.cancel()
      }
    }
  }

  private fun onMain(block: () -> Unit) {
    if (Looper.myLooper() == Looper.getMainLooper()) block() else main.post { block() }
  }

  private fun stopAll() {
    active.values.toList().forEach { it.cancel() }
  }

  private fun start(
    channel: Channel,
    promise: Promise,
    timeout: Long,
    fallback: Any? = null,
    block: suspend Call.() -> Any?
  ) {
    val activity = appContext.currentActivity
    if (!scope.isActive || activity == null || activity.isFinishing || activity.isDestroyed ||
      (activity is LifecycleOwner && !activity.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED))
    ) {
      fail(promise, fallback)
      return
    }

    active[channel]?.cancel()
    val call = Call(channel, activity.applicationContext, promise, fallback)
    active[channel] = call
    call.job = scope.launch {
      try {
        val result = withTimeout(timeout) { call.block() }
        ensureActive()
        if (call.finish()) promise.resolve(result)
      } catch (_: Exception) {
        // Never bridge an SDK exception, its cause or request text into JS.
        if (call.finish()) fail(promise, fallback)
      }
    }
  }

  private fun fail(promise: Promise, fallback: Any?) {
    if (fallback != null) promise.resolve(fallback)
    else promise.reject("E_PRIVATE_FRIEND", "The on-device operation did not complete.", null)
  }

  // Own resources from the moment creation starts, including pending TTS
  // initialization. Close synchronously on stop even if an SDK callback is late.
  private inner class Call(
    private val channel: Channel,
    val context: Context,
    private val promise: Promise,
    private val fallback: Any?
  ) {
    var job: Job? = null
    var release: (() -> Unit)? = null
    private var unwatchMode: (() -> Unit)? = null

    // JS excludes rooms and game audio. Also stop if a phone call or another
    // communication session starts during recognition or private playback.
    fun guardAudioMode() {
      val audio = checkNotNull(context.getSystemService(AudioManager::class.java))
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val listener = AudioManager.OnModeChangedListener { mode ->
          if (mode != AudioManager.MODE_NORMAL) cancel()
        }
        audio.addOnModeChangedListener(context.mainExecutor, listener)
        unwatchMode = { audio.removeOnModeChangedListener(listener) }
      }
      check(audio.mode == AudioManager.MODE_NORMAL)
    }

    fun client(): GenerativeModel = Generation.getClient().also { release = it::close }

    fun finish(): Boolean {
      if (active[channel] !== this) return false
      active.remove(channel)
      runCatching { release?.invoke() }
      runCatching { unwatchMode?.invoke() }
      release = null
      unwatchMode = null
      return true
    }

    fun cancel() {
      if (!finish()) return
      job?.cancel()
      fail(promise, fallback)
    }
  }
}
