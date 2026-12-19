const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

// Model SDK57's relevant iOS contract: pause/finish schedule deactivation when
// keepAudioSessionActive is false. The native registry knows Expo players, not
// the Agora engine, so it cannot see that the room still needs the session.
function runtime() {
  const players = [], pendingDeactivations = [], appListeners = new Set();
  let sessionActive = true, focused = true, music, tree;
  const sdk = {
    useAudioPlayer(source, options = {}) {
      const { updateInterval = 500, keepAudioSessionActive = false, preferredForwardBufferDuration = 0 } = options;
      const player = React.useMemo(() => {
        const listeners = new Set();
        const value = {
          source, keepAudioSessionActive, playing: false, loop: false, released: false,
          status: { isLoaded:true, playing: false, currentTime: 0, duration: 10, didJustFinish: false },
          replace(next) { this.source = next; },
          play() { this.playing = true; this.status = { ...this.status, playing: true, didJustFinish: false }; sessionActive = true; listeners.forEach(fn => fn(this.status)); },
          pause() { this.playing = false; this.status = { ...this.status, playing: false }; listeners.forEach(fn => fn(this.status)); if (!keepAudioSessionActive) pendingDeactivations.push(true); },
          finish() { this.playing = false; this.status = { ...this.status, playing: false, didJustFinish: true }; listeners.forEach(fn => fn(this.status)); if (!keepAudioSessionActive) pendingDeactivations.push(true); },
          async seekTo(time) { this.status = { ...this.status, currentTime: time }; },
          addListener(_, callback) { listeners.add(callback); return { remove: () => listeners.delete(callback) }; },
        };
        players.push(value); return value;
      }, [JSON.stringify(source), updateInterval, keepAudioSessionActive, preferredForwardBufferDuration]);
      React.useEffect(() => () => { player.playing = false; player.released = true; }, [player]);
      return player;
    },
    useAudioPlayerStatus(player) {
      const [status, setStatus] = React.useState(player.status);
      React.useEffect(() => {
        const subscription = player.addListener('playbackStatusUpdate', setStatus);
        return () => subscription.remove();
      }, [player]);
      return status;
    },
  };
  const req = id => {
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    if (id === 'react-native') return {
      StyleSheet: {create: styles=>styles}, ActivityIndicator:'ActivityIndicator', View: 'View', Text: 'Text', Modal: 'Modal', Pressable: 'Pressable', Image: 'Image',
      AppState: { currentState: 'active', addEventListener(_, callback) { appListeners.add(callback); return { remove: () => appListeners.delete(callback) }; } },
    };
    if (id === 'expo-audio') return sdk;
    if (id === './MediaPlayer') return load('src/components/MediaPlayer.tsx');
    if (id === './VoiceIcons') return { Play:'Play', Pause:'Pause', Video:'Video', RefreshCw:'RefreshCw' };
    if (id === 'expo-video') return {};
    if (id === '@react-navigation/native') return { useIsFocused: () => focused };
    if (id === '@react-native-async-storage/async-storage') return { getItem: async () => 'on', setItem: async () => {} };
    if(id==="../theme/appearance") return require("./appearance-fixture.cjs");
    if (id === './ScreenKit') return { Notice: 'Notice', Button: 'Button' };
    if (id === './PhotoLightbox') return { PhotoLightbox: 'PhotoLightbox' };
    if (id === '../room/LiveRoomProvider') return { useLiveRoom: () => ({ active: null }) };
    if (id === '../gaming/useGameVoice') return { useGameVoiceAudioActive: () => false };
    if (id === '../cosmetics/useCosmeticPack') return { useCosmeticPack: id=>({
      uris: id ? ['file:///cache/'+id+'.m4a'] : null, status: id ? 'ready' : 'fallback', invalidate() {},
    }) };
    throw new Error(id);
  };
  function load(file) {
    const module = { exports: {} };
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
    new Function('module', 'exports', 'require', code)(module, module.exports, req);
    return module.exports;
  }
  const { useGameMusic } = load('src/gaming/useGameMusic.ts');
  const { ChatAttachment } = load('src/components/ChatAttachment.tsx');
  function Clip() {
    const [active, setActive] = React.useState(false);
    return React.createElement(ChatAttachment, { kind:'audio', name:'Voice note.m4a', active,
      onActivate:()=>setActive(true), uri:'https://example.invalid/voice-note.m4a' });
  }
  function Music(props) { music = useGameMusic(props.game, props.active, { voiceActive: props.voiceActive }); return null; }
  return {
    players, get music() { return music; }, get sessionActive() { return sessionActive; },
    flushSession() { if (pendingDeactivations.splice(0).length && !players.some(player => !player.released && player.playing)) sessionActive = false; },
    async mountMusic(props) { await act(async () => { tree = create(React.createElement(Music, props)); }); },
    async updateMusic(props) { await act(async () => { tree.update(React.createElement(Music, props)); }); },
    async appState(state) { await act(async () => { appListeners.forEach(callback => callback(state)); }); },
    async mountClip() { await act(async () => { tree = create(React.createElement(Clip)); }); },
    async tapClip() {
      const playPause = tree.root.findAllByType('Pressable').find(node =>
        ['Play voice note','Play audio','Pause audio'].includes(node.props.accessibilityLabel));
      await act(async () => { playPause.props.onPress(); });
    },
    async focus(value) { focused = value; await act(async () => { tree.update(React.createElement(Clip)); }); },
    async close() { if (tree) { await act(async () => tree.unmount()); tree = null; } },
  };
}

test('turning game music off, backgrounding and releasing its player preserve the shared voice session', async () => {
  const h = runtime();
  try {
    await h.mountMusic({ game: 'pool', active: true, voiceActive: true });
    const player = h.players[0];
    h.flushSession(); assert.equal(player.playing, true);
    await act(async () => h.music.toggle()); h.flushSession();
    assert.equal(player.playing, false); assert.equal(h.sessionActive, true, 'music off must not deactivate Agora audio');
    await act(async () => h.music.toggle());
    await h.updateMusic({ game: 'pool', active: true, voiceActive: false });
    await h.updateMusic({ game: 'pool', active: true, voiceActive: true });
    assert.equal(h.players.length, 1, 'voice toggle must not replace or release the music player');
    assert.equal(player.volume, .048);
    await h.appState('background'); h.flushSession();
    assert.equal(player.playing, false); assert.equal(h.sessionActive, true);
    await h.appState('active'); assert.equal(player.playing, true);
    await h.updateMusic({ game: 'pool', active: false, voiceActive: true }); h.flushSession();
    assert.equal(player.playing, false); assert.equal(h.sessionActive, true);
    await h.close(); h.flushSession();
    assert.equal(player.released, true); assert.equal(player.playing, false); assert.equal(h.sessionActive, true);
  } finally { await h.close(); }
});

test('voice-note pause, natural completion and screen blur preserve ongoing room audio', async () => {
  const h = runtime();
  try {
    await h.mountClip(); assert.equal(h.players.length, 0);
    await h.tapClip(); const player = h.players[0]; assert.equal(player.playing, true);
    await h.tapClip(); h.flushSession();
    assert.equal(player.playing, false); assert.equal(h.sessionActive, true, 'voice-note pause must not deactivate Agora audio');
    await h.tapClip(); await act(async () => player.finish()); h.flushSession();
    assert.equal(h.sessionActive, true, 'natural completion must not deactivate Agora audio');
    await h.tapClip(); assert.equal(player.playing, true);
    await h.focus(false); h.flushSession();
    assert.equal(player.playing, false); assert.equal(h.sessionActive, true);
    await h.close(); h.flushSession();
    assert.equal(player.released, true); assert.equal(h.sessionActive, true);
  } finally { await h.close(); }
});
