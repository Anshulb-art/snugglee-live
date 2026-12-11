const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function runtime({ os = 'ios', roomActive = false, gameActive = false } = {}) {
  const players = [], membershipChanges = [];
  let focused = true, tree;
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/components/MediaPlayer.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  new Function('module', 'exports', 'require', code)(module, module.exports, id => {
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    if (id === 'react-native') return { View: 'View', Text: 'Text', Modal: 'Modal', Pressable: 'Pressable', Image: 'Image', Platform: { OS: os } };
    if (id === '@react-navigation/native') return { useIsFocused: () => focused };
    if (id === './ScreenKit') return { Notice: 'Notice', Button: 'Button' };
    if (id === './PhotoLightbox') return { PhotoLightbox: 'PhotoLightbox' };
    if (id === 'expo-audio') return {};
    if (id === '../room/LiveRoomProvider') return { useLiveRoom: () => ({ active: roomActive ? { roomId: 'room-1' } : null, leave: () => membershipChanges.push('left') }) };
    if (id === '../gaming/useGameVoice') return { useGameVoiceAudioActive: () => gameActive };
    if (id === 'expo-video') return {
      VideoView: 'VideoView',
      useVideoPlayer(uri, configure) {
        const player = React.useMemo(() => {
          const value = { uri, paused: false, released: false, pause() { this.paused = true; }, addListener: () => ({ remove() {} }) };
          configure(value); players.push(value); return value;
        }, [uri]);
        React.useEffect(() => () => { player.released = true; player.paused = true; }, [player]);
        return player;
      },
    };
    throw new Error(id);
  });
  const element = () => React.createElement(module.exports.MediaPlayer, { uri: 'https://example.invalid/movie.mp4' });
  return {
    players, membershipChanges,
    get buttons() { return tree.root.findAllByType('Button'); },
    get text() { return tree.root.findAllByType('Text').map(node => node.props.children).join(' '); },
    async mount() { await act(async () => { tree = create(element()); }); },
    async update(options) {
      if ('roomActive' in options) roomActive = options.roomActive;
      if ('gameActive' in options) gameActive = options.gameActive;
      if ('focused' in options) focused = options.focused;
      await act(async () => tree.update(element()));
    },
    async play() { await act(async () => tree.root.findByType('Button').props.onPress()); },
    async close() { if (tree) await act(async () => tree.unmount()); },
  };
}

test('iOS room and match voice defer video before native construction without leaving voice', async () => {
  for (const state of [{ roomActive: true }, { gameActive: true }]) {
    const h = runtime(state);
    try {
      await h.mount();
      assert.equal(h.players.length, 0); assert.equal(h.buttons.length, 0);
      assert.match(h.text, state.roomActive ? /Leave the live room to watch this video/ : /Turn off game voice to watch this video/);
      assert.deepEqual(h.membershipChanges, []);
      await h.update({ roomActive: false, gameActive: false });
      assert.equal(h.players.length, 0, 'ending voice must not autoplay');
      assert.equal(h.buttons[0].props.title, 'Play video');
      await h.play(); assert.equal(h.players.length, 1);
    } finally { await h.close(); }
  }
});

test('an existing iOS video releases when voice activates and requires another deliberate play', async () => {
  const h = runtime();
  try {
    await h.mount(); await h.play(); const player = h.players[0];
    await h.update({ gameActive: true });
    assert.equal(player.released, true); assert.equal(h.buttons.length, 0);
    await h.update({ gameActive: false });
    assert.equal(h.players.length, 1); await h.play(); assert.equal(h.players.length, 2);
    await h.update({ roomActive: true }); assert.equal(h.players[1].released, true);
    assert.deepEqual(h.membershipChanges, []);
  } finally { await h.close(); }
});

test('iOS blur releases video resources and foreground return does not autoplay', async () => {
  const h = runtime();
  try {
    await h.mount(); await h.play();
    await h.update({ focused: false }); assert.equal(h.players[0].released, true); assert.equal(h.buttons.length, 0);
    await h.update({ focused: true }); assert.equal(h.players.length, 1); assert.equal(h.buttons[0].props.title, 'Play video');
  } finally { await h.close(); }
});

test('Android retains normal video playback during voice and pauses on blur', async () => {
  const h = runtime({ os: 'android', roomActive: true, gameActive: true });
  try {
    await h.mount(); assert.equal(h.players.length, 0); await h.play();
    const player = h.players[0]; assert.equal(player.released, false);
    await h.update({ focused: false }); assert.equal(player.paused, true); assert.equal(player.released, false);
    assert.doesNotMatch(h.text, /Leave voice chat/); assert.deepEqual(h.membershipChanges, []);
  } finally { await h.close(); }
});
