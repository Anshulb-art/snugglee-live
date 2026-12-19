const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function runtime({ os = 'android', roomAction = async () => ({ roomId: 'new-room' }), signedIn = true, savedRoomScene = async () => null, owner = () => 'viewer' } = {}) {
  const cache = new Map(), alerts = [];
  const native = {
    KeyboardAvoidingView: 'KeyboardAvoidingView', Platform: { OS: os }, Pressable: 'Button',
    ScrollView: 'Scroll', Switch: 'Switch', Text: 'Text', TextInput: 'Input', View: 'View',
    StyleSheet: { create: s => s }, Alert: { alert: (...a) => alerts.push(a) },
  };
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = { exports: {} }; cache.set(file, m);
    const req = id => {
    if(id==="../theme/appearance") return require("./appearance-fixture.cjs");
      if (id === 'react-native') return native;
      if (id === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) };
      if (id === 'expo-status-bar') return { StatusBar: 'StatusBar' };
      if (id === 'lucide-react-native' || id.endsWith('/VoiceIcons')) return new Proxy({}, { get: (_, key) => String(key) });
      if (id.endsWith('/services/roomSession')) return { roomAction };
      if (id.endsWith('/services/roomBackgrounds')) return { savedRoomScene };
      if (id.endsWith('/context/AuthContext')) return { useAuth: () => ({ session: signedIn ? { user: { id: owner() } } : null }) };
      if (id.endsWith('/components/RoomThemePicker')) return { RoomThemePicker: props => React.createElement('ThemePicker', props) };
      if (id.endsWith('/gaming/catalog')) return { gameInfo: () => ({ title: 'Jackaroo' }) };
      if (id.startsWith('.')) {
        const p = path.resolve(path.dirname(file), id);
        for (const ext of ['.ts', '.tsx']) if (fs.existsSync(p + ext)) return load(p + ext);
      }
      return require(id);
    };
    new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
    }).outputText)(m, m.exports, req);
    return m.exports;
  }
  return { Screen: load(path.join(__dirname, '../src/screens/CreateRoomScreen.tsx')).CreateRoomScreen, alerts };
}
const button = (tree, label) => tree.root.findAllByType('Button').find(n => n.props.accessibilityLabel === label);
const input = (tree, label) => tree.root.findAllByType('Input').find(n => n.props.accessibilityLabel === label);
const toggle = (tree, label) => tree.root.findAllByType('Switch').find(n => n.props.accessibilityLabel === label);
const flatten = s => Object.assign({}, ...[s].flat(Infinity).filter(Boolean));
async function mount(options = {}, game) {
  const rt = runtime(options), routes = [];
  let tree;
  await act(() => { tree = create(React.createElement(rt.Screen, { route: { params: options.initialScene ? { initialScene: options.initialScene } : game ? { game } : undefined }, navigation: { goBack() {}, replace: (...a) => routes.push(a) } })); });
  return { ...rt, tree, routes };
}

test('room essentials stay compact, with safe areas and create action outside the scroll content', async () => {
  const { tree } = await mount();
  try {
    assert.equal(tree.root.findAllByType('Input').length, 1);
    assert.equal(input(tree, 'Room name').props.editable, true);
    assert.equal(tree.root.findAllByType('ThemePicker').length, 1);
    assert.equal(tree.root.findByType('ThemePicker').props.value, 'peachfm');
    assert.equal(button(tree, 'Room options').props.accessibilityState.expanded, false);
    for (const seats of [4, 6, 8, 12]) {
      const b = button(tree, `${seats} guest mic seats`);
      assert.equal(b.props.accessibilityState.selected, seats === 8);
      assert.ok(flatten(b.props.style).minHeight >= 44);
    }
    const submit = button(tree, 'Create and enter room');
    assert.equal(submit.props.disabled, true);
    for (let p = submit.parent; p; p = p.parent) assert.notEqual(p.type, 'Scroll');
    assert.equal(flatten(submit.parent.props.style).paddingBottom, 34);
    assert.ok(tree.root.findAllByType('View').some(n => flatten(n.props.style).paddingTop === 55));
    assert.equal(tree.root.findByType('KeyboardAvoidingView').props.behavior, 'height');
    assert.equal(tree.root.findByType('Scroll').props.keyboardShouldPersistTaps, 'handled');
  } finally { await act(() => tree.unmount()); }
});

test('expanded options and theme feed the existing room contract, including a separate host seat', async () => {
  const requests = [];
  const { tree, routes } = await mount({ roomAction: async (...a) => { requests.push(a); return { roomId: 'new-room' }; } }, 'jackaroo');
  try {
    await act(() => button(tree, 'Room options').props.onPress());
    await act(() => {
      input(tree, 'Room name').props.onChangeText('  Friends at home  ');
      input(tree, 'Room description').props.onChangeText('  A cosy catch-up  ');
      button(tree, 'Room language: Deutsch').props.onPress();
      button(tree, '6 guest mic seats').props.onPress();
      tree.root.findByType('ThemePicker').props.onChange('royal');
      toggle(tree, 'Private room').props.onValueChange(true);
    });
    assert.ok(input(tree, 'Private room password'));
    await act(() => input(tree, 'Private room password').props.onChangeText('friends123'));
    await act(async () => button(tree, 'Create and enter room').props.onPress());
    assert.deepEqual(requests, [[null, 'create', {
      name: 'Friends at home', description: 'A cosy catch-up', language: 'de', theme: 'royal',
      seats: 7, private: true, password: 'friends123', games: true, gifts: true,
    }]]);
    assert.deepEqual(routes, [['Room', { roomId: 'new-room', resetBackground: true, game: 'jackaroo' }]]);
  } finally { await act(() => tree.unmount()); }
});

test('collapsing options preserves edits; turning privacy and games off sends neither a password nor game route', async () => {
  const requests = [];
  const { tree, routes } = await mount({ roomAction: async (...a) => { requests.push(a); return { roomId: 'r' }; } }, 'jackaroo');
  try {
    await act(() => button(tree, 'Room options').props.onPress());
    await act(() => toggle(tree, 'Private room').props.onValueChange(true));
    await act(() => {
      input(tree, 'Private room password').props.onChangeText('remember123');
      input(tree, 'Room description').props.onChangeText('Remember this');
    });
    await act(() => button(tree, 'Room options').props.onPress());
    assert.equal(input(tree, 'Private room password'), undefined);
    await act(() => button(tree, 'Room options').props.onPress());
    assert.equal(input(tree, 'Private room password').props.value, 'remember123');
    assert.equal(input(tree, 'Room description').props.value, 'Remember this');
    await act(() => {
      toggle(tree, 'Private room').props.onValueChange(false);
      toggle(tree, 'Room games').props.onValueChange(false);
      toggle(tree, 'Virtual gifts').props.onValueChange(false);
    });
    assert.equal(input(tree, 'Private room password'), undefined);
    await act(async () => button(tree, 'Create and enter room').props.onPress());
    assert.equal(requests[0][2].password, '');
    assert.equal(requests[0][2].theme, 'peachfm');
    assert.equal(requests[0][2].private, false);
    assert.equal(requests[0][2].games, false);
    assert.equal(requests[0][2].gifts, false);
    assert.deepEqual(routes, [['Room', { roomId: 'r', resetBackground: true }]]);
  } finally { await act(() => tree.unmount()); }
});

test('reusing a primary room preserves a saved photo or theme unless a new one is chosen', async () => {
  for (const [photo,change] of [[true,false],[false,false],[true,true]]) {
    const calls = [];
    const { tree, routes } = await mount({
      savedRoomScene:async() => ({ key:'library', displayedKey:photo?'library':'coast', photo }),
      roomAction:async (...args) => { calls.push(args); return {roomId:'reused'}; }
    });
    const picker=tree.root.findByType('ThemePicker');
    assert.equal(picker.props.savedPhoto,photo);
    assert.equal(picker.props.value,photo?'library':'coast');
    await act(() => input(tree, 'Room name').props.onChangeText('Upstairs'));
    if(change) await act(() => picker.props.onChange('skyloft'));
    await act(async () => button(tree, 'Create and enter room').props.onPress());
    assert.equal(calls[0][2].theme,change?'skyloft':'library');
    assert.equal(calls[0][2].background,undefined);
    assert.equal(routes[0][1].resetBackground,change?true:undefined);
    await act(()=>tree.unmount());
  }
});

test('saved-theme replies from a previous account cannot change the active account’s form', async () => {
  let owner='first', finish;
  const { tree, Screen }=await mount({owner:()=>owner,savedRoomScene:async id => id==='first' ? new Promise(done=>{finish=done;}) : null});
  assert.equal(tree.root.findAllByType('ThemePicker').length,0);
  owner='second';
  await act(async()=>tree.update(React.createElement(Screen,{route:{},navigation:{}})));
  await act(async()=>finish({key:'royal',displayedKey:'royal',photo:true}));
  assert.equal(tree.root.findByType('ThemePicker').props.value,'peachfm');
  assert.ok(!tree.root.findByType('ThemePicker').props.savedPhoto);
  await act(()=>tree.unmount());
});

test('a failed theme read offers retry or an explicit replacement without silently replacing a photo', async () => {
  for (const replace of [false,true]) {
    let failed=true;
    const { tree }=await mount({savedRoomScene:async () => {
      if(failed) throw Error('unavailable');
      return {key:'jade',displayedKey:'jade',photo:true};
    }});
    await act(() => input(tree,'Room name').props.onChangeText('Upstairs'));
    assert.ok(button(tree,'Create and enter room').props.disabled);
    failed=false;
    await act(async () => button(tree,replace?'Replace saved background with Peach FM':'Retry room theme').props.onPress());
    const picker=tree.root.findByType('ThemePicker');
    assert.equal(picker.props.value,replace?'peachfm':'jade');
    assert.equal(!!picker.props.savedPhoto,!replace);
    assert.equal(button(tree,'Create and enter room').props.disabled,false);
    await act(()=>tree.unmount());
  }
});

test('invitation-only private rooms can keep their password empty; server validation errors retain the form for retry', async () => {
  const requests = [];
  let reject;
  const { tree, alerts, routes } = await mount({ roomAction: (...a) => {
    requests.push(a);
    return requests.length === 1 ? new Promise((_, r) => { reject = r; }) : Promise.resolve({ roomId: 'retried-room' });
  } });
  try {
    await act(() => {
      input(tree, 'Room name').props.onChangeText('Home');
      button(tree, 'Room options').props.onPress();
    });
    await act(() => toggle(tree, 'Private room').props.onValueChange(true));
    let pending;
    await act(() => {
      const submit = button(tree, 'Create and enter room').props.onPress;
      pending = submit(); void submit();
    });
    assert.equal(requests.length, 1);
    assert.equal(requests[0][2].private, true);
    assert.equal(requests[0][2].password, '');
    assert.equal(button(tree, 'Create and enter room').props.disabled, true);
    assert.equal(input(tree, 'Room name').props.editable, false);
    assert.equal(tree.root.findByType('ThemePicker').props.disabled, true);
    assert.equal(toggle(tree, 'Private room').props.disabled, true);
    await act(async () => { reject(Error('Room service is unavailable')); await pending; });
    assert.deepEqual(alerts, [['Room could not be created', 'Room service is unavailable']]);
    assert.deepEqual(routes, []);
    assert.equal(input(tree, 'Room name').props.value, 'Home');
    assert.equal(toggle(tree, 'Private room').props.value, true);
    assert.equal(button(tree, 'Create and enter room').props.disabled, false);
    await act(async () => button(tree, 'Create and enter room').props.onPress());
    assert.equal(requests.length, 2);
    assert.deepEqual(routes, [['Room', { roomId: 'retried-room', resetBackground: true }]]);
  } finally { await act(() => tree.unmount()); }
});

test('iOS uses keyboard padding and signed-out or empty-name submissions never call create', async () => {
  let calls = 0;
  const { tree } = await mount({ os: 'ios', signedIn: false, roomAction: async () => { calls++; } });
  try {
    assert.equal(tree.root.findByType('KeyboardAvoidingView').props.behavior, 'padding');
    await act(async () => button(tree, 'Create and enter room').props.onPress());
    await act(() => input(tree, 'Room name').props.onChangeText('Home'));
    await act(async () => button(tree, 'Create and enter room').props.onPress());
    assert.equal(calls, 0);
  } finally { await act(() => tree.unmount()); }
  const signedIn = await mount({ roomAction: async () => { calls++; } });
  try {
    await act(() => input(signedIn.tree, 'Room name').props.onChangeText('   '));
    await act(async () => button(signedIn.tree, 'Create and enter room').props.onPress());
    assert.equal(calls, 0);
  } finally { await act(() => signedIn.tree.unmount()); }
});

test('opening a signature scene is a draft and preserves a saved room picture if undone', async () => {
  for (const initialScene of ['pavilion','peachfm','slipstream']) {
    const requests = [];
    const { tree, routes } = await mount({
      initialScene,
      savedRoomScene: async () => ({key:'coast',displayedKey:'coast',photo:true}),
      roomAction: async (...args) => { requests.push(args); return {roomId:'existing'}; },
    });
    try {
      assert.equal(tree.root.findByType('ThemePicker').props.value,initialScene);
      assert.equal(requests.length,0);
      if (initialScene==='peachfm') {
        await act(async () => button(tree,'Keep saved background').props.onPress());
        assert.equal(tree.root.findByType('ThemePicker').props.savedPhoto,true);
      }
      await act(async () => input(tree,'Room name').props.onChangeText('The listening room'));
      await act(async () => button(tree,'Create and enter room').props.onPress());
      assert.equal(requests.length,1);
      assert.equal(requests[0][2].theme,initialScene==='peachfm' ? 'coast' : initialScene);
      assert.equal(routes[0][1].resetBackground,initialScene==='peachfm' ? undefined : true);
    } finally { await act(async () => tree.unmount()); }
  }
});
