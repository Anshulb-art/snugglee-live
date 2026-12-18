import { useSyncExternalStore } from 'react';

// A room may disappear from navigation before its native audio has stopped.
// Each engine attempt owns its own reservation, including overlapping retries.
const owners = new Set<symbol>();
const listeners = new Set<() => void>();
const active = () => owners.size > 0;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const notify = () => listeners.forEach(listener => listener());

/** @internal Only the room RTC engines acquire and release reservations. */
export function reserveRoomVoiceAudio() {
  const owner = Symbol('room-voice');
  owners.add(owner);
  if (owners.size === 1) notify();
  return () => {
    if (owners.delete(owner) && !active()) notify();
  };
}

export function useRoomVoiceAudioActive(): boolean {
  return useSyncExternalStore(subscribe, active, () => false);
}
