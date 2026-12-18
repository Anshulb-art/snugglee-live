import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X, ZoomIn, RotateCcw } from 'lucide-react-native';
import { createPhotoCaptureGuard } from './photoCaptureGuard';

type PhotoProps = { uri: string | null; title?: string; onClose: () => void; protectCapture?: boolean; identityKey?: string };
type PhotoRequest = { token: symbol; uri: string; title: string; identityKey: string; owner: string; onClose: () => void };
type PhotoHost = { publish: (request: PhotoRequest) => void; remove: (token: symbol) => void; owner: string };
const HostContext = createContext<PhotoHost | null>(null);

// RN Modal creates a separate Android Dialog window. Expo protects the Activity
// window, so private photos are rendered in this root host, never in a Modal.
// Lazy loading also lets an older installed binary display recovery instructions.
const capture = createPhotoCaptureGuard({
  platform: Platform.OS,
  loadModule: () => require('expo-screen-capture'),
  afterHidden: () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
});

// Share a single queue and app-switcher protection across all private views.
export const acquirePrivateScreen = capture.acquire;

/** Place inside SafeAreaProvider, around the navigation and persistent mini-player. */
export function PhotoViewerProvider({ children, identityKey = '' }: { children: React.ReactNode; identityKey?: string }) {
  const [request, setRequest] = useState<PhotoRequest | null>(null);
  const publish = useCallback((value: PhotoRequest) => setRequest(value), []);
  const remove = useCallback((token: symbol) => setRequest(value => value?.token === token ? null : value), []);
  const host = useMemo(() => ({ publish, remove, owner: identityKey }), [publish, remove, identityKey]);
  const shown = request?.owner === identityKey ? request : null;
  useEffect(() => { setRequest(value => value?.owner === identityKey ? value : null); }, [identityKey]);
  return <HostContext.Provider value={host}>
    <View style={s.host}>
      <View style={s.host} accessibilityElementsHidden={Boolean(shown)} importantForAccessibility={shown ? 'no-hide-descendants' : 'auto'}>{children}</View>
      {shown ? <ProtectedPhoto key={`${shown.identityKey}:${shown.uri}`} request={shown} /> : null}
    </View>
  </HostContext.Provider>;
}

/** Displays the supplied URL without asking for gallery or camera access. */
export function PhotoLightbox({ uri, title = 'Photo', onClose, protectCapture = false, identityKey = '' }: PhotoProps) {
  const host = useContext(HostContext), token = useRef(Symbol('photo-viewer'));
  const close = useRef(onClose); close.current = onClose;
  const ownerAtSelection = useRef(host?.owner);
  useLayoutEffect(() => {
    if (!uri) { ownerAtSelection.current = host?.owner; return; }
    if (!protectCapture || !uri || !host) return;
    if (ownerAtSelection.current !== host.owner) { close.current(); return; }
    host.publish({ token: token.current, uri, title, identityKey, owner: host.owner, onClose: () => close.current() });
    return () => host.remove(token.current);
  }, [uri, title, protectCapture, identityKey, host]);
  if (protectCapture) {
    if (host || !uri) return null;
    // A missing host must fail closed; never put the image in an insecure dialog.
    return <Modal visible animationType="none" onRequestClose={onClose}><Unavailable onClose={onClose} /></Modal>;
  }
  return <Modal visible={Boolean(uri)} animationType="fade" onRequestClose={onClose}>
    {uri ? <PhotoContent key={`${identityKey}:${uri}`} uri={uri} title={title} onClose={onClose} /> : null}
  </Modal>;
}

function ProtectedPhoto({ request }: { request: PhotoRequest }) {
  const [attempt, setAttempt] = useState(0), [status, setStatus] = useState<'pending' | 'ready' | 'error'>('pending');
  const [active, setActive] = useState(AppState.currentState === 'active');
  const close = useRef(request.onClose); close.current = request.onClose;
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close.current(); return true; });
    const state = AppState.addEventListener('change', value => setActive(value === 'active'));
    return () => { back.remove(); state.remove(); };
  }, []);
  useEffect(() => {
    let disposed = false;
    setStatus('pending');
    const lease = capture.acquire();
    lease.ready.then(() => { if (!disposed) setStatus('ready'); }, () => { if (!disposed) setStatus('error'); });
    return () => { disposed = true; void lease.release().catch(() => console.warn('Photo capture protection could not be released.')); };
  }, [attempt]);
  return <View style={s.overlay} accessibilityViewIsModal importantForAccessibility="yes" testID="protected-photo-viewer">
    {status === 'ready' && active ? <PhotoContent uri={request.uri} title={request.title} onClose={() => close.current()} /> :
      <Unavailable pending={status === 'pending' || (status === 'ready' && !active)} onClose={() => close.current()}
        onRetry={status === 'error' && Platform.OS !== 'web' ? () => { setStatus('pending'); setAttempt(n => n + 1); } : undefined} />}
  </View>;
}

function Unavailable({ pending = false, onClose, onRetry }: { pending?: boolean; onClose: () => void; onRetry?: () => void }) {
  const insets = useSafeAreaInsets();
  return <View style={[s.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
    <View style={s.bar}><Text style={s.title}>Protected photo</Text><Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={onClose} style={s.button}><X color="#fff" size={24} /></Pressable></View>
    <View style={s.message}>{pending ? <ActivityIndicator color="#E9CCFF" /> : <>
      <Text style={s.title}>Photo protection isn’t available</Text>
      <Text style={s.hint}>{Platform.OS === 'web' ? 'Open this photo in the Android or iPhone app.' : 'Install the latest app, then try again. Your photo stays hidden until protection is ready.'}</Text>
      {onRetry ? <Pressable accessibilityRole="button" accessibilityLabel="Retry photo protection" onPress={onRetry} style={s.action}><RotateCcw color="#E9CCFF" size={18} /><Text style={s.title}>Try again</Text></Pressable> : null}
    </>}</View>
  </View>;
}

function PhotoContent({ uri, title, onClose }: { uri: string; title: string; onClose: () => void }) {
  const { width, height } = useWindowDimensions(), insets = useSafeAreaInsets();
  const [zoom, setZoom] = useState(1), [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true), [failed, setFailed] = useState(false);
  const imageHeight = Math.max(180, height - insets.top - insets.bottom - 128);
  return <View style={[s.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
    <View style={s.bar}><Text numberOfLines={1} style={s.title}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close photo" onPress={onClose} style={s.button}><X color="#fff" size={24} /></Pressable></View>
    <View style={{ height: imageHeight, overflow: 'hidden' }}>
      {!failed ? <ScrollView key={zoom} contentContainerStyle={{ minHeight: imageHeight }} bounces={false}>
        <ScrollView horizontal bounces={false} contentContainerStyle={{ width: width * zoom }}>
          <Image key={uri + retry} source={{ uri }} resizeMode="contain" accessibilityLabel={title}
            style={{ width: width * zoom, height: imageHeight * zoom }}
            onLoadStart={() => setLoading(true)} onLoad={() => { setLoading(false); setFailed(false); }}
            onError={() => { setLoading(false); setFailed(true); }} />
        </ScrollView>
      </ScrollView> : <View style={s.message}><Text style={s.title}>Photo couldn’t load</Text><Text style={s.hint}>Check your connection, then try again.</Text><Pressable accessibilityRole="button" onPress={() => { setFailed(false); setLoading(true); setRetry(n => n + 1); }} style={s.action}><RotateCcw color="#E9CCFF" size={18} /><Text style={s.title}>Try again</Text></Pressable></View>}
      {loading && !failed ? <View pointerEvents="none" style={s.spinner}><ActivityIndicator color="#E9CCFF" /></View> : null}
    </View>
    <View style={s.footer}><Text style={s.hint}>{zoom > 1 ? 'Drag to explore the photo' : 'Full photo · original proportions'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={zoom === 3 ? 'Reset photo zoom' : 'Zoom photo'} disabled={failed || loading} onPress={() => setZoom(z => z === 3 ? 1 : z + 1)} style={s.action}><ZoomIn color="#E9CCFF" size={19} /><Text style={s.title}>{zoom}×</Text></Pressable>
    </View>
  </View>;
}
const s = StyleSheet.create({
  host: { flex: 1 }, overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 10000, elevation: 10000, backgroundColor: '#100D17' },
  root: { flex: 1, backgroundColor: '#100D17' }, bar: { height: 64, paddingLeft: 22, paddingRight: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { color: '#F8F1FC', fontSize: 15, fontWeight: '700', flexShrink: 1 }, button: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  footer: { minHeight: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  hint: { color: '#BCAFCA', fontSize: 12, lineHeight: 19, flexShrink: 1 }, action: { minHeight: 48, paddingHorizontal: 14, flexDirection: 'row', gap: 10, alignItems: 'center' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }, spinner: { position: 'absolute', top: 0, left: 0, bottom: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
});
