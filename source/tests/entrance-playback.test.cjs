const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { ENTRANCE_DURATION_MS, frameAt } = require('../src/components/entrancePlayback');
test('24 fps atlas advances, wraps, and recovers after dropped frames', () => {
  assert.equal(frameAt(0, 24, 16), 0);
  assert.equal(frameAt(42, 24, 16), 1);
  assert.equal(frameAt(625, 24, 16), 15);
  assert.equal(frameAt(667, 24, 16), 0);
  assert.equal(frameAt(2000, 24, 16), 0);
  assert.equal(frameAt(4200, 24, 16), 4);
});
test('optional legacy frame-list adapter still supports six-frame loops', () => {
  assert.equal(frameAt(417, 12, 6), 5);
  assert.equal(frameAt(500, 12, 6), 0);
  assert.equal(frameAt(1000, 12, 6), 0);
});
test('untailored entrances retain the original four-second playback duration', () => {
  const { entranceDurationMs } = require('../src/components/entrancePlayback');
  assert.equal(ENTRANCE_DURATION_MS, 4000);
  assert.equal(entranceDurationMs('sovereign_gate'), ENTRANCE_DURATION_MS);
  assert.equal(entranceDurationMs('unknown'), ENTRANCE_DURATION_MS);
});
test('the sixteen illustrated sprite variants retain distinct 16-frame RGBA PNG atlases', () => {
  const player = readFileSync(path.join(__dirname, '../src/components/AnimatedEntranceSequence.tsx'), 'utf8');
  const entries = [...player.matchAll(/(\w+): \{ format: 'atlas', source: require\('([^']+)'\), columns: 4, rows: 4, frameCount: 16, fps: 24 \}/g)];
  assert.deepEqual(entries.map(x=>x[1]).sort(), ['celestial_sovereign','infernal_rider','private_jet','thunder_hypercar','dragon_rider','hypercar','royal_limo','star_cruiser','blossom_love','storm_titan','shadow_reaper','heavenly_pegasus','galaxy_portal','angelic_ascension','phoenix_rebirth','royal_yacht'].sort());
  assert.equal(new Set(entries.map(x=>x[2])).size,16);
  for (const [, variant, relative] of entries) {
    const png = readFileSync(path.resolve(__dirname, '../src/components', relative));
    assert.equal(png.subarray(1,4).toString(), 'PNG', variant);
    assert.equal(png.readUInt8(25), 6, `${variant}: RGBA color type`);
    assert.ok(png.readUInt32BE(16) >= 1024, variant);
    assert.equal(png.readUInt32BE(16),png.readUInt32BE(20),`${variant}: square atlas`);
  }
});
test('no entrance is routed to the old opaque vector scene', () => {
  const router = readFileSync(path.join(__dirname, '../src/components/PremiumMotion.tsx'), 'utf8');
  assert.doesNotMatch(router,/VehicleEntranceEffect|from '\.\/EntranceVehicles'/);
  assert.match(router,/return <AnimatedEntranceSequence variant=\{variant\}/);
});
test('frame updates remain local and cleanup cancels playback', () => {
  const player = readFileSync(path.join(__dirname, '../src/components/AnimatedEntranceSequence.tsx'), 'utf8');
  assert.match(player,/cancelAnimationFrame\(raf\); motion.stop\(\)/);
  assert.match(player,/if \(next !== last\)/);
  assert.match(player,/imageLoaded\(0\)/);
  assert.match(player,/fadeDuration=\{0\}/);
});
test('invalid timing is safe', () => {
  for (const args of [[-1,24,16], [NaN,24,16], [1,0,16], [1,24,0], [1,Infinity,16]]) assert.equal(frameAt(...args),0);
});
test('room overlay remains absolute and non-interactive, outside ScrollView', () => {
  const room = readFileSync(path.join(__dirname, '../src/screens/RoomScreen.tsx'), 'utf8');
  assert.match(room, /entranceTakeover: \{ \.\.\.StyleSheet.absoluteFill,/);
  assert.match(room, /<View pointerEvents="none" style=\{\[s.entranceTakeover, \{ elevation: 100 \}\]\}/);
  assert.ok(room.indexOf('style={[s.entranceTakeover') < room.indexOf('<ScrollView ref={chatScroll}'));
  assert.doesNotMatch(room, /LayoutAnimation|scrollTo\(/);
});

test('standard passes visit each authored frame once, with a loop only at the preview boundary', () => {
  const { entranceDurationMs, entranceFrameAt } = require('../src/components/entrancePlayback');
  assert.equal(entranceDurationMs('blazing_motorcycle'), 8000);
  assert.equal(entranceDurationMs('hypercar'), 8000);
  assert.equal(entranceDurationMs('private_jet'), 6500);
  const duration = entranceDurationMs('hypercar');
  const frames = Array.from({ length: 16 }, (_, i) => entranceFrameAt((i + .5) * duration / 16, duration, 16));
  assert.deepEqual(frames, Array.from({ length: 16 }, (_, i) => i));
  assert.equal(entranceFrameAt(duration * 3, duration, 16), 15);
  assert.equal(entranceFrameAt(duration * 3, duration, 16, true), 0);
});

test('cinematic timing covers every bundled atlas and retains the original compact atlas cadence', () => {
  const { entranceDurationMs, atlasPreviewDurationMs } = require('../src/components/entrancePlayback');
  const player = readFileSync(path.join(__dirname, '../src/components/AnimatedEntranceSequence.tsx'), 'utf8');
  const entries = [...player.matchAll(/(\w+): \{ format: 'atlas',/g)].map(match => match[1]);
  const extended = ['phoenix_rebirth','dragon_rider','thunder_hypercar','galaxy_portal','blossom_love'];
  assert.equal(entries.length, 18);
  for (const variant of entries) {
    assert.equal(entranceDurationMs(variant), ["kings_arrival","queens_arrival"].includes(variant) ? 9000 : variant === "hypercar" || extended.includes(variant) ? 8000 : 6500, variant);
  }
  assert.equal(entranceDurationMs('gilded_hypercar'), 7500);
  assert.equal(entranceDurationMs('blazing_motorcycle'), 8000);
  assert.equal(atlasPreviewDurationMs('phoenix_rebirth'), 4000);
  assert.equal(atlasPreviewDurationMs('private_jet'), 4900);
});

test('wingbeats use the individual drawings at speed while transformations reveal only once', () => {
  const { cinematicFrameAt } = require('../src/components/entrancePlayback');
  for (const [variant, fps] of [['phoenix_rebirth', 12], ['dragon_rider', 16]]) {
    for (let frame = 0; frame < 8 * fps; frame++) {
      const elapsed = (frame + .5) * 1000 / fps;
      assert.equal(cinematicFrameAt(variant, elapsed, 8000, 16), frame % 16);
    }
    assert.equal(cinematicFrameAt(variant, 8010, 8000, 16), 15);
    assert.equal(cinematicFrameAt(variant, 8010, 8000, 16, true), 0);
  }
  for (const variant of ['celestial_sovereign','shadow_reaper']) {
    const indices = Array.from({length: 100}, (_, i) => cinematicFrameAt(variant, i * 65, 6500, 16));
    assert.deepEqual([...new Set(indices)], Array.from({length: 16}, (_, i) => i));
    assert.ok(indices.every((value, i) => !i || value >= indices[i - 1]));
  }
});

test('every rotating hero stays fully in shot throughout its pose on short and narrow stages', () => {
  const { cinematicMotion, entranceContentRect } = require('../src/components/entrancePlayback');
  const player = readFileSync(path.join(__dirname, '../src/components/AnimatedEntranceSequence.tsx'), 'utf8');
  for (const [, variant] of player.matchAll(/(\w+): \{ format: 'atlas',/g)) {
    const ratio = 1 / entranceContentRect(variant).height;
    for (const [w, h] of [[360,173], [222,184], [624,125]]) {
      const plan = cinematicMotion(variant, w, h, ratio);
      assert.equal(plan.inputRange[0], 0);
      assert.equal(plan.inputRange.at(-1), 1);
      assert.ok(plan.inputRange.every((t, i) => !i || t > plan.inputRange[i - 1]));
      plan.inputRange.forEach((time, i) => {
        if (time < .18 || time > .82) return;
        const angle = parseFloat(plan.roll[i]) * Math.PI / 180;
        const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
        const x = Math.abs(plan.x[i]) + plan.scale[i] * (plan.frameWidth * c + plan.frameHeight * s) / 2;
        const y = Math.abs(plan.y[i]) + plan.scale[i] * (plan.frameHeight * c + plan.frameWidth * s) / 2;
        assert.ok(x <= w / 2 + 1e-6 && y <= h / 2 + 1e-6, variant + ' at ' + time);
      });
    }
  }
  const phoenix = cinematicMotion('phoenix_rebirth', 360, 173, 1);
  assert.ok(Math.max(...phoenix.x.map(Math.abs)) < 6);
  assert.ok(phoenix.y[0] > 40 && phoenix.y.at(-1) < -100);
  const car = cinematicMotion('hypercar', 360, 173, 2);
  assert.ok(car.x[0] < -250 && car.x.at(-1) > 360);
  assert.ok(car.inputRange.every((t, i) => t < .23 || t > .75 || Math.abs(car.x[i]) < 8));
});
