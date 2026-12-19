const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { resolveEntrance } = require('../src/components/entranceCatalog');
const playback = require('../src/components/entrancePlayback');

global.IS_REACT_ACT_ENVIRONMENT = true;

const cast = [
  ['king', 'kings_arrival', 'King’s Arrival'],
  ['queen', 'queens_arrival', 'Queen’s Arrival'],
];

function load(relative, deps) {
  const file = path.resolve(__dirname, '../src', relative);
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  const result = {};
  new Function('require', 'exports', compiled.outputText)((key) => {
    if (key in deps) return deps[key];
    if (/\.(png|jpg)$/.test(key)) return path.resolve(path.dirname(file), key);
    if (key === 'react' || key === 'react/jsx-runtime') return require(key);
    throw new Error('Unmocked dependency ' + key);
  }, result);
  return result;
}

const rn = {
  Animated: { View: 'AnimatedView' },
  Image: 'Image', View: 'View', Text: 'Text',
  StyleSheet: { create: styles => styles, absoluteFill: {} },
};
const manifest = load('components/arrivalFilmAssets.ts', {
  './ArrivalFilm': { ArrivalFilm: 'Film' },
  './entrancePlayback': playback,
  '../cosmetics/useCosmeticPack': {
    useCosmeticPack(key) {
      const [lead] = cast.find(([, variant]) => key === 'film/' + variant);
      const uris = Array.from({length: 23}, (_, i) => 'file:///cache/' + lead + '-' + i + '.jpg');
      return { status: 'ready', uris, invalidate: assert.fail };
    },
  },
});
const sequence = load('components/AnimatedEntranceSequence.tsx', {
  'react-native': rn,
  './entrancePlayback': playback, './arrivalFilmAssets': manifest,
  './vehicleEntranceTextures': { VEHICLE_ART: {} },
  './vehicleEntranceMotion': require('../src/components/vehicleEntranceMotion'),
  './VehicleEntrance': {}, './MotorcycleEntrance': {}, './SovereignEntrance': {}, './EntranceAtmosphere': {},
});
const { RoomEntranceBanner } = load('room/RoomEntranceBanner.tsx', {
  'react-native': rn,
  '../components/entrancePlayback': playback,
  '../components/AnimatedEntranceSequence': sequence,
  '../components/classicEntranceSpecs': require('../src/components/classicEntranceSpecs'),
  '../components/NobilityArt': { NobilityCrest: 'Crest' },
  '../components/nobilityRanks': { nobilityRank: () => undefined },
  '../components/Avatar': { Avatar: 'Avatar' },
  '../components/AvatarFrame': {}, './ArrivalAccents': {}, './EntranceLandscape': {},
});

test('Royal names resolve by SKU even with swapped translations, and each variant mounts one film', async t => {
  let tree;
  t.after(() => act(() => tree?.unmount()));
  for (const [lead, variant, title] of cast) {
    const other = cast.find(entry => entry[1] !== variant);
    assert.equal(resolveEntrance('entrance_' + variant, other[2]), variant);
    assert.equal(resolveEntrance('opaque', title), variant);
    assert.equal(resolveEntrance('opaque', title.replace('’', "'")), variant);
    assert.equal(playback.hasArrivalFilm(variant), true);
    assert.equal(playback.isRoyalArrival(variant), true);
    const element = React.createElement(sequence.AnimatedEntranceSequence, { variant, cinematic: true });
    await act(() => { if (tree) tree.update(element); else tree = create(element); });
    const movie = tree.root.findByType('Film');
    assert.equal(movie.props.frames, 270);
    assert.equal(movie.props.durationMs, 9000);
    assert.equal(movie.props.sheets.length, 23);
    assert.ok(movie.props.sheets.every(src => path.basename(src.uri).startsWith(lead + '-')));
    assert.equal(tree.root.findAllByType('Image').length, 0);
  }
  assert.equal(playback.isRoyalArrival('royal_limo'), false);
  assert.equal(playback.isRoyalArrival('sovereign_crown'), false);
});

for (const [lead, variant, title] of cast) {
  test(title + ' reduced motion uses one seated still, no clock, and a single accessible name', async t => {
    let tree;
    t.after(() => act(() => tree?.unmount()));
    await act(() => {
      tree = create(React.createElement(RoomEntranceBanner, {
        variant, name: 'Mira', entranceName: title, reducedMotion: true,
      }));
    });
    const ribbon = tree.root.findByProps({ testID: 'room-arrival-identity' });
    assert.equal(ribbon.props.accessibilityLabel, 'Mira arrived · ' + title);
    assert.equal(tree.root.findAllByType('Film').length, 0);
    const image = tree.root.findByType('Image');
    assert.equal(path.basename(image.props.source), lead + '-preview.jpg');
    assert.equal(image.props.accessible, false);
    assert.ok(fs.existsSync(image.props.source));
    const style = image.props.style;
    assert.equal(style.width / style.height, 7/4);
    assert.equal(Math.abs(style.left), 0);
    assert.equal(style.top, -style.height / 2);
    // Keep room for the guest name and rank on the narrowest screens.
    await act(() => ribbon.props.onLayout({ nativeEvent: { layout: { width: 280, height: 76 } } }));
    assert.equal(tree.root.findAllByType('Image').length, 0);
    assert.equal(tree.root.findByType('Avatar').props.name, 'Mira');
  });
}

async function vehicleVisit(t, status) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pack = {
    status,
    uris: Array.from({length: 16}, (_, i) => 'file:///cache/car-' + i + '.png'),
    invalidate: assert.fail,
  };
  const assets = load('components/arrivalFilmAssets.ts', {
    './ArrivalFilm': { ArrivalFilm: 'Film' },
    './entrancePlayback': playback,
    '../cosmetics/useCosmeticPack': {
      useCosmeticPack(key) {
        assert.equal(key, 'film/red_sports_car');
        return { ...pack, uris: pack.status === 'ready' ? [...pack.uris] : null };
      },
    },
  });
  const { AnimatedEntranceSequence } = load('components/AnimatedEntranceSequence.tsx', {
    'react-native': rn,
    './entrancePlayback': playback, './arrivalFilmAssets': assets,
    './vehicleEntranceTextures': { VEHICLE_ART: {} },
    './vehicleEntranceMotion': require('../src/components/vehicleEntranceMotion'),
    './VehicleEntrance': { VehicleEntrance: 'LocalVehicle' },
    './MotorcycleEntrance': {}, './SovereignEntrance': {}, './EntranceAtmosphere': {},
  });
  const events = [];
  let tree;
  const render = () => React.createElement(AnimatedEntranceSequence, {
    variant: 'red_sports_car', cinematic: true,
    onStart: () => events.push('start'), onComplete: () => events.push('complete'),
  });
  await act(() => { tree = create(render()); });
  t.after(() => act(() => tree.unmount()));
  return {
    tree, events,
    tick: ms => act(() => t.mock.timers.tick(ms)),
    change: next => act(() => { pack.status = next; tree.update(render()); }),
  };
}

test('A fast cache lookup plays the full silent film with a stable sheet identity', async t => {
  const p = await vehicleVisit(t, 'loading');
  await p.tick(30);
  await p.change('ready');
  const film = p.tree.root.findByType('Film');
  assert.equal(film.props.durationMs, 7000);
  assert.equal(film.props.frames, 192);
  const sheets = film.props.sheets;
  assert.equal(sheets.length, 16);
  await p.tick(300);
  await p.change('ready');
  assert.equal(p.tree.root.findByType('Film').props.sheets, sheets);
  await act(() => film.props.onUnavailable());
  const local = p.tree.root.findByType('LocalVehicle');
  assert.deepEqual(p.events, []);
  await act(() => { local.props.onStart(); local.props.onComplete(); });
  assert.deepEqual(p.events, ['start', 'complete']);
});

for (const state of ['loading', 'fallback']) {
  test('A ' + state + ' pack uses the animated vehicle without a late film restart', async t => {
    const p = await vehicleVisit(t, state);
    if (state === 'loading') await p.tick(180);
    const local = p.tree.root.findByType('LocalVehicle');
    assert.equal(local.props.variant, 'red_sports_car');
    await act(() => local.props.onStart());
    await p.change('ready');
    assert.equal(p.tree.root.findAllByType('Film').length, 0);
    assert.equal(p.tree.root.findByType('LocalVehicle'), local);
    await act(() => local.props.onComplete());
    assert.deepEqual(p.events, ['start', 'complete']);
  });
}
