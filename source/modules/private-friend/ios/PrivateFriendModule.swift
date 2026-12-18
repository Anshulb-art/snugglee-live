import AVFoundation
import ExpoModulesCore
import Speech
import UIKit
#if compiler(>=6.2) && canImport(FoundationModels)
import FoundationModels
#endif

public final class PrivateFriendModule: Module {
  private let controller = FriendController()

  public func definition() -> ModuleDefinition {
    Name("PrivateFriend")

    AsyncFunction("status") { () -> String in
      FriendController.isReady ? "ready" : "unavailable"
    }

    AsyncFunction("prepare") { (promise: Promise) in
      // iOS installs and manages the model. Never redirect a request to a server.
      guard FriendController.isReady else {
        return promise.reject("UNAVAILABLE", "Apple Intelligence is unavailable.")
      }
      promise.resolve()
    }

    AsyncFunction("supportsLanguage") { (locale: String) -> Bool in
      FriendController.canAnswer(in: Locale(identifier: locale))
    }

    AsyncFunction("voices") { () -> [[String: String]] in
      FriendController.installedVoices().map { voice in
        let gender: String
        switch voice.gender {
        case .male: gender = "male"
        case .female: gender = "female"
        default: gender = "unknown"
        }
        return [
          "id": voice.identifier, "locale": voice.language,
          "name": voice.name, "gender": gender
        ]
      }
    }.runOnQueue(.main)

    AsyncFunction("listen") { (locale: String, promise: Promise) in
      self.controller.listen(locale: locale, promise: promise)
    }.runOnQueue(.main)

    AsyncFunction("speak") { (text: String, voiceId: String, locale: String, promise: Promise) in
      self.controller.speak(text: text, voiceId: voiceId, locale: locale, promise: promise)
    }.runOnQueue(.main)

    AsyncFunction("generate") { (instructions: String, prompt: String, locale: String, promise: Promise) in
      self.controller.generate(instructions: instructions, prompt: prompt, locale: locale, promise: promise)
    }.runOnQueue(.main)

    AsyncFunction("stop") {
      self.controller.stop()
    }.runOnQueue(.main)

    OnAppEntersBackground { self.controller.tearDown() }
    OnAppContextDestroys { self.controller.tearDown() }
    OnDestroy { self.controller.tearDown() }
  }
}

// All state transitions run on the main queue. A token fences callbacks from
// previous turns, including permission results delivered after the user left.
private final class FriendController: NSObject, AVSpeechSynthesizerDelegate {
  private var pending: (id: UUID, promise: Promise)?
  private var generation: Task<Void, Never>?
  private var speaker: AVSpeechSynthesizer?
  private var engine: AVAudioEngine?
  private var recognizer: SFSpeechRecognizer?
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var recognition: SFSpeechRecognitionTask?
  private var previousAudio: (AVAudioSession.Category, AVAudioSession.Mode, AVAudioSession.CategoryOptions)?
  private var resumePermissionFlow: ((FriendController) -> Void)?
  private var observers: [NSObjectProtocol] = []
  private var timeout: DispatchWorkItem?
  private var silence: DispatchWorkItem?
  private var partial = ""

  static var isReady: Bool {
    #if compiler(>=6.2) && canImport(FoundationModels)
    if #available(iOS 26.0, *) {
      return SystemLanguageModel.default.isAvailable
    }
    #endif
    return false
  }

  static func canAnswer(in locale: Locale) -> Bool {
    #if compiler(>=6.2) && canImport(FoundationModels)
    if #available(iOS 26.0, *), isReady {
      return SystemLanguageModel.default.supportsLocale(locale)
    }
    #endif
    return false
  }

  static func installedVoices(matching id: String? = nil) -> [AVSpeechSynthesisVoice] {
    // Each locale may have many installed voices. Ask the OS once per locale
    // for this enumeration only, so an OS language change isn't cached.
    var supported: [String: Bool] = [:]
    return AVSpeechSynthesisVoice.speechVoices().filter { voice in
      if let id, voice.identifier != id { return false }
      // Exclude third-party synthesizer extensions and user-created voices.
      guard voice.identifier.hasPrefix("com.apple.voice.compact.") ||
            voice.identifier.hasPrefix("com.apple.voice.enhanced.") ||
            voice.identifier.hasPrefix("com.apple.voice.premium.") ||
            voice.identifier.hasPrefix("com.apple.ttsbundle.") else { return false }
      if #available(iOS 17.0, *) {
        guard !voice.voiceTraits.contains(.isPersonalVoice),
              !voice.voiceTraits.contains(.isNoveltyVoice) else { return false }
      }
      if let available = supported[voice.language] { return available }
      let available = canAnswer(in: Locale(identifier: voice.language))
      supported[voice.language] = available
      return available
    }.sorted { $0.quality.rawValue > $1.quality.rawValue }
  }

  private func tag(_ value: String) -> String {
    value.replacingOccurrences(of: "_", with: "-").lowercased()
  }

  private func begin(_ promise: Promise) -> UUID? {
    guard pending == nil, UIApplication.shared.applicationState == .active else {
      promise.reject("BUSY", "A private turn cannot start right now.")
      return nil
    }
    let id = UUID()
    pending = (id, promise)
    let center = NotificationCenter.default
    observers = [
      center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) {
        [weak self] _ in
        // Permission sheets briefly make the app inactive before capture starts.
        // Once audio or generation starts, even temporary inactivity ends the turn.
        guard let self, self.engine != nil || self.speaker != nil || self.generation != nil else { return }
        self.cancel(id)
      },
      center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) {
        [weak self] _ in
        guard let self, self.pending?.id == id else { return }
        let resume = self.resumePermissionFlow
        self.resumePermissionFlow = nil
        resume?(self)
      },
      center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) {
        [weak self] _ in self?.cancel(id)
      },
      center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) {
        [weak self] notification in
        if notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt ==
            AVAudioSession.InterruptionType.began.rawValue {
          self?.cancel(id)
        }
      },
      center.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) {
        [weak self] notification in
        if notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt ==
            AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue {
          self?.cancel(id)
        }
      }
    ]
    setDeadline(id, seconds: 60)
    return id
  }

  private func setDeadline(_ id: UUID, seconds: Int) {
    timeout?.cancel()
    let item = DispatchWorkItem { [weak self] in
      self?.fail(id, "TIMEOUT", "The private turn timed out.")
    }
    timeout = item
    DispatchQueue.main.asyncAfter(deadline: .now() + .seconds(seconds), execute: item)
  }

  func tearDown() {
    if Thread.isMainThread {
      stop()
    } else {
      DispatchQueue.main.async { self.stop() }
    }
  }

  func stop() {
    if let id = pending?.id { cancel(id) }
  }

  private func cancel(_ id: UUID) {
    fail(id, "CANCELLED", "The private turn was cancelled.")
  }

  private func fail(_ id: UUID, _ code: String, _ description: String) {
    finish(id)?.reject(code, description)
  }

  private func finish(_ id: UUID) -> Promise? {
    guard let active = pending, active.id == id else { return nil }
    pending = nil
    resumePermissionFlow = nil
    observers.forEach { NotificationCenter.default.removeObserver($0) }
    observers.removeAll()
    timeout?.cancel()
    timeout = nil
    silence?.cancel()
    silence = nil
    partial = ""
    generation?.cancel()
    generation = nil
    speaker?.delegate = nil
    speaker?.stopSpeaking(at: .immediate)
    speaker = nil
    // The engine is retained only after a tap was installed.
    engine?.stop()
    engine?.inputNode.removeTap(onBus: 0)
    engine = nil
    request?.endAudio()
    request = nil
    recognition?.cancel()
    recognition = nil
    recognizer = nil
    if let previous = previousAudio {
      let session = AVAudioSession.sharedInstance()
      // Avoid resetting a session that another feature has since taken over.
      if session.category == .record, session.mode == .measurement {
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        try? session.setCategory(previous.0, mode: previous.1, options: previous.2)
      }
      previousAudio = nil
    }
    return active.promise
  }

  func generate(instructions: String, prompt: String, locale: String, promise: Promise) {
    #if compiler(>=6.2) && canImport(FoundationModels)
    if #available(iOS 26.0, *), Self.isReady {
      let model = SystemLanguageModel.default
      let language = Locale(identifier: locale)
      guard Self.canAnswer(in: language) else {
        return promise.reject("LANGUAGE_UNAVAILABLE", "The on-device model cannot use this language.")
      }
      guard let id = begin(promise) else { return }
      generation = Task { @MainActor [weak self] in
        guard self?.pending?.id == id, !Task.isCancelled else { return }
        do {
          // A fresh session for every response. No retained model transcript.
          let session = LanguageModelSession(model: model, instructions: instructions)
          let options = GenerationOptions(sampling: nil, maximumResponseTokens: 240)
          let answer = try await session.respond(to: prompt, options: options)
          try Task.checkCancellation()
          self?.finish(id)?.resolve(answer.content)
        } catch {
          // Native errors may include prompt fragments. Never forward them.
          self?.fail(id, "GENERATION_FAILED", "Could not answer on this device.")
        }
      }
      return
    }
    #endif
    promise.reject("UNAVAILABLE", "Apple Intelligence is unavailable.")
  }

  func speak(text: String, voiceId: String, locale: String, promise: Promise) {
    guard !text.isEmpty, let voice = Self.installedVoices(matching: voiceId).first,
          tag(voice.language) == tag(locale) else {
      return promise.reject("VOICE_UNAVAILABLE", "This installed voice is unavailable.")
    }
    guard begin(promise) != nil else { return }
    let synthesizer = AVSpeechSynthesizer()
    speaker = synthesizer
    synthesizer.usesApplicationAudioSession = false
    synthesizer.delegate = self
    let utterance = AVSpeechUtterance(string: text)
    utterance.prefersAssistiveTechnologySettings = false
    utterance.voice = voice
    synthesizer.speak(utterance)
  }

  func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
    DispatchQueue.main.async { [weak self] in
      guard let self, self.speaker === synthesizer, let id = self.pending?.id else { return }
      self.finish(id)?.resolve()
    }
  }

  func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
    DispatchQueue.main.async { [weak self] in
      guard let self, self.speaker === synthesizer else { return }
      self.stop()
    }
  }

  func listen(locale: String, promise: Promise) {
    guard let id = begin(promise) else { return }
    let language = Locale(identifier: locale)
    guard Self.canAnswer(in: language),
          let local = SFSpeechRecognizer(locale: language),
          tag(local.locale.identifier) == tag(locale),
          local.supportsOnDeviceRecognition else {
      return fail(id, "LANGUAGE_UNAVAILABLE", "Offline dictation is unavailable for this language.")
    }
    recognizer = local
    SFSpeechRecognizer.requestAuthorization { [weak self] status in
      DispatchQueue.main.async {
        guard let self, self.pending?.id == id else { return }
        guard status == .authorized else {
          return self.fail(id, "PERMISSION_DENIED", "Speech recognition permission is required.")
        }
        self.afterPermission(id) { $0.requestMicrophone(id) }
      }
    }
  }

  private func afterPermission(_ id: UUID, _ action: @escaping (FriendController) -> Void) {
    switch UIApplication.shared.applicationState {
    case .active: action(self)
    case .inactive: resumePermissionFlow = action
    default: cancel(id)
    }
  }

  private func requestMicrophone(_ id: UUID) {
    let callback: @Sendable (Bool) -> Void = { [weak self] granted in
      DispatchQueue.main.async {
        guard let self, self.pending?.id == id else { return }
        guard granted else {
          return self.fail(id, "PERMISSION_DENIED", "Microphone permission is required.")
        }
        self.afterPermission(id) { $0.startRecording(id) }
      }
    }
    if #available(iOS 17.0, *) {
      AVAudioApplication.requestRecordPermission(completionHandler: callback)
    } else {
      AVAudioSession.sharedInstance().requestRecordPermission(callback)
    }
  }

  private func startRecording(_ id: UUID) {
    guard UIApplication.shared.applicationState == .active,
          let recognizer, recognizer.isAvailable, recognizer.supportsOnDeviceRecognition else {
      return fail(id, "LISTEN_UNAVAILABLE", "On-device dictation is unavailable.")
    }
    let session = AVAudioSession.sharedInstance()
    do {
      let previous = (session.category, session.mode, session.categoryOptions)
      try session.setCategory(.record, mode: .measurement)
      previousAudio = previous
      try session.setActive(true)
      let recorder = AVAudioEngine()
      let input = recorder.inputNode
      let format = input.outputFormat(forBus: 0)
      guard format.sampleRate > 0, format.channelCount > 0 else {
        return fail(id, "LISTEN_UNAVAILABLE", "The microphone is unavailable.")
      }
      let audio = SFSpeechAudioBufferRecognitionRequest()
      audio.requiresOnDeviceRecognition = true
      audio.shouldReportPartialResults = true
      request = audio
      recognition = recognizer.recognitionTask(with: audio) { [weak self] result, error in
        let text = result?.bestTranscription.formattedString ?? ""
        let done = result?.isFinal == true
        let failed = error != nil
        DispatchQueue.main.async {
          self?.heard(id, text: text, done: done, failed: failed)
        }
      }
      input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
        audio.append(buffer)
      }
      engine = recorder
      recorder.prepare()
      try recorder.start()
      setDeadline(id, seconds: 20)
    } catch {
      fail(id, "LISTEN_UNAVAILABLE", "Could not start the microphone.")
    }
  }

  private func heard(_ id: UUID, text: String, done: Bool, failed: Bool) {
    guard pending?.id == id else { return }
    if failed || (done && text.isEmpty) {
      return fail(id, "LISTEN_FAILED", "Could not recognize speech on this device.")
    }
    if done {
      finish(id)?.resolve(text)
      return
    }
    guard !text.isEmpty, text != partial else { return }
    partial = text
    silence?.cancel()
    let item = DispatchWorkItem { [weak self] in
      guard let self, self.pending?.id == id else { return }
      let transcript = self.partial
      self.finish(id)?.resolve(transcript)
    }
    silence = item
    DispatchQueue.main.asyncAfter(deadline: .now() + 1.6, execute: item)
  }
}
