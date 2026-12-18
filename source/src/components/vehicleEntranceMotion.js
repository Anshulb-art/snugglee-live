// Unit-space storyboards. Each key describes the camera-relative position,
// depth, bank and visibility of one shot. Artwork stays at its native aspect.
const { classicEntranceSpec } = require('./classicEntranceSpecs');

const ground = (art, facing, trail, tail, lamps, keys, options = {}) =>
  ({ art, facing, trail, tail, lamps, keys, ground: true, ...options });
// The side illustration faces the opposite way to the front and rear.
// Mirror that plate with all of its lights and wheels. At each cut, match
// screen position, visible body width and tyre contact with the road.
const flight = [
  ground('flight-front', 1, 'ion', [74, 257], [[291, 178], [654, 173]], [
    [0, -.197, -.107, .3, -1.6, 0], [.044, -.138, -.081, .55, -.8, 1],
    [.122, -.087, -.034, .79, -.4, 1], [.205, -.047, -.012, .94, 0, 1],
    [.255, -.035, .004, 1.015, .35, 1],
  ], { light: 'approach', floor: [410, 335], trailStrength: .31 }),
  ground('flight-side', -1, 'ion', [645, 288], [[192, 221]], [
    [.255, -.035, .018, .993, .35, 1], [.319, -.026, .012, 1.012, -.4, 1],
    [.411, -.014, .009, 1.037, 0, 1], [.534, .018, .006, 1.073, 0, 1],
    [.622, .026, .008, 1.045, -.2, 1], [.69, .038, .01, .99, -.4, 1],
    [.724, .048, .009, .91, -.8, 1],
  ], { mirror: true, light: 'drift', floor: [381, 328], trailStrength: .78 }),
  ground('flight-rear', 1, 'ion', [169, 235], [[100, 163], [357, 188]], [
    [.724, .048, -.02, 1.045, -.8, 1], [.792, .068, -.025, .969, -.3, 1],
    [.86, .108, -.037, .865, .4, 1], [.924, .183, -.063, .621, .9, 1],
    [.973, .309, -.103, .34, 1.6, .76], [1, .419, -.124, .19, 2, 0],
  ], { light: 'retreat', floor: [336, 329], tailLights: true, trailStrength: .58 }),
];

// Pass the centre with momentum: no identical centre hold followed by a jump.
// The photographed front of each vehicle determines its direction of travel.
const clips = Object.freeze({
  motor_trike: { poster: 0, shots: [ground('motor-trike', -1, 'fire', [608, 248], [[215, 96]], [
    [0, .94, -.05, .69, 2, 0], [.063, .544, -.022, .81, .7, .99], [.185, .129, .003, .982, -.3, 1],
    [.286, .061, .003, 1.038, -1.6, 1], [.414, .034, .004, 1.02, .25, 1],
    [.612, -.015, -.002, 1.064, -.12, 1], [.756, -.119, .001, 1.023, -.6, 1],
    [.92, -.633, .021, 1.05, -.9, 1], [1, -1.058, .026, 1.093, -.7, 0],
  ], { floor: [354, 332], trailStrength: 1, light: 'surge' })] },
  gilded_hypercar: { poster: 0, shots: [ground('gilded-hypercar', -1, 'gold', [672, 270], [[286, 207], [51, 199]], [
    [0, .936, -.079, .674, .8, 0], [.095, .413, -.033, .824, .5, 1],
    [.224, .104, -.008, .961, .18, 1], [.364, .036, .005, 1.02, -.3, 1],
    [.524, -.016, .011, 1.061, 0, 1], [.718, -.088, .004, 1.018, -.16, 1],
    [.816, -.205, .012, 1.051, -.22, 1], [.921, -.56, .023, 1.106, .14, 1],
    [1, -1.072, .028, 1.124, .3, 0],
  ], { floor: [372, 335], trailStrength: 1, light: 'gold' })] },
  flight_supercar: { poster: 1, shots: flight },
  red_sports_car: { poster: 0, shots: [ground('red-sports-car', 1, 'fire', [53, 268], [[458, 194]], [
    [0, -1.02, .075, .78, -5, 0], [.105, -.48, .025, .9, -3, 1], [.24, -.142, -.023, 1, 2.5, 1],
    [.4, -.036, .012, 1.029, .6, 1], [.59, .026, .021, 1.032, -1.1, 1],
    [.76, .173, -.013, 1.015, .5, 1], [.92, .68, -.066, .92, 3, .9], [1, 1.06, -.087, .83, 4.5, 0],
  ], { floor: [378, 331], trailStrength: .78, light: 'drift' })] },
  rosso_wings: { poster: 0, shots: [ground('rosso-wings', 1, 'fire', [148, 270], [[420, 240]], [
    [0, -.98, -.048, .713, -.5, 0], [.085, -.412, -.025, .842, -.1, 1],
    [.20, -.088, -.002, 1.009, .4, 1], [.267, -.045, .007, 1.046, .1, 1],
    [.41, -.021, .009, 1.09, 0, 1], [.56, .005, .006, 1.119, 0, 1],
    [.69, .024, .005, 1.08, 0, 1], [.819, .036, .005, 1.032, 0, 1],
    [.868, .126, .009, 1.043, -.4, 1], [.942, .573, .018, 1.083, -.1, 1],
    [1, 1.075, .027, 1.118, .45, 0],
  ], { floor: [362, 333], light: 'doors', trailStrength: .78 })] },
  obsidian_supercar: { poster: 0, shots: [ground('obsidian-supercar', 1, 'ion', [55, 248], [[475, 226], [667, 216]], [
    [0, -.944, -.05, .772, -.9, 0], [.063, -.444, -.023, .89, -.38, 1],
    [.173, -.143, -.003, .976, .36, 1], [.265, -.06, .01, 1.043, .21, 1],
    [.392, -.034, .005, 1.015, -.29, 1], [.62, .037, .008, 1.07, .06, 1],
    [.763, .112, -.002, 1.009, -.36, 1], [.905, .498, .013, 1.084, .2, 1],
    [1, 1.09, .031, 1.13, .53, 0],
  ], { floor: [379, 331], light: 'pulse', trailStrength: 1 })] },
  pearl_roadster: { poster: 0, shots: [ground('pearl-roadster', 1, 'vapor', [51, 235], [[487, 190], [653, 168]], [
    [0, -.927, -.079, .656, -.26, 0], [.127, -.41, -.043, .81, -.11, 1],
    [.265, -.131, -.002, .955, .1, 1], [.435, -.04, .003, 1.022, .03, 1],
    [.58, .003, .009, 1.058, -.14, 1], [.735, .132, .012, 1.072, .06, 1],
    [.878, .473, .019, 1.088, .22, 1], [1, 1.075, .028, 1.129, .34, 0],
  ], { floor: [383, 331], light: 'coast', trailStrength: .9 })] },
  gold_convertible: { poster: 0, shots: [ground('gold-convertible', -1, 'gold', [664, 242], [[259, 186], [46, 172]], [
    [0, .942, -.047, .73, .5, 0], [.112, .459, -.023, .863, .31, 1],
    [.238, .115, -.002, .975, -.03, 1], [.406, .043, .007, 1.054, -.18, 1],
    [.585, -.031, .002, 1.028, -.06, 1], [.744, -.143, .01, 1.066, .16, 1],
    [.896, -.528, .019, 1.089, -.08, 1], [1, -1.087, .026, 1.108, -.31, 0],
  ], { floor: [376, 331], light: 'gold', trailStrength: .68 })] },
  midnight_motorcycle: { poster: 0, shots: [ground('midnight-motorcycle', -1, 'ion', [598, 237], [[236, 82]], [
    [0, .933, -.058, .741, 3.27, 0], [.088, .422, -.009, .88, 1.13, 1],
    [.224, .084, -.001, 1.019, -.6, 1], [.32, .044, -.008, 1.036, -1.23, 1],
    [.412, .029, -.004, 1.021, .19, 1], [.613, -.025, .003, 1.073, -.17, 1],
    [.739, -.126, -.001, 1.045, .71, 1], [.907, -.531, .018, 1.082, 1.54, 1],
    [1, -1.055, .028, 1.119, 1.8, 0],
  ], { floor: [356, 333], light: 'pulse', trailStrength: .92 })] },
  motorcycle: { poster: 0, shots: [ground('street-motorcycle', 1, 'vapor', [172, 243], [[533, 114]], [
    [0, -.936, -.061, .682, -2.57, 0], [.091, -.479, -.018, .831, -1.86, 1],
    [.202, -.112, .028, 1.02, .65, 1], [.285, -.057, .034, 1.065, .38, 1],
    [.428, -.013, .02, 1.041, -.21, 1], [.575, .017, .025, 1.084, -.6, 1],
    [.765, .142, .032, 1.073, -.23, 1], [.901, .524, .038, 1.1, -1.48, 1],
    [1, 1.037, .044, 1.119, -2.18, 0],
  ], { floor: [359, 313], light: 'surge', trailStrength: .62 })] },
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

// The same immutable shot drives the body, both rotors and the emitters.
// Keep only numeric samples here. Animated nodes belong to each playback.
const paths = new WeakMap();
// Repeated breakpoints are step transitions in Animated.interpolate. They
// are interior points, so the exact boundary belongs to the outgoing shot.
function curvesFor(shot) {
  const cached = paths.get(shot);
  if (cached) return cached;
  const curves = [1, 2, 3, 4, 5].map(i => spline(shot.keys, i));
  const { inputRange, outputRange } = curves[4];
  if (inputRange[0] > 0) {
    inputRange.unshift(0, inputRange[0]);
    outputRange.unshift(0, 0);
  }
  if (inputRange.at(-1) < 1) {
    inputRange.push(inputRange.at(-1), 1);
    outputRange.push(0, 0);
  }
  paths.set(shot, curves);
  return curves;
}

// Stagger the doors and ease each hinge into its fully open stop, then
// ease back to the original closed illustration before the car pulls away.
const doorsUp = .267, doorsDown = .819;
const hingeKeys = [
  // time, far lift, near lift
  [0, 0, 0], [doorsUp, 0, 0], [.31, .26, .11], [.357, .79, .65], [.433, 1, 1],
  [.644, 1, 1], [.703, .96, .83], [.767, .46, .25], [doorsDown, 0, 0], [1, 0, 0],
];
const lifts = { far: spline(hingeKeys, 1), near: spline(hingeKeys, 2) };
exports.doorLift = name => lifts[name];

// The closed body and open cabin occupy exactly the same camera plate.
function bodyShutter(open) {
  const a = open ? 0 : 1, b = 1 - a;
  return { inputRange: [0, doorsUp, doorsUp, doorsDown, doorsDown, 1],
    outputRange: [a, a, b, b, a, a], extrapolate: 'clamp' };
}
exports.bodyShutter = bodyShutter;
const sample = (curve, p) => {
  const { inputRange: times, outputRange: values } = curve;
  if (p <= times[0]) return values[0];
  const i = times.findIndex(time => time >= p);
  if (i < 1) return values.at(-1);
  return values[i - 1] + (values[i] - values[i - 1]) * (p - times[i - 1]) / (times[i] - times[i - 1]);
};

// Dolly travel measured in 720-pixel plate widths. The pavement keeps moving
// even when the camera matches a vehicle's speed. All three Flight shots use
// the same road, so a change of lens doesn't restart the light reflections.
function road(keys) { return spline(keys, 1, 6); }
const chase = road([[0, 0], [.21, .66], [.394, 1.53], [.69, 3.28], [.864, 3.98], [1, 4.19]]);
const roads = {
  'street-motorcycle': road([[0, 0], [.23, 1.05], [.495, 1.84], [.776, 3.11], [1, 4.57]]),
  'midnight-motorcycle': road([[0, 0], [.18, .86], [.36, 1.43], [.71, 2.17], [1, 3.68]]),
  'motor-trike': road([[0, 0], [.216, .69], [.378, .97], [.71, 1.32], [1, 2.33]]),
  'flight-front': chase, 'flight-side': chase, 'flight-rear': chase,
  'gilded-hypercar': road([[0, 0], [.25, 1.38], [.48, 2.33], [.68, 3.02], [1, 4.94]]),
  'gold-convertible': road([[0, 0], [.23, .86], [.567, 1.68], [.8, 2.17], [1, 2.86]]),
  'obsidian-supercar': road([[0, 0], [.19, 1.37], [.43, 2.23], [.693, 3.65], [1, 5.94]]),
  'pearl-roadster': road([[0, 0], [.235, .62], [.478, 1.04], [.746, 1.42], [1, 2.25]]),
  'rosso-wings': road([[0, 0], [.119, .55], [.213, .78], [doorsUp, .81], [doorsDown, .81],
    [.863, .85], [.933, 1.092], [1, 1.61]]),
};
const roadFor = shot => roads[shot.art];
exports.roadFor = roadFor;

function vehicleStageSize(width, height, compact, variant) {
  const w = Math.max(1, width), h = Math.max(1, height);
  // Fit a full pass with enough headroom for the raised doors, and space
  // below the nearest tyre for its contact shadow and the wet pavement.
  if (!compact && variant !== 'red_sports_car') {
    const size = Math.max(1, Math.min(w * .80, h * 1.34, 560));
    return { width: w, height: h, size, top: h * .8 - size * .48 };
  }
  const size = compact ? Math.min(w * .879, Math.max(1, (h - 22) * 1.78), 315)
    : Math.max(1, Math.min(w * .91, (h - 8) * 1.95, 560));
  return { width: w, height: h, size, top: (h - size / 2) * .5 };
}

// Tiny bounded emitter: exhaust stays in room space after release, rather than
// sliding across the room attached to the body. Hot particles drift upward.
function exhaustPaths(shot, stage) {
  const [x, y, zoom, roll] = curvesFor(shot);
  const [start] = shot.keys[0], [end] = shot.keys.at(-1);
  const count = shot.trail === 'fire' ? 5 : shot.trail === 'ion' ? 3 : 0;
  const [tx, ty] = shot.tail;
  const direction = shot.mirror ? -1 : 1;
  const u = direction * (tx / 720 - .5), v = ty / 720 - .25;
  const { width, size, top } = stage;
  return Array.from({ length: count }, (_, i) => {
    const doors = shot.light === 'doors';
    const burst = i % 2 ? .11 : (doors ? .845 : .81);
    const birth = start + (end - start) * (burst + ((i * 13) % 7) * .015);
    const cutoff = doors && birth < doorsUp ? doorsUp : end;
    const death = Math.min(cutoff, birth + (end - start) * (.086 + (i % 4) * .019));
    const z = sample(zoom, birth);
    const bank = sample(roll, birth) * Math.PI / 180;
    const cos = Math.cos(bank), sin = Math.sin(bank);
    const origin = [
      width / 2 + width * sample(x, birth) + (u * cos - v * sin) * size * z,
      top + size / 4 + size * sample(y, birth) + (u * sin + v * cos) * size * z,
    ];
    return {
      times: [birth, birth + (death - birth) * .16, death],
      origin,
      drift: [(-direction * shot.facing * (.19 + (i % 5) * .031)) * size, -(i % 4 + 1) * size * .036],
      size: (i % 3 === 0 ? .017 : .009) * size,
      alpha: shot.trail === 'fire' ? .64 - (i % 3) * .1 : .35,
    };
  });
}

// Integrate wheel travel from the same camera keys as the body. Rotors
// come to rest when the doors open. Original spokes show through at rest.
function rotorCurves(shot, radius = 54) {
  const [x, , depth] = curvesFor(shot);
  const road = roadFor(shot);
  const doors = shot.light === 'doors';
  const times = doors ? [...new Set([...x.inputRange, doorsUp, doorsDown])].sort((a, b) => a - b) : x.inputRange;
  const positions = doors ? times.map(t => sample(x, t)) : x.outputRange;
  const zooms = doors ? times.map(t => sample(depth, t)) : depth.outputRange;
  const angles = [0], opacity = [0];
  // Brake into the hinge cue and accelerate out of it. The camera still
  // moves while the car is parked. Its motion must not spin the wheels.
  const rolling = t => {
    if (!doors) return 1;
    const u = Math.min(1, Math.max(0, doorsUp - t, t - doorsDown) / .096);
    return u * u * (3 - 2 * u);
  };
  const span = times.at(-1) - times[0];
  for (let i = 1; i < times.length; i++) {
    const start = times[i - 1], end = times[i];
    const z0 = zooms[i - 1], z1 = zooms[i];
    const dx = Math.abs(positions[i] - positions[i - 1]);
    const dolly = road ? sample(road, end) - sample(road, start) : 0;
    const distance = (1.13 * dx + .46 * Math.abs(z1 - z0) + dolly) / ((z0 + z1) * .5);
    const speed = distance * (road ? 1 : span) / (end - start);
    angles.push(angles.at(-1) + shot.facing * (distance * rolling((start + end) / 2) * 720 / radius) * (180 / Math.PI));
    opacity.push(Math.min(.89, speed * 1.09) * rolling(end));
  }
  return { times, angles, opacity };
}

function stageBeats(variant) {
  if (variant === 'flight_supercar') return [[.226, .296], [.695, .765]];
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
