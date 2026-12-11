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
  assert.equal(entranceDurationMs('blossom_love'), ENTRANCE_DURATION_MS);
});
test('all seventeen variants point to distinct bundled 16-frame RGBA PNG atlases', () => {
  const player = readFileSync(path.join(__dirname, '../src/components/AnimatedEntranceSequence.tsx'), 'utf8');
  const entries = [...player.matchAll(/(\w+): \{ format: 'atlas', source: require\('([^']+)'\), columns: 4, rows: 4, frameCount: 16, fps: 24 \}/g)];
  assert.deepEqual(entries.map(x=>x[1]).sort(), ['celestial_sovereign','infernal_rider','private_jet','thunder_hypercar','dragon_rider','hypercar','royal_limo','star_cruiser','blossom_love','storm_titan','shadow_reaper','heavenly_pegasus','galaxy_portal','angelic_ascension','kings_arrival','phoenix_rebirth','royal_yacht'].sort());
  assert.equal(new Set(entries.map(x=>x[2])).size,17);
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

test('live passes visit each authored frame once, with a loop only at the preview boundary', () => {
  const { entranceDurationMs, entranceFrameAt } = require('../src/components/entrancePlayback');
  assert.equal(entranceDurationMs('blazing_motorcycle'), 2100);
  assert.equal(entranceDurationMs('hypercar'), 4200);
  assert.equal(entranceDurationMs('private_jet'), 4900);
  const duration = entranceDurationMs('hypercar');
  const frames = Array.from({ length: 16 }, (_, i) => entranceFrameAt((i + .5) * duration / 16, duration, 16));
  assert.deepEqual(frames, Array.from({ length: 16 }, (_, i) => i));
  assert.equal(entranceFrameAt(duration * 3, duration, 16), 15);
  assert.equal(entranceFrameAt(duration * 3, duration, 16, true), 0);
});
