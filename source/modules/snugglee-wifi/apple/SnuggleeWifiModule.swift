import Dispatch
import ExpoModulesCore
import Network

public final class SnuggleeWifiModule: Module {
  // All state lives on the same queue as the default path callbacks.
  private let queue = DispatchQueue(label: "com.snugglee.wifi")
  private var monitor: NWPathMonitor?
  private var watching = false
  private var pending: [Promise] = []
  private var ready = false

  public func definition() -> ModuleDefinition {
    Name("SnuggleeWifi")
    Events("onWifiLost")

    AsyncFunction("isWifi") { (promise: Promise) in
      self.queue.async {
        if self.ready, let current = self.monitor?.currentPath {
          promise.resolve(self.usable(current))
        } else {
          self.pending.append(promise)
          self.start()
        }
      }
    }
    OnStartObserving {
      self.queue.async {
        self.watching = true
        self.start()
      }
    }
    OnStopObserving {
      self.queue.async {
        self.watching = false
        if self.pending.isEmpty { self.stop() }
      }
    }
    OnDestroy {
      self.queue.async { self.stop() }
    }
  }

  private func usable(_ path: NWPath) -> Bool {
    path.status == .satisfied && path.usesInterfaceType(.wifi) && !path.usesInterfaceType(.cellular)
  }

  private func start() {
    guard monitor == nil else { return }
    // An interface-specific monitor would report available Wi-Fi even if cellular is preferred.
    let active = NWPathMonitor()
    monitor = active
    active.pathUpdateHandler = { [weak self, weak active] path in
      guard let self, let active, self.monitor === active else { return }
      self.ready = true
      let wifi = self.usable(path)
      self.pending.forEach { $0.resolve(wifi) }
      self.pending.removeAll()
      if !self.watching {
        self.stop()
      } else if !wifi {
        self.sendEvent("onWifiLost")
      }
    }
    active.start(queue: queue)
    queue.asyncAfter(deadline: .now() + 2) { [weak self, weak active] in
      guard let self, let active, self.monitor === active, !self.ready else { return }
      if self.watching { self.sendEvent("onWifiLost") }
      self.stop()
    }
  }

  private func stop() {
    monitor?.cancel()
    monitor = nil
    ready = false
    pending.forEach { $0.resolve(false) }
    pending.removeAll()
  }
}
