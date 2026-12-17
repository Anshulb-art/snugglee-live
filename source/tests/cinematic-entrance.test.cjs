const { test } = require('node:test');
const assert = require('node:assert/strict');
const { act } = require('react-test-renderer');
const { runtime } = require('./support/vehicle-entrance-runtime.cjs');
const { vehicleEntranceClip, curvesFor, sample, rotorCurves } = require('../src/components/vehicleEntranceMotion');
const { entranceDurationMs } = require('../src/components/entrancePlayback');
const { resolveEntrance } = require('../src/components/entranceCatalog');

global.IS_REACT_ACT_ENVIRONMENT = true;
const newEntrances = [
  'motor_trike', 'gilded_hypercar', 'flight_supercar', 'red_sports_car', 'rosso_wings',
  'obsidian_supercar', 'pearl_roadster', 'gold_convertible', 'midnight_motorcycle', 'motorcycle',
];

for (const variant of newEntrances) test(`${variant} plays one full motion scene when the equipped item is resolved`, async () => {
  const h = runtime();
  let starts = 0, completes = 0;
  try {
    const sku = variant === 'motorcycle' ? 'entrance_motorcycle' : 'entrance_classic_' + variant;
    assert.equal(resolveEntrance(sku), variant);
    await h.mount({ variant: resolveEntrance(sku), onStart: () => starts++, onComplete: () => completes++ });
    const clip = vehicleEntranceClip(variant);
    assert.equal(h.motions.length, 0);
    const images = h.images();
    const main = images.filter(img => img.props.onLoad);
    assert.ok(images.length > main.length, 'the shot also loads separate light trails and rotor layers');
    assert.equal(h.tree.root.findByProps({ testID: 'vehicle-entrance-scene' }).props.pointerEvents, 'none');
    await h.load(main.slice(0, -1));
    assert.equal(starts, 0, 'all essential art must load before the first room frame');
    await h.load(main.slice(-1));
    assert.equal(starts, 1);
    assert.equal(h.motions.length, 1);
    assert.equal(h.motions[0].config.useNativeDriver, true);
    assert.equal(h.motions[0].config.isInteraction, false);
    assert.equal(h.motions[0].config.duration, entranceDurationMs(variant));
    for (const shot of clip.shots) {
      const curves = curvesFor(shot);
      const start = shot.keys[0][0], span = shot.keys.at(-1)[0] - start;
      const from = start + span * .32, to = start + span * .66;
      const distance = Math.hypot(...curves.slice(0, 2).map(curve => sample(curve, to) - sample(curve, from)));
      assert.ok(distance > .032, `${shot.art} must keep travelling during its visible middle`);
      const scales = [0.12, .3, .5, .7, .9].map(p => sample(curves[2], start + span * p));
      assert.ok(Math.max(...scales) - Math.min(...scales) > .05,
        `${shot.art} should change depth rather than translate a flat fixed-size sticker`);
    }
    await h.finish(); await h.finish(); await h.time(12000);
    assert.equal(completes, 1);
    assert.equal(h.tree.toJSON(), null);
  } finally { await h.close(); }
});

test('Flight uses three camera angles of one car and loads only the side-view poster in reduced motion', async () => {
  const h = runtime({ reduced: true, width: 320 });
  try {
    await h.mount({ variant: 'flight_supercar', compact: true });
    const images = h.images();
    assert.equal(images.length, 1);
    assert.match(images[0].props.source, /flight-side\.png$/);
    await h.load();
    assert.equal(h.motions.length, 0);
    assert.equal(h.timers.size, 0);
    const samples = [.18, .37, .89];
    assert.deepEqual(vehicleEntranceClip('flight_supercar').shots.map(s => s.art), ['flight-front','flight-side','flight-rear']);
    vehicleEntranceClip('flight_supercar').shots.forEach((shot, i) => assert.equal(sample(curvesFor(shot)[4], samples[i]), 1));
  } finally { await h.close(); }
});

test('Rosso Wings opens two independent hinged doors and seals them before exit', async () => {
  const h = runtime();
  try {
    await h.mount({ variant: 'rosso_wings' });
    await h.load();
    const doors = ['near', 'far'].map(name => h.tree.root.findByProps({ testID: 'vehicle-door-' + name }));
    const rotate = doors.map(door => door.props.style[1].transform.find(t => t.rotateZ).rotateZ.animationTrack);
    assert.notEqual(rotate[0].outputRange[0], rotate[1].outputRange[0]);
    for (const { inputRange, outputRange } of rotate) {
      assert.ok(parseFloat(outputRange[0]) < -35);
      assert.equal(parseFloat(outputRange[inputRange.indexOf(.433)]), 0);
      assert.equal(outputRange[0], outputRange.at(-1));
    }
  } finally { await h.close(); }
});

test('failed scene art advances the queue exactly once without reporting a start', async () => {
  const h = runtime();
  let starts = 0, errors = 0, ends = 0;
  try {
    await h.mount({ variant: 'flight_supercar', onStart: () => starts++, onComplete: () => ends++, onError: () => errors++ });
    const failures = h.images().filter(image => image.props.onError).map(image => image.props.onError);
    await act(() => { failures[0](); failures[1](); });
    await h.time(9000);
    assert.equal(starts, 0); assert.equal(errors, 1); assert.equal(ends, 1);
  } finally { await h.close(); }
});

test('backgrounding a room arrival completes it while Shop animation can resume', async () => {
  for (const compact of [false, true]) {
    const h = runtime();
    let starts = 0, ends = 0;
    try {
      await h.mount({ variant: 'motor_trike', compact, onStart: () => starts++, onComplete: () => ends++ });
      await h.load();
      await h.notify('change', 'background');
      assert.ok(h.motions[0].stopped);
      await h.notify('change', 'active');
      assert.equal(starts, 1);
      assert.equal(ends, compact ? 0 : 1);
      assert.equal(h.motions.length, compact ? 2 : 1);
    } finally { await h.close(); }
    assert.equal(h.listeners.size, 0);
    assert.equal(h.timers.size, 0);
  }
});

test('each vehicle has its own full-length pass and only one visible body at every sampled instant', async () => {
  const durations = [6500,7500,8000,7000,8000,7000,7000,7000,6500,6500];
  for (const [index, variant] of newEntrances.entries()) {
    const h = runtime({ width: 355 });
    try {
      await h.mount({ variant }, 164);
      await h.load();
      assert.equal(h.motions[0].config.duration, durations[index]);
      assert.ok(h.images().every(image => !String(image.props.source).includes('flight-formation')));
      const visibility = vehicleEntranceClip(variant).shots.map(shot =>
        h.tree.root.findByProps({ testID: 'vehicle-shot-' + shot.art }).props.style[1].opacity.animationTrack);
      const samples = Array.from({length: 999}, (_, i) => (i + 1) / 1000);
      for (const cut of [.255, .724]) samples.push(cut - 1e-8, cut, cut + 1e-8);
      for (const t of samples) {
        const visible = visibility.filter(curve => sample(curve, t) > 0);
        assert.equal(visible.length, 1, variant + ' at ' + t);
      }
    } finally { await h.close(); }
  }
});

test('Rosso changes body once at each hinge transition and wheel rotation stops while doors are up', async () => {
  const h = runtime();
  try {
    await h.mount({ variant: 'rosso_wings' });
    await h.load();
    const [closed, cabin] = ['closed','open'].map(name =>
      h.tree.root.findByProps({ testID: 'vehicle-body-' + name }).props.style[1].opacity.animationTrack);
    for (let i = 0; i <= 1000; i++) {
      const t = i / 1000;
      assert.deepEqual([sample(closed,t), sample(cabin,t)], t > .267 && t <= .819 ? [0,1] : [1,0]);
    }
    const { times, angles, opacity } = rotorCurves(vehicleEntranceClip('rosso_wings').shots[0]);
    const parked = times.flatMap((time, i) => time >= .267 && time <= .819 ? [i] : []);
    assert.ok(parked.length > 4);
    assert.ok(parked.every(i => angles[i] === angles[parked[0]] && opacity[i] === 0));
    assert.ok(angles.at(-1) > angles[parked[0]]);
  } finally { await h.close(); }
});
