type Subscription = { remove(): void };
type WifiModule = {
  isWifi(): Promise<boolean>;
  addListener(name: 'onWifiLost', listener: () => void): Subscription;
};

function nativeWifi(): WifiModule | null {
  try {
    // Older runtimes and Expo Go have no local module. Never infer Wi-Fi
    // from a successful HTTP request or the mere presence of a connection.
    const { requireOptionalNativeModule } = require('expo') as typeof import('expo');
    return requireOptionalNativeModule<WifiModule>('SnuggleeWifi');
  } catch {
    return null;
  }
}

export async function isWifi(): Promise<boolean> {
  try {
    return (await nativeWifi()?.isWifi()) === true;
  } catch {
    return false;
  }
}

/** Call before a Wi-Fi-only transfer and release in finally. Loss is terminal for this watch. */
export function watchWifi(onLost: () => void): () => void {
  let subscription: Subscription | undefined;
  let active = true;
  const stop = () => {
    if (!active) return;
    active = false;
    try { subscription?.remove(); } catch { /* Runtime may already be shutting down. */ }
  };
  const lost = () => {
    if (!active) return;
    stop();
    onLost();
  };
  try {
    subscription = nativeWifi()?.addListener('onWifiLost', () => { void Promise.resolve().then(lost); });
  } catch { /* Fail closed below. */ }
  if (subscription) {
    // Also cover a handover between an earlier check and listener registration.
    void isWifi().then(ok => { if (!ok) lost(); });
  } else {
    void Promise.resolve().then(lost);
  }
  return stop;
}
