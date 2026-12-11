// Unit-space storyboards. Each key describes the camera-relative position,
// depth, bank and visibility of one shot. Artwork stays at its native aspect.
const { classicEntranceSpec } = require('./classicEntranceSpecs');

const ground = (art, facing, trail, tail, lamps, keys, options = {}) =>
  ({ art, facing, trail, tail, lamps, keys, ground: true, ...options });
const flight = [
  ground('flight-front', -1, 'ion', [611, 288], [[315, 180], [640, 177]], [
    [0, .01, -.15, .41, -3, 0], [.07, .009, -.1, .57, -2, 1],
    [.16, -.018, -.012, .82, 0, 1], [.245, -.061, .036, 1.05, 1, 1],
    [.28, -.11, .07, 1.15, 1, 0],
  ], { light: 'approach', floor: [410, 335], trailStrength: .48 }),
  ground('flight-side', -1, 'ion', [645, 288], [[206, 211]], [
    [.233, .36, .067, .91, 5, 0], [.28, .14, .016, 1.01, 1, 1],
    [.36, .04, -.002, 1.025, -.6, 1], [.46, -.032, -.024, .998, -1, 1],
    [.54, -.18, -.061, .94, -2, 1], [.58, -.36, -.084, .86, -4, 0],
  ], { light: 'drift', floor: [381, 328], trailStrength: 1 }),
  ground('flight-rear', 1, 'ion', [169, 235], [[108, 162], [337, 185]], [
    [.531, -.22, .09, 1.13, -3, 0], [.57, -.05, .05, 1.04, -2, 1],
    [.64, .092, -.024, .82, 0, 1], [.73, .204, -.086, .5, 2, 1],
    [.799, .34, -.146, .27, 4, 0],
  ], { light: 'retreat', floor: [336, 329], tailLights: true, trailStrength: .76 }),
  { art: 'flight-formation', facing: 1, trail: 'ion', tail: [360, 239], lamps: [[252, 159], [467, 161]],
    light: 'flyover', ground: false, keys: [
      [.708, -.052, -.201, .20, -6, 0], [.762, -.031, -.145, .34, -4, 1],
      [.86, .011, -.064, .65, -1, 1], [.935, .049, .026, 1.03, 3, 1],
      [.975, .119, .165, 1.21, 7, .87], [1, .215, .269, 1.31, 9, 0],
    ] },
];

// Pass the centre with momentum: no identical centre hold followed by a jump.
// The photographed front of each vehicle determines its direction of travel.
const clips = Object.freeze({
  motor_trike: { poster: 0, shots: [ground('motor-trike', -1, 'fire', [608, 248], [[210, 97]], [
    [0, .95, .09, .77, 6, 0], [.09, .48, .061, .89, 4, .92], [.22, .105, .029, .99, 1.6, 1],
    [.36, .039, -.006, 1.025, -1.2, 1], [.58, -.019, .005, 1.047, .1, 1],
    [.73, -.116, -.013, 1.016, -1.6, 1], [.91, -.58, -.063, .90, -5, .88], [1, -1.03, -.09, .81, -7, 0],
  ], { floor: [354, 332], trailStrength: 1, light: 'surge' })] },
  gilded_hypercar: { poster: 0, shots: [ground('gilded-hypercar', -1, 'gold', [672, 276], [[288, 200], [54, 195]], [
    [0, .92, -.102, .7, 4, 0], [.08, .55, -.071, .81, 3, 1], [.23, .12, -.019, .97, 1, 1],
    [.37, .047, .004, 1.011, -.6, 1], [.58, -.003, .013, 1.03, 0, 1],
    [.74, -.059, .015, 1.013, -.4, 1], [.89, -.34, .006, .98, -2, 1], [1, -1.04, -.049, .85, -3.5, 0],
  ], { floor: [372, 335], trailStrength: 1, light: 'gold' })] },
  flight_supercar: { poster: 1, shots: flight },
  red_sports_car: { poster: 0, shots: [ground('red-sports-car', 1, 'fire', [53, 268], [[492, 207]], [
    [0, -1.02, .075, .78, -5, 0], [.105, -.48, .025, .9, -3, 1], [.24, -.142, -.023, 1, 2.5, 1],
    [.4, -.036, .012, 1.029, .6, 1], [.59, .026, .021, 1.032, -1.1, 1],
    [.76, .173, -.013, 1.015, .5, 1], [.92, .68, -.066, .92, 3, .9], [1, 1.06, -.087, .83, 4.5, 0],
  ], { floor: [378, 331], trailStrength: .78, light: 'drift' })] },
  rosso_wings: { poster: 0, shots: [ground('rosso-wings', 1, 'fire', [148, 270], [[445, 240]], [
    [0, -.89, .083, .72, -4, 0], [.10, -.4, .022, .89, -1, .97], [.24, -.098, -.009, 1.02, .7, 1],
    [.38, -.027, .006, 1.07, -.5, 1], [.61, .018, -.002, 1.095, .55, 1],
    [.75, .072, -.011, 1.05, 1, 1], [.91, .51, -.054, .91, 3, .88], [1, .98, -.073, .83, 4, 0],
  ], { floor: [362, 333], light: 'doors', trailStrength: .78 })] },
  obsidian_supercar: { poster: 0, shots: [ground('obsidian-supercar', 1, 'ion', [55, 248], [[493, 222], [664, 207]], [
    [0, -.94, -.006, .75, -3.5, 0], [.085, -.54, -.027, .89, -2, 1], [.19, -.151, -.018, 1.012, 1, 1],
    [.32, -.046, .002, 1.049, .5, 1], [.59, .025, .013, 1.02, -.65, 1],
    [.73, .081, -.012, 1.028, .55, 1], [.91, .64, -.067, .88, 3.8, .86], [1, 1.02, -.087, .81, 5, 0],
  ], { floor: [379, 331], light: 'pulse', trailStrength: 1 })] },
  pearl_roadster: { poster: 0, shots: [ground('pearl-roadster', 1, 'vapor', [53, 260], [[492, 191], [653, 177]], [
    [0, -.86, .09, .77, -3.3, 0], [.14, -.41, .063, .88, -1.8, 1], [.26, -.123, .031, .98, -.6, 1],
    [.43, -.028, .013, 1.013, .55, 1], [.64, .041, .009, 1.035, .05, 1],
    [.79, .201, -.004, .999, 1.4, 1], [.925, .631, -.042, .92, 2.3, .89], [1, .96, -.069, .88, 3, 0],
  ], { floor: [383, 331], light: 'coast', trailStrength: .9 })] },
  gold_convertible: { poster: 0, shots: [ground('gold-convertible', -1, 'gold', [664, 242], [[264, 172], [41, 183]], [
    [0, .89, .054, .79, 4, 0], [.12, .47, .036, .89, 2, 1], [.26, .124, .005, .99, -.8, 1],
    [.42, .036, .008, 1.018, .5, 1], [.63, -.028, .019, 1.045, -.55, 1],
    [.78, -.19, -.004, 1.006, -1, 1], [.925, -.63, -.037, .921, -2.6, .89], [1, -1.02, -.067, .86, -4, 0],
  ], { floor: [376, 331], light: 'gold', trailStrength: .68 })] },
  midnight_motorcycle: { poster: 0, shots: [ground('midnight-motorcycle', -1, 'ion', [586, 267], [[229, 82]], [
    [0, .91, .112, .75, 8, 0], [.10, .43, .069, .89, 5, 1], [.24, .098, .004, 1.012, -3.6, 1],
    [.37, .034, -.013, 1.035, -1, 1], [.61, -.024, -.001, 1.05, .9, 1],
    [.76, -.154, -.021, 1.018, -2, 1], [.91, -.56, -.064, .903, -5.8, .9], [1, -.99, -.085, .83, -8, 0],
  ], { floor: [356, 333], light: 'pulse', trailStrength: .92 })] },
  motorcycle: { poster: 0, shots: [ground('street-motorcycle', 1, 'vapor', [172, 243], [[538, 111]], [
    [0, -.89, .093, .78, -7, 0], [.105, -.55, .071, .85, -4, 1], [.24, -.147, .018, 1.005, 2, 1],
    [.38, -.044, -.005, 1.036, -.7, 1], [.63, .027, .007, 1.044, -.28, 1],
    [.76, .123, -.013, 1.02, 2, 1], [.91, .584, -.06, .92, 5.5, .86], [1, 1.01, -.083, .82, 7, 0],
  ], { floor: [359, 339], light: 'surge', trailStrength: .62 })] },
});

function vehicleEntranceClip(variant) {
  return Object.hasOwn(clips, variant) ? clips[variant] : undefined;
}

// A monotone cubic fit gives smooth velocity through the manually timed keys
// without overshoot. Sample it once for React Native's linear native driver.
function spline(keys, channel, steps = 5) {
  const slopes = keys.slice(1).map((key, i) => (key[channel] - keys[i][channel]) / (key[0] - keys[i][0]));
  const tangents = keys.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === slopes.length) return slopes[i - 1];
    const a = slopes[i - 1], b = slopes[i];
    return a * b > 0 ? 2 * a * b / (a + b) : 0;
  });
  const inputRange = [], outputRange = [];
  for (let i = 0; i < slopes.length; i++) {
    const a = keys[i], b = keys[i + 1], interval = b[0] - a[0];
    for (let j = 0; j < steps; j++) {
      const t = j / steps, t2 = t * t, t3 = t2 * t;
      const v = (2 * t3 - 3 * t2 + 1) * a[channel] + (t3 - 2 * t2 + t) * interval * tangents[i]
        + (-2 * t3 + 3 * t2) * b[channel] + (t3 - t2) * interval * tangents[i + 1];
      inputRange.push(a[0] + t * interval);
      outputRange.push(Math.min(Math.max(a[channel], b[channel]), Math.max(Math.min(a[channel], b[channel]), v)));
    }
  }
  inputRange.push(keys.at(-1)[0]); outputRange.push(keys.at(-1)[channel]);
  return { inputRange, outputRange, extrapolate: 'clamp' };
}

const curvesFor = shot => [1, 2, 3, 4, 5].map(i => spline(shot.keys, i));
const sample = (curve, p) => {
  const { inputRange: times, outputRange: values } = curve;
  if (p <= times[0]) return values[0];
  const i = times.findIndex(time => time >= p);
  if (i < 1) return values.at(-1);
  return values[i - 1] + (values[i] - values[i - 1]) * (p - times[i - 1]) / (times[i] - times[i - 1]);
};

function vehicleStageSize(width, height, compact) {
  const w = Math.max(1, width), h = Math.max(1, height);
  const size = Math.max(1, Math.min(w * .879, Math.max(1, (h - 22) * 1.78), compact ? 315 : 480));
  return { width: w, height: h, size, top: (h - size / 2) * .5 + (compact ? 0 : Math.min(10, h * .036)) };
}

// Tiny bounded emitter: exhaust stays in room space after release, rather than
// sliding across the room attached to the body. Hot particles drift upward.
function exhaustPaths(shot, stage) {
  const [x, y, zoom] = curvesFor(shot);
  const [start] = shot.keys[0], [end] = shot.keys.at(-1);
  const count = shot.ground ? (shot.light === 'approach' || shot.light === 'retreat' ? 4 : 9) : 5;
  const [tx, ty] = shot.tail;
  const { width, size, top } = stage;
  return Array.from({ length: count }, (_, i) => {
    const burst = i % 3 === 0 ? .72 : i % 3 === 1 ? .16 : .38;
    const birth = start + (end - start) * (burst + ((i * 13) % 7) * .015);
    const death = Math.min(end, birth + (end - start) * (.24 + (i % 4) * .038));
    const z = sample(zoom, birth);
    const origin = [
      width / 2 + width * sample(x, birth) + (tx / 720 - .5) * size * z,
      top + size / 4 + size * sample(y, birth) + (ty / 720 - .25) * size * z,
    ];
    return {
      times: [birth, birth + (death - birth) * .16, death],
      origin,
      drift: [(-shot.facing * (.19 + (i % 5) * .031)) * size, -(i % 4 + 1) * size * .036],
      size: (i % 3 === 0 ? .017 : .009) * size,
      alpha: shot.ground ? .85 - (i % 3) * .12 : .54,
    };
  });
}

// Decelerating spokes share the same playback clock. Fade rotor overlays out
// when slowed so the original wheel surface and brake details resolve cleanly.
function rotorCurves(shot) {
  const start = shot.keys[0][0], end = shot.keys.at(-1)[0];
  const times = [0, .17, .34, .58, .75, 1].map(p => start + (end - start) * p);
  return { times, angles: [0, 265, 382, 418, 463, 819].map(angle => angle * shot.facing),
    opacity: shot.light === 'doors' ? [0, .84, .15, 0, .35, .86] : [0, .88, .66, .42, .79, .92] };
}

function stageBeats(variant) {
  if (variant === 'flight_supercar') return [[.228, .274], [.526, .57], [.75, .812]];
  if (variant === 'rosso_wings') return [[.27, .43], [.73, .86]];
  const color = classicEntranceSpec(variant)?.light;
  return color === 'gilded' ? [[.15, .32], [.72, .92]] : [[.08, .25], [.73, .89]];
}

exports.vehicleEntranceClip = vehicleEntranceClip;
exports.vehicleStageSize = vehicleStageSize;
exports.curvesFor = curvesFor;
exports.sample = sample;
exports.exhaustPaths = exhaustPaths;
exports.rotorCurves = rotorCurves;
exports.stageBeats = stageBeats;
