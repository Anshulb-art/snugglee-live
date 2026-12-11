import {backgroundAudio} from '../room/backgroundAudio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Crypto from 'expo-crypto';
import { roomAction } from '../services/roomSession';
import { createRoomSessionController, SessionState } from '../services/roomSessionController';
export function useRoomSession(roomId: string, enabled: string, shareOpenKey?: string) {
  const controller = useRef<ReturnType<typeof createRoomSessionController> | null>(null);
  const [state, setState] = useState<SessionState>({ admitted: false, busy: true });
  useEffect(() => {
    setState({ admitted: false, busy: Boolean(enabled) });
    if (!enabled) return;
    const current = createRoomSessionController({ request: (action, payload) => roomAction(roomId, action, action === 'join' && shareOpenKey ? { ...payload, shareOpenKey } : payload), newId: Crypto.randomUUID, onState: next => setState(old => ({ ...old, ...next })) });
    controller.current = current;
    void current.ensureJoined();
    const stopTick=backgroundAudio.onTick(()=>void current.heartbeat());
    const timer = setInterval(() => void current.heartbeat(), 5000);
    const listener = AppState.addEventListener('change', status => { if (status === 'active') void current.heartbeat(); });
    return () => { stopTick();clearInterval(timer); listener.remove(); current.dispose(); if (controller.current === current) controller.current = null; };
  }, [roomId, enabled, shareOpenKey]);
  const ensureJoined = useCallback(() => controller.current?.ensureJoined() ?? Promise.resolve(false), []);
  const retry = useCallback((password?: string) => controller.current?.retry(password) ?? Promise.resolve(false), []);
  return { ...state, ensureJoined, retry };
}
