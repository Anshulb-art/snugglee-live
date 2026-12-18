const { test } = require('node:test');
const assert = require('node:assert/strict');
const { act } = require('react-test-renderer');
const { runtime } = require('./support/vehicle-entrance-runtime.cjs');
const {
  vehicleEntranceClip, vehicleStageSize, curvesFor, exhaustPaths, rotorCurves, doorLift, sample,
} = require('../src/components/vehicleEntranceMotion');

global.IS_REACT_ACT_ENVIRONMENT = true;

test('Flight cuts stay on the same road, heading and screen position', () => {
  const { shots } = vehicleEntranceClip('flight_supercar');
  // Widths of the visible vehicles on the 720-pixel artwork, excluding padding.
  const widths = [668, 683, 588];
  const stage = vehicleStageSize(390, 180, false);
  let previous;
  for (const [i, shot] of shots.entries()) {
    const [x] = curvesFor(shot);
    assert.equal(shot.facing * (shot.mirror ? -1 : 1), 1);
    assert.ok(x.outputRange.every((p, index, all) => !index || p >= all[index - 1]));
    const anchor = ([, u, v, scale]) => ({
      x: stage.width * u,
      ground: stage.size * (v + (shot.floor[1] - 180) * scale / 720),
      span: stage.size * widths[i] * scale / 720,
    });
    const first = anchor(shot.keys[0]);
    if (previous) {
      assert.equal(first.x, previous.x);
      assert.ok(Math.abs(first.ground - previous.ground) < 1);
      assert.ok(Math.abs(first.span - previous.span) < 4);
    }
    previous = anchor(shot.keys.at(-1));
    for (const spark of exhaustPaths(shot, stage)) {
      const centre = stage.width * (.5 + sample(x, spark.times[0]));
      assert.ok(spark.origin[0] < centre && spark.drift[0] < 0);
    }
  }
});

test('Rosso hinges ease into the stops and the rotors brake before the doors rise', () => {
  for (const door of ['far', 'near']) {
    const curve = doorLift(door);
    assert.ok(curve.outputRange.every(x => x >= 0 && x <= 1));
    assert.equal(sample(curve, .267), 0);
    assert.equal(sample(curve, .433), 1);
    assert.equal(sample(curve, .644), 1);
    assert.equal(sample(curve, .819), 0);
    assert.ok(sample(curve, .277) < .04);
    assert.ok(sample(curve, .423) > .98);
  }
  const { times, angles, opacity } = rotorCurves(vehicleEntranceClip('rosso_wings').shots[0]);
  const brake = times.indexOf(.267), accelerate = times.indexOf(.819);
  assert.ok(brake > 1 && accelerate > brake);
  assert.equal(angles[brake], angles[accelerate]);
  assert.ok(opacity[brake - 1] > 0 && opacity[brake - 1] < .25);
  assert.ok(opacity[accelerate + 1] > 0 && opacity[accelerate + 1] < .25);
});

test('changing the stage width updates the artwork without restarting the native clock', async () => {
  const h = runtime();
  try {
    await h.mount({ variant: 'flight_supercar' });
    await h.load();
    const plate = () => h.tree.root.findByProps({ testID: 'vehicle-shot-flight-side' }).props.style;
    const original = plate()[0].width;
    const view = h.tree.root.findAllByType('View').find(node => node.props.onLayout);
    await act(() => view.props.onLayout({ nativeEvent: { layout: { width: 130, height: 74 } } }));
    assert.ok(plate()[0].width < original);
    assert.ok(plate()[1].transform.some(t => t.scaleX === -1));
    assert.equal(h.motions.length, 1);
    assert.equal(h.motions[0].config.useNativeDriver, true);
    assert.equal(h.motions[0].stopped, undefined);
  } finally { await h.close(); }
});
