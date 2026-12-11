import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { supabase } from './supabase';

type LoginSession = { access_token: string; user: { id: string } };
export type LoginDevice = {
  platform: string;
  manufacturer: string | null;
  brand: string | null;
  model_name: string | null;
  model_id: string | null;
  os_name: string | null;
  os_version: string | null;
  app_version: string | null;
  app_build: string | null;
  application_id: string | null;
  device_type: 'phone' | 'tablet' | 'desktop' | 'tv' | 'unknown';
  is_physical: boolean | null;
};
export type LoginPayload = { device: LoginDevice; client_user_agent: string };
type DeviceSnapshot = {
  platform: string; manufacturer?: unknown; brand?: unknown; modelName?: unknown; modelId?: unknown;
  osName?: unknown; osVersion?: unknown; appVersion?: unknown; appBuild?: unknown; applicationId?: unknown;
  deviceType?: number | null; isPhysical?: boolean | null;
};

function boundedText(value: unknown, maximum: number): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return clean ? clean.slice(0, maximum) : null;
}

// Deliberately allowlist diagnostics. A personal device name or persistent hardware
// identifier is neither needed nor transmitted to create a login security record.
export function buildLoginPayload(snapshot: DeviceSnapshot): LoginPayload {
  const device: LoginDevice = {
    platform: boundedText(snapshot.platform, 16) || 'unknown',
    manufacturer: boundedText(snapshot.manufacturer, 80),
    brand: boundedText(snapshot.brand, 80),
    model_name: boundedText(snapshot.modelName, 120),
    model_id: boundedText(snapshot.modelId, 120),
    // Some Android vendors return a full OS build fingerprint as Device.osName.
    os_name: snapshot.platform === 'android' ? 'Android' : boundedText(snapshot.osName, 40),
    os_version: boundedText(snapshot.osVersion, 80),
    app_version: boundedText(snapshot.appVersion, 40),
    app_build: boundedText(snapshot.appBuild, 40),
    application_id: boundedText(snapshot.applicationId, 160),
    device_type: ({ 1: 'phone', 2: 'tablet', 3: 'desktop', 4: 'tv' } as const)[snapshot.deviceType as 1 | 2 | 3 | 4] || 'unknown',
    is_physical: typeof snapshot.isPhysical === 'boolean' ? snapshot.isPhysical : null,
  };
  const hardware = [device.manufacturer, device.model_name].filter(Boolean).join(' ') || 'Unknown device';
  return {
    device,
    client_user_agent: `Snugglee/${device.app_version || 'unknown'} (${device.platform}; ${device.os_name || 'unknown'} ${device.os_version || 'unknown'}; ${hardware}; build/${device.app_build || 'unknown'})`.slice(0, 512),
  };
}

export function collectLoginPayload(): LoginPayload {
  return buildLoginPayload({
    platform: Platform.OS, manufacturer: Device.manufacturer, brand: Device.brand,
    modelName: Device.modelName, modelId: Device.modelId,
    osName: Device.osName, osVersion: Device.osVersion,
    appVersion: Application.nativeApplicationVersion || Constants.expoConfig?.version,
    appBuild: Application.nativeBuildVersion, applicationId: Application.applicationId,
    deviceType: Device.deviceType, isPhysical: Device.isDevice,
  });
}

const MARKER_KEY = '@snugglee/login-recording:v1';
const MAX_MARKERS = 32;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// This decode is a local dedupe hint, never identity verification. The server
// independently validates the signed JWT and owns the IP/session/account fields.
export function loginSessionKey(session: LoginSession | null): string | null {
  if (!session?.access_token || session.access_token.length > 16384 || !UUID.test(session.user?.id || '')) return null;
  try {
    const pieces = session.access_token.split('.');
    if (pieces.length !== 3 || !/^[A-Za-z0-9_-]+$/.test(pieces[1])) return null;
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let bits = 0, value = 0, decoded = '';
    for (const character of pieces[1].replace(/-/g, '+').replace(/_/g, '/')) {
      value = (value << 6) | alphabet.indexOf(character);
      bits += 6;
      if (bits >= 8) { bits -= 8; decoded += String.fromCharCode((value >> bits) & 255); }
    }
    const claims = JSON.parse(decoded);
    return typeof claims.session_id === 'string' && UUID.test(claims.session_id) && claims.sub === session.user.id
      ? `${session.user.id}:${claims.session_id}` : null;
  } catch { return null; }
}

type RecorderDependencies = {
  storage: { getItem: (key: string) => Promise<string | null>; setItem: (key: string, value: string) => Promise<unknown> };
  payload: () => LoginPayload;
  record: (session: LoginSession, payload: LoginPayload, signal: AbortSignal) => Promise<boolean>;
  now: () => number;
  schedule: (work: () => void, milliseconds: number) => unknown;
  cancel: (timer: unknown) => void;
};
type PendingRecord = {
  key: string; session: LoginSession; complete: boolean; attempts: number; retryAt: number;
  busy: boolean; timer?: unknown; controller?: AbortController;
};

export function createLoginRecorder(dependencies: RecorderDependencies) {
  let current: PendingRecord | null = null, disposed = false;
  let storedMarkers: Promise<Set<string>> | undefined;
  const markers = () => storedMarkers ||= dependencies.storage.getItem(MARKER_KEY).then(value => {
    try {
      const saved = JSON.parse(value || '[]');
      return new Set<string>(Array.isArray(saved) ? saved.filter((key: unknown) => typeof key === 'string' && key.length <= 73).slice(-MAX_MARKERS) : []);
    } catch { return new Set<string>(); }
  }).catch(() => new Set<string>());
  const active = (pending: PendingRecord) => !disposed && current === pending;
  const cancelPending = () => {
    if (current?.timer !== undefined) dependencies.cancel(current.timer);
    current?.controller?.abort();
    current = null;
  };

  function schedule(pending: PendingRecord, delay = 0) {
    if (!active(pending) || pending.complete || pending.busy || pending.timer !== undefined) return;
    pending.timer = dependencies.schedule(() => {
      pending.timer = undefined;
      if (active(pending)) void attempt(pending);
    }, delay);
  }

  async function attempt(pending: PendingRecord) {
    if (!active(pending) || pending.complete || pending.busy) return;
    pending.busy = true;
    try {
      const saved = await markers();
      if (!active(pending)) return;
      if (saved.has(pending.key)) { pending.complete = true; return; }
      pending.attempts++;
      pending.controller = new AbortController();
      const recorded = await dependencies.record(pending.session, dependencies.payload(), pending.controller.signal);
      if (!active(pending)) return;
      if (!recorded) throw new Error('LOGIN_RECORD_NOT_CONFIRMED');
      pending.complete = true;
      saved.delete(pending.key);
      saved.add(pending.key);
      while (saved.size > MAX_MARKERS) saved.delete(saved.values().next().value!);
      // A full/unavailable local store cannot interrupt authentication. Server-side
      // session uniqueness remains authoritative when a local marker cannot persist.
      await dependencies.storage.setItem(MARKER_KEY, JSON.stringify([...saved])).catch(() => {});
    } catch {
      if (!active(pending)) return;
      pending.retryAt = dependencies.now() + (pending.attempts >= 3 ? 60000 : pending.attempts === 1 ? 2000 : 10000);
    } finally {
      pending.busy = false;
      pending.controller = undefined;
      if (active(pending) && !pending.complete && pending.attempts < 3) {
        schedule(pending, Math.max(0, pending.retryAt - dependencies.now()));
      }
    }
  }

  function retry() {
    if (!current || current.complete || current.busy || current.timer !== undefined) return;
    if (current.attempts >= 3) {
      if (dependencies.now() < current.retryAt) return;
      current.attempts = 0;
    }
    schedule(current, Math.max(0, current.retryAt - dependencies.now()));
  }

  return {
    onAuthEvent(event: string, session: LoginSession | null) {
      if (disposed) return;
      if (!session || event === 'SIGNED_OUT') { cancelPending(); return; }
      const key = loginSessionKey(session);
      if (!key) { cancelPending(); return; }
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
        if (key !== current?.key) {
          cancelPending();
          current = { key, session, complete: false, attempts: 0, retryAt: 0, busy: false };
        } else current.session = session;
        retry();
      } else if (event === 'TOKEN_REFRESHED' && key === current?.key) {
        current.session = session;
        retry();
      }
    },
    retry,
    dispose() { disposed = true; cancelPending(); },
  };
}

async function recordNativeLogin(session: LoginSession, payload: LoginPayload, parentSignal: AbortSignal): Promise<boolean> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (parentSignal.aborted) abort();
  else parentSignal.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 12000);
  try {
    const { data, error } = await supabase.functions.invoke('record-login', {
      method: 'POST', body: payload,
      // Capture this account's token so a concurrent account switch cannot cause
      // device metadata to be submitted under a different account's identity.
      headers: { Authorization: `Bearer ${session.access_token}` }, signal: controller.signal,
    });
    return !error && data?.recorded === true;
  } finally { clearTimeout(timer); parentSignal.removeEventListener('abort', abort); }
}

export function startLoginRecording(): () => void {
  const recorder = createLoginRecorder({
    storage: AsyncStorage, payload: collectLoginPayload, record: recordNativeLogin, now: Date.now,
    schedule: (work, delay) => setTimeout(work, delay),
    cancel: timer => clearTimeout(timer as ReturnType<typeof setTimeout>),
  });
  const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
    // No promise or Supabase request runs under GoTrue's authentication lock.
    recorder.onAuthEvent(event, session);
  });
  const foreground = AppState.addEventListener('change', state => { if (state === 'active') recorder.retry(); });
  return () => { recorder.dispose(); listener.subscription.unsubscribe(); foreground.remove(); };
}
