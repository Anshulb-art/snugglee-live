const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function runtime(useCosmeticPack = id => {
  assert.equal(id, null, 'picker screens should never download high-resolution scenes');
  return { uris: null };
}) {
  const cache = new Map();
  const native = {
    View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView',
    Modal: 'Modal', Image: 'Image', ImageBackground: 'ImageBackground',
    FlatList: ({ data, renderItem, keyExtractor, ...props }) => React.createElement('FlatList', props,
      data.map((item, index) => React.createElement(React.Fragment, { key: keyExtractor(item, index) }, renderItem({ item, index })))),
    ActivityIndicator: 'ActivityIndicator', Platform: { OS: 'ios', select: values => values.ios ?? values.default },
    StyleSheet: { create: value => value, absoluteFill: { position: 'absolute' }, absoluteFillObject: { position: 'absolute' }, hairlineWidth: 1 },
    useWindowDimensions: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
    Dimensions: { get: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }) },
  };
  const svg = new Proxy({ __esModule: true, default: 'Svg' }, { get: (target, key) => target[key] ?? String(key) });
  const mocks = {
    '../cosmetics/useCosmeticPack': { useCosmeticPack },
    'react-native': native,
    'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
    'react-native-svg': svg,
    'lucide-react-native': new Proxy({}, { get: (_, key) => String(key) }),
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }), SafeAreaView: 'SafeAreaView' },
  };
  function load(relative) {
    const filename = path.resolve(relative);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    new Function('module', 'exports', 'require', code)(module, module.exports, id => {
      if (Object.hasOwn(mocks, id)) return mocks[id];
      if (id.startsWith('.')) {
        const candidate = path.resolve(path.dirname(filename), id);
        if (/\.(?:png|jpe?g|webp)$/.test(candidate)) {
          assert.ok(fs.existsSync(candidate), `bundled room scene exists: ${id}`);
          return `asset:${candidate}`;
        }
        for (const suffix of ['', '.ts', '.tsx', '.js']) {
          if (fs.existsSync(candidate + suffix) && fs.statSync(candidate + suffix).isFile()) return load(candidate + suffix);
        }
      }
      return require(id);
    });
    return module.exports;
  }
  return {
    ...load('src/components/RoomThemePicker.tsx'),
    ...load('src/components/LiveRoomBackdrop.tsx'),
    ...load('src/room/roomThemes.ts'),
  };
}
const button = (tree, label) => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label);
const modal = tree => tree.root.findByType('Modal');
const text = tree => tree.root.findAllByType('Text').flatMap(node => node.children).filter(child => typeof child === 'string').join('|');
async function mount(r, props = {}) {
  let tree;
  await act(() => { tree = create(React.createElement(r.RoomThemePicker, { value: 'midnight', onChange() {}, ...props })); });
  return tree;
}
async function open(tree) {
  await act(() => button(tree, 'Choose room background').props.onPress());
}
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

test('every selectable room theme previews the same live backdrop component used by the room', async () => {
  const r = runtime(), tree = await mount(r);
  await open(tree);
  assert.equal(r.LIVE_THEMES.length, 24);
  assert.equal(r.ROOM_THEME_CHOICES.length, 29);
  for (const theme of r.ROOM_THEME_CHOICES) {
    const card = button(tree, theme.name);
    assert.ok(card, `${theme.name} is selectable by its accessible name`);
    assert.equal(card.props.accessibilityRole, 'radio');
    const previews = card.findAll(node => node.type === r.LiveRoomBackdrop || node.type === r.LiveRoomBackdrop.type);
    assert.ok(previews.length > 0, `${theme.name} previews the actual room artwork`);
    assert.ok(previews.some(preview => preview.props.themeKey === theme.key));
  }
  await act(() => tree.unmount());
});

test('successful background changes still close after React Strict Mode repeats the mount effect', async () => {
  const r = runtime(), changes = []; let tree;
  await act(() => {
    tree = create(React.createElement(React.StrictMode, null,
      React.createElement(r.RoomThemePicker, { value: 'midnight', onChange: key => { changes.push(key); } })));
  });
  await open(tree);
  await act(() => button(tree, 'Aurora').props.onPress());
  await act(async () => button(tree, 'Apply room background').props.onPress());
  assert.deepEqual(changes, ['aurora']);
  assert.equal(modal(tree).props.visible, false);
  await act(() => tree.unmount());
});

test('uploaded built-in backgrounds restore their theme for all viewers and unreadable URLs fall back to matching local artwork', async () => {
  const r = runtime(); let tree;
  const url = 'https://cdn.example.invalid/room-backgrounds/host/room/builtin-v1-ocean-550e8400-e29b-41d4-a716-446655440000.png?download=1';
  assert.equal(r.getRoomThemeKey('midnight', url), 'ocean');
  await act(() => { tree = create(React.createElement(r.LiveRoomBackdrop, { themeKey: 'midnight', backgroundUrl: url })); });
  assert.equal(tree.root.findByType('ImageBackground').props.source, r.getRoomSceneSource('ocean'));
  assert.equal(tree.root.findByType('ImageBackground').props.resizeMode, 'cover');
  const replacement = 'https://cdn.example.invalid/custom-room.png';
  await act(() => tree.update(React.createElement(r.LiveRoomBackdrop, { themeKey: 'ocean', backgroundUrl: replacement })));
  assert.deepEqual(tree.root.findByType('ImageBackground').props.source, { uri: replacement });
  await act(() => tree.root.findByType('ImageBackground').props.onError());
  assert.equal(tree.root.findByType('ImageBackground').props.source, r.getRoomSceneSource('ocean'));
  await act(() => tree.update(React.createElement(r.LiveRoomBackdrop, { themeKey: 'removed-theme' })));
  assert.equal(tree.root.findByType('ImageBackground').props.source, r.getRoomSceneSource('midnight'));
  await act(() => tree.unmount());
});

test('background selection is a draft until apply, and cancelling discards the draft', async () => {
  const r = runtime(), changes = [], tree = await mount(r, { onChange: key => changes.push(key) });
  await open(tree);
  await act(() => button(tree, 'Aurora').props.onPress());
  assert.deepEqual(changes, [], 'previewing a background does not update the live room');
  assert.equal(button(tree, 'Aurora').props.accessibilityState.checked, true);
  await act(() => modal(tree).props.onRequestClose());
  assert.equal(modal(tree).props.visible, false);
  await open(tree);
  assert.equal(button(tree, 'Snugglee Night').props.accessibilityState.checked, true);
  await act(() => button(tree, 'Aurora').props.onPress());
  await act(async () => button(tree, 'Apply room background').props.onPress());
  assert.deepEqual(changes, ['aurora']);
  assert.equal(modal(tree).props.visible, false);
  await act(() => tree.unmount());
});

test('a pending background commit blocks duplicate applies, another choice and dismissal until it succeeds', async () => {
  const r = runtime(), held = deferred(), changes = [];
  const tree = await mount(r, { onChange: key => { changes.push(key); return held.promise; } });
  await open(tree);
  await act(() => button(tree, 'Aurora').props.onPress());
  const apply = button(tree, 'Apply room background');
  await act(() => { void apply.props.onPress(); void apply.props.onPress(); });
  assert.deepEqual(changes, ['aurora']);
  assert.equal(button(tree, 'Apply room background').props.disabled, true);
  const other = button(tree, 'Velvet');
  assert.equal(other.props.disabled, true);
  await act(() => { other.props.onPress(); modal(tree).props.onRequestClose(); });
  assert.equal(button(tree, 'Aurora').props.accessibilityState.checked, true);
  assert.equal(modal(tree).props.visible, true);
  await act(async () => held.resolve());
  assert.equal(modal(tree).props.visible, false);
  await act(() => tree.unmount());
});

test('failed background commits keep the selected preview open with an error and allow a successful retry', async () => {
  const r = runtime(), changes = []; let failing = true;
  const tree = await mount(r, { onChange: async key => { changes.push(key); if (failing) throw Error('Room update denied'); } });
  await open(tree);
  await act(() => button(tree, 'Aurora').props.onPress());
  await act(async () => button(tree, 'Apply room background').props.onPress());
  assert.equal(modal(tree).props.visible, true);
  assert.match(text(tree), /Room update denied/);
  assert.equal(button(tree, 'Aurora').props.accessibilityState.checked, true);
  assert.equal(button(tree, 'Apply room background').props.disabled, false);
  failing = false;
  await act(async () => button(tree, 'Apply room background').props.onPress());
  assert.deepEqual(changes, ['aurora', 'aurora']);
  assert.equal(modal(tree).props.visible, false);
  await act(() => tree.unmount());
});

test('a disabled picker cannot open even if its stale native press handler is called', async () => {
  const r = runtime(), tree = await mount(r, { disabled: true });
  const choose = button(tree, 'Choose room background');
  assert.equal(choose.props.disabled, true);
  await act(() => choose.props.onPress());
  assert.equal(modal(tree).props.visible, false);
  await act(() => tree.unmount());
});

test('All collections cover 29 unique choices. Filters cannot apply an invisible selection and preview is private.',async()=>{
  const r=runtime(),changes=[],tree=await mount(r,{value:'phoenix',onChange:k=>changes.push(k)});
  await open(tree);
  assert.equal(new Set(Object.values(r.roomCollections).flat()).size,29);
  for(const name of r.roomStyles){
    await act(()=>button(tree,name+' collection').props.onPress());
    const visible=tree.root.findAllByType('Pressable').filter(b=>b.props.accessibilityRole==='radio');
    assert.equal(visible.length,name === 'Dreams' ? 6 : ['Music', 'Palace', 'Minimal'].includes(name) ? 5 : 4);
    for(const k of r.roomCollections[name]) assert.ok(button(tree,r.ROOM_THEME_CHOICES.find(t=>t.key===k).name));
  }
  assert.equal(button(tree,'Apply room background').props.disabled,true);
  await act(()=>button(tree,'Apply room background').props.onPress());
  await act(()=>button(tree,'Storybook collection').props.onPress());
  await act(()=>button(tree,'Honey Library').props.onPress());
  await act(()=>button(tree,'Preview room theme').props.onPress());
  assert.equal(tree.root.findByProps({testID:'room-theme-preview'}).findByType('ImageBackground').props.source,r.getRoomSceneSource('library'));
  await act(()=>modal(tree).props.onRequestClose());
  assert.equal(modal(tree).props.visible,true);
  assert.deepEqual(changes,[]);
  await act(async()=>button(tree,'Apply room background').props.onPress());
  assert.deepEqual(changes,['library']);
  await act(()=>tree.unmount());
});
test('Custom photos stay in the current host and room folder on the configured image server',()=>{
  const r=runtime();
  const base='https://storage.example',url=base+'/storage/v1/object/public/room-backgrounds/h/a/background-123.jpeg';
  const ok=raw=>r.isRoomPhoto(raw,'a','h',base);
  assert.equal(ok(url),true);
  for(const altered of [url.replace('storage.example','elsewhere.example'),url.replace('/h/a/','/h/b/'),url.replace('/h/a/','/g/a/'),url.replace('background','../background'),url.replace('jpeg','html')])assert.equal(ok(altered),false);
});
test('Cancelling the phone photo picker preserves the unsaved theme selection',async()=>{
 const r=runtime(),tree=await mount(r,{onCustom:async()=>false});
 await open(tree);
 await act(()=>button(tree,'Mixtape').props.onPress());
 await act(async()=>button(tree,'Choose your own room photo').props.onPress());
 await act(async()=>{});
 assert.equal(modal(tree).props.visible,true);
 assert.equal(button(tree,'Mixtape').props.accessibilityState.checked,true);
 await act(()=>tree.unmount());
});

test('Every host choice has its own composition, and artwork never overlays an uploaded photo', async()=>{
 const r=runtime(),scenes=new Set();let tree;
 for(const {key} of r.ROOM_THEME_CHOICES){
  const element=React.createElement(r.LiveRoomBackdrop,{themeKey:key});
  await act(()=>{if(!tree)tree=create(element);else tree.update(element);});
  const image=tree.root.findAllByType('ImageBackground')[0];
  const motif=tree.root.findAllByProps({testID:'room-motif-'+key})[0];
  const gradient=tree.root.findAllByProps({testID:'room-gradient-'+key})[0];
  assert.ok(image||gradient||motif);
  scenes.add([image?.props.source,motif?.props.testID,gradient?.props.testID].join('/'));
 }
 assert.equal(scenes.size,29);
 const url='https://cdn.example.invalid/custom.jpeg';
 await act(()=>tree.update(React.createElement(r.LiveRoomBackdrop,{themeKey:'moon',backgroundUrl:url})));
 assert.deepEqual(tree.root.findByType('ImageBackground').props.source,{uri:url});
 assert.equal(tree.root.findAllByProps({testID:'room-motif-moon'}).length,0);
 await act(()=>tree.unmount());
});

test('Sky Loft preview preserves the current photo until the host explicitly applies it',async()=>{
  const r=runtime(),changes=[];
  const tree=await mount(r,{roomId:'a',hostId:'h',value:'library',backgroundUrl:'https://cdn.example.invalid/p.jpg',onChange:k=>changes.push(k)});
  await open(tree);
  assert.equal(button(tree,'Apply room background').props.disabled,true);
  assert.equal(button(tree,'Sky Loft').props.accessibilityState.checked,false);
  await act(()=>button(tree,'Sky Loft').props.onPress());
  assert.match(text(tree),/replaces the room photo/);
  await act(()=>button(tree,'Preview room theme').props.onPress());
  const art=tree.root.findByProps({testID:'room-theme-preview'}).findByType('ImageBackground');
  assert.equal(art.props.source,r.getRoomSceneSource('skyloft'));
  await act(()=>button(tree,'Close background picker').props.onPress());
  assert.deepEqual(changes,[]);
  await open(tree);
  assert.equal(button(tree,'Sky Loft').props.accessibilityState.checked,false);
  await act(()=>button(tree,'Sky Loft').props.onPress());
  await act(async()=>button(tree,'Apply room background').props.onPress());
  assert.deepEqual(changes,['skyloft']);
  await act(()=>tree.unmount());
  const url='https://cdn.example.invalid/storage/v1/object/public/room-backgrounds/h/a/builtin-v1-skyloft-550e8400-e29b-41d4-a716-446655440000.jpg';
  const active=await mount(r,{value:'library',backgroundUrl:url,onChange:k=>changes.push(k)});
  await open(active);
  assert.ok(button(active,'Sky Loft').props.accessibilityState.checked);
  assert.ok(button(active,'Apply room background').props.disabled);
  await act(()=>button(active,'Apply room background').props.onPress());
  assert.deepEqual(changes,['skyloft']);
  await act(()=>active.unmount());
});

test('A creation draft can select Sky Loft as a local theme key without claiming a room upload',async()=>{
  const r=runtime(),changes=[];
  const tree=await mount(r,{onChange:k=>changes.push(k)});
  await open(tree);
  await act(()=>button(tree,'Sky Loft').props.onPress());
  assert.doesNotMatch(text(tree),/uploads the artwork/);
  assert.match(text(tree),/Use Sky Loft/);
  await act(async()=>button(tree,'Apply room background').props.onPress());
  assert.deepEqual(changes,['skyloft']);
  await act(()=>tree.unmount());
});

test('all PNG scene families have matching local previews and downloadable originals', () => {
  const r = runtime();
  const catalog = require('../src/cosmetics/packs.json');
  const packs = new Set();
  for (const { key } of r.ROOM_THEME_CHOICES) {
    const source = r.getRoomSceneSource(key);
    const id = r.getRoomScenePack(key);
    if (r.isJpegPreset(key)) {
      assert.equal(id, null);
      assert.match(source, /room-scenes\/[^/]+\.jpg$/);
    } else {
      assert.match(source, /room-previews\/[^/]+\.png$/);
      assert.equal(catalog[id].files.length, 1);
      assert.equal(catalog[id].files[0].path, 'room-scenes/' + path.basename(source));
      packs.add(id);
    }
  }
  assert.deepEqual([...packs].sort(), Object.keys(catalog).filter(id => id.startsWith('scene/')).sort());
});

test('only active room art requests HD, then recovers from missing or corrupt cached images', async () => {
  let requested, available = false, invalidations = 0, tree;
  const r = runtime(id => {
    requested = id;
    return {
      uris: available && id ? ['file:///cache/' + id + '.png'] : null,
      invalidate() { invalidations++; },
    };
  });
  const image = () => tree.root.findByType('ImageBackground').props;
  async function render(extra = {}) {
    const props = { roomId: 'room-1', themeKey: 'library', loadFullScene: true, ...extra };
    const element = React.createElement(r.LiveRoomBackdrop, props);
    await act(() => { if (tree) tree.update(element); else tree = create(element); });
  }
  await render();
  assert.equal(requested, 'scene/library');
  assert.equal(image().source, r.getRoomSceneSource('library'));
  available = true;
  await render({themeKey: 'moon'});
  assert.equal(requested, 'scene/moon-garden');
  assert.deepEqual(image().source, {uri: 'file:///cache/scene/moon-garden.png'});
  assert.equal(image().defaultSource, r.getRoomSceneSource('moon'));
  await act(() => image().onError());
  assert.equal(invalidations, 1);
  assert.equal(image().source, r.getRoomSceneSource('moon'));
  for (const props of [
    { preview: true }, { loadFullScene: false }, { roomId: undefined },
    { backgroundUrl: 'https://other.invalid/tracking.png', hostId: 'host-1' },
    ...['aurora','starlight','nebula','sunset','forest','desert','pavilion','peachfm','slipstream','skyloft','lantern']
      .map(themeKey => ({themeKey})),
  ]) {
    await render(props);
    assert.equal(requested, null, JSON.stringify(props));
  }
  await render({backgroundUrl: 'https://cdn.invalid/builtin-v1-ocean-123.png'});
  assert.equal(requested, 'scene/ocean-loft');
  assert.deepEqual(image().source, {uri: 'file:///cache/scene/ocean-loft.png'});
  await render({loadFullScene: false});
  assert.equal(image().source, r.getRoomSceneSource('library'));
  await act(() => tree.unmount());
});
