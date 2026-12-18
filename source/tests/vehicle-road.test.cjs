const test = require('node:test');
const assert = require('node:assert/strict');
const { runtime } = require('./support/vehicle-entrance-runtime.cjs');
const {
  vehicleEntranceClip, vehicleStageSize, curvesFor, roadFor, rotorCurves, sample, exhaustPaths,
} = require('../src/components/vehicleEntranceMotion');

global.IS_REACT_ACT_ENVIRONMENT = true;

const variants = [
  'motorcycle', 'gilded_hypercar', 'motor_trike', 'flight_supercar', 'rosso_wings',
  'pearl_roadster', 'obsidian_supercar', 'gold_convertible', 'midnight_motorcycle',
];

test('road travel continues during tracking shots, with one continuous road through the Flight cuts', () => {
  for (const variant of variants) {
    const { shots } = vehicleEntranceClip(variant);
    const road = roadFor(shots[0]);
    assert.ok(road);
    for (const shot of shots) {
      assert.equal(roadFor(shot), road);
      const { angles, times } = rotorCurves(shot);
      assert.ok(angles.every((angle, i) => !i || shot.facing * (angle - angles[i - 1]) >= 0));
      if (variant !== 'rosso_wings') {
        const half = Math.floor(times.length / 2);
        assert.ok(Math.abs(angles[half + 1] - angles[half - 1]) > 1);
      }
    }
    assert.ok(road.outputRange.every((d, i, a) => !i || d >= a[i - 1]));
    if (variant !== 'rosso_wings') assert.ok(sample(road, .63) > sample(road, .38));
  }
});

test('nearest tyres settle on the pavement, leaving space for the shadow at each size', () => {
  for (const variant of variants) {
    const { shots, poster } = vehicleEntranceClip(variant);
    const shot = shots[poster];
    const [, y, z] = curvesFor(shot);
    for (const [w, h] of [[130, 74], [390, 194], [420, 240], [820, 460]]) {
      const { size, top } = vehicleStageSize(w, h, false, variant);
      for (const t of [.34, .48, .59, .66]) {
        const tyre = top + size * (.25 + sample(y, t) + (shot.floor[1] - 180) * sample(z, t) / 720);
        assert.ok(tyre > h * .75 && tyre < h * .86, variant + ' at ' + t);
        assert.ok(top + size * (.25 + sample(y, t) - sample(z, t) * .25) >= 0);
      }
    }
  }
});

test('parked Rosso has no moving pavement or burning exhaust while the windshield hides the far door', async () => {
  const shot = vehicleEntranceClip('rosso_wings').shots[0];
  const road = roadFor(shot);
  const position = sample(road, .267);
  for (let t = 267; t <= 819; t++) assert.equal(sample(road, t / 1000), position);
  for (const { times } of exhaustPaths(shot, vehicleStageSize(420, 240, false))) {
    assert.ok(times[2] <= .267 || times[0] >= .819);
  }

  const h = runtime();
  try {
    await h.mount({ variant: 'rosso_wings' });
    await h.load();
    const root = h.tree.root;
    const opacity = root.findByProps({ testID: 'vehicle-trail-fire' }).props.style.opacity.animationTrack;
    for (let t = 267; t <= 819; t++) assert.equal(sample(opacity, t / 1000), 0);
    const stack = root.findAllByType('AnimatedView').map(v => v.props.testID)
      .filter(id => ['vehicle-door-far', 'vehicle-body-open', 'vehicle-door-near'].includes(id));
    assert.deepEqual(stack, ['vehicle-door-far', 'vehicle-body-open', 'vehicle-door-near']);
  } finally { await h.close(); }
});

test('pavement is exclusive to moving room passes and does not create another clock', async () => {
  for (const [compact, reduced] of [[true, false], [false, true], [false, false]]) {
    const h = runtime({ reduced });
    try {
      await h.mount({ variant: 'midnight_motorcycle', compact });
      await h.load();
      assert.equal(h.tree.root.findAllByProps({ testID: 'vehicle-pavement' }).length, compact || reduced ? 0 : 1);
      assert.equal(h.motions.length, reduced ? 0 : 1);
    } finally { await h.close(); }
  }
});
