package expo.modules.privatefriend

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import androidx.core.content.ContextCompat
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull

internal fun languageTag(value: String): String {
  val locale = Locale.Builder().setLanguageTag(value.replace('_', '-')).build()
  require(locale.language.isNotBlank())
  return locale.toLanguageTag()
}

// One instance per turn. Android delivers recognition callbacks on the main
// thread. There is deliberately no general-purpose recognizer fallback.
internal class DeviceListener(private val context: Context) : RecognitionListener {
  private var recorder: SpeechRecognizer? = null
  private var pending: CompletableDeferred<String?>? = null

  suspend fun listen(locale: String): String {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) error("On-device recognition unavailable")
    check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
    check(SpeechRecognizer.isOnDeviceRecognitionAvailable(context))
    val recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
    recorder = recognizer
    recognizer.setRecognitionListener(this)
    val request = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
      putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
      putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
      putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val installed = CompletableDeferred<Boolean>()
      recognizer.checkRecognitionSupport(request, context.mainExecutor, object : RecognitionSupportCallback {
        override fun onSupportResult(support: RecognitionSupport) {
          installed.complete(support.installedOnDeviceLanguages.any {
            Locale.forLanguageTag(it.replace('_', '-')).toLanguageTag() == locale
          })
        }
        override fun onError(error: Int) { installed.complete(false) }
      })
      check(installed.await())
    }
    val result = CompletableDeferred<String?>()
    pending = result
    recognizer.startListening(request)
    val transcript = result.await()
    check(!transcript.isNullOrBlank())
    return transcript
  }

  override fun onResults(results: Bundle?) {
    pending?.complete(results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim())
  }

  override fun onError(error: Int) { pending?.complete(null) }
  override fun onReadyForSpeech(params: Bundle?) = Unit
  override fun onBeginningOfSpeech() = Unit
  override fun onRmsChanged(rmsdB: Float) = Unit
  override fun onBufferReceived(buffer: ByteArray?) = Unit
  override fun onEndOfSpeech() = Unit
  override fun onPartialResults(partialResults: Bundle?) = Unit
  override fun onEvent(eventType: Int, params: Bundle?) = Unit

  fun close() {
    val recognizer = recorder ?: return
    recorder = null
    pending?.cancel()
    pending = null
    runCatching { recognizer.cancel() }
    recognizer.destroy()
  }
}

internal class DeviceSpeaker(private val context: Context) {
  private var engine: TextToSpeech? = null
  private var opening: CompletableDeferred<Boolean>? = null
  private val spoken = CompletableDeferred<Boolean>()
  private var focus: AudioFocusRequest? = null
  private var watchingRoute = false
  private val routeChanged = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      if (intent.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {
        opening?.complete(false)
        spoken.complete(false)
      }
    }
  }

  // Android may silently fall back to another engine during initialization.
  // Decline playback if any possible engine is an installed third-party app.
  @Suppress("DEPRECATION")
  private fun systemEnginesOnly(): List<String> {
    val services = context.packageManager.queryIntentServices(
      Intent(TextToSpeech.Engine.INTENT_ACTION_TTS_SERVICE), 0
    )
    val allSystem = services.all {
      val flags = it.serviceInfo.applicationInfo.flags
      flags and (ApplicationInfo.FLAG_SYSTEM or ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0
    }
    if (!allSystem) return emptyList()
    return services.map { it.serviceInfo.packageName }.distinct().sorted()
  }

  private suspend fun initialize(packageName: String): TextToSpeech {
    check(packageName in systemEnginesOnly())
    val ready = CompletableDeferred<Boolean>()
    opening = ready
    val main = Handler(Looper.getMainLooper())
    lateinit var tts: TextToSpeech
    tts = TextToSpeech(context, { status ->
      // Initialization can return before the constructor or after stop().
      main.post {
        if (engine !== tts) runCatching { tts.shutdown() }
        else ready.complete(status == TextToSpeech.SUCCESS)
      }
    }, packageName)
    engine = tts
    check(ready.await())
    opening = null
    return tts
  }

  private fun offline(it: Voice): Boolean =
    !it.isNetworkConnectionRequired &&
      it.features?.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) == false &&
      it.locale.language.isNotBlank() && it.name.isNotBlank()

  private fun closeEngine() {
    val tts = engine
    engine = null
    opening?.cancel()
    opening = null
    runCatching { tts?.stop() }
    runCatching { tts?.shutdown() }
  }

  suspend fun voices(): List<Map<String, String>> {
    // Galaxy devices can have separate Samsung and Google system voice packs.
    // Give each engine a bounded chance, even when the default cannot start.
    val packages = systemEnginesOnly()
    val installed = mutableListOf<Pair<String, Voice>>()
    for (packageName in packages) {
      try {
        withTimeoutOrNull(9_000L / packages.size) {
          val tts = initialize(packageName)
          val voices = tts.voices.orEmpty().filter(::offline).sortedBy { it.name }
          installed.addAll(voices.map { packageName to it })
        }
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (_: Exception) {
        // A broken system engine should not hide another engine's voices.
      } finally {
        closeEngine()
      }
    }
    return installed.groupBy { it.second.locale.toLanguageTag() }.flatMap { (locale, voices) ->
      voices.mapIndexed { index, (packageName, voice) ->
        // Android Voice has no standard gender property. Let users audition.
        mapOf(
          "id" to "$packageName|${voice.name}",
          "locale" to locale,
          "name" to "${voice.locale.displayName} · ${index + 1}",
          "gender" to "unknown"
        )
      }
    }
  }

  suspend fun speak(text: String, voiceId: String, locale: String) {
    require(text.isNotBlank() && text.length <= TextToSpeech.getMaxSpeechInputLength())
    val packageName = voiceId.substringBefore('|')
    val voiceName = voiceId.substringAfter('|', "")
    require(voiceName.isNotBlank())
    // Include the initialization window so headphone removal cannot start a
    // pending utterance on the loudspeaker when Android signals the change.
    ContextCompat.registerReceiver(
      context, routeChanged, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
      ContextCompat.RECEIVER_NOT_EXPORTED
    )
    watchingRoute = true
    val tts = initialize(packageName)
    val voice = tts.voices.orEmpty().single {
      it.name == voiceName && it.locale.toLanguageTag() == locale && offline(it)
    }
    check(tts.setVoice(voice) == TextToSpeech.SUCCESS)
    val selected = checkNotNull(tts.voice)
    check(selected.name == voiceName && selected.locale.toLanguageTag() == locale && offline(selected))
    check(packageName in systemEnginesOnly())
    val attributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_MEDIA)
      .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
      .apply {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          setAllowedCapturePolicy(AudioAttributes.ALLOW_CAPTURE_BY_NONE)
        }
      }.build()
    check(tts.setAudioAttributes(attributes) == TextToSpeech.SUCCESS)
    val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      .setAudioAttributes(attributes)
      .setWillPauseWhenDucked(true)
      .setOnAudioFocusChangeListener { change -> if (change < 0) spoken.complete(false) }
      .build()
    val audio = checkNotNull(context.getSystemService(AudioManager::class.java))
    check(audio.mode == AudioManager.MODE_NORMAL)
    check(audio.requestAudioFocus(request) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED)
    focus = request
    val callback = object : UtteranceProgressListener() {
      override fun onStart(id: String?) = Unit
      override fun onDone(id: String?) { spoken.complete(true) }
      @Deprecated("Required by UtteranceProgressListener")
      override fun onError(id: String?) { spoken.complete(false) }
      override fun onError(id: String?, error: Int) { spoken.complete(false) }
      override fun onStop(id: String?, interrupted: Boolean) { spoken.complete(false) }
    }
    check(tts.setOnUtteranceProgressListener(callback) == TextToSpeech.SUCCESS)
    check(!spoken.isCompleted)
    check(tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "reply") == TextToSpeech.SUCCESS)
    check(spoken.await())
  }

  fun close() {
    closeEngine()
    spoken.cancel()
    focus?.let { request ->
      runCatching { context.getSystemService(AudioManager::class.java)?.abandonAudioFocusRequest(request) }
    }
    focus = null
    if (watchingRoute) runCatching { context.unregisterReceiver(routeChanged) }
    watchingRoute = false
  }
}
