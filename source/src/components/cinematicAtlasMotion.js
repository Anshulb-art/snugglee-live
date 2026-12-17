// Keys are normalized time, horizontal and vertical displacement (in stage
// units), lens scale and roll in degrees. Each sequence uses a single clock
// for the entire entrance. Only the sprite's internal action repeats.
const rise = [
  [0,0,.26,.34,-8], [.07,0,.14,.63,-4], [.19,-.008,-.012,.95,0],
  [.29,0,.016,.92,1], [.43,.014,-.015,.93,-1], [.51,0,0,.998,0],
  [.63,-.013,.018,.92,1], [.74,0,0,.985,0], [.84,0,.064,.83,-3],
  [.9,0,-.045,.84,3], [.95,0,-.23,.47,5], [1,0,-.64,.18,0],
];
const flight = [
  [0,-.63,.19,.33,-18], [.08,-.24,-.08,.56,-11], [.18,-.045,.055,.78,5],
  [.29,.033,-.028,.88,-3], [.4,-.019,.02,.88,2], [.51,0,0,.99,0],
  [.64,.05,-.042,.84,-3], [.74,.018,.018,.92,1], [.83,-.024,.06,.75,5],
  [.91,.17,-.05,.68,-12], [1,.75,-.4,.31,-18],
];
const drive = [
  [0,-.82,.1,.48,0], [.055,-.33,.096,.63,0], [.125,-.052,.052,.84,0],
  [.184,.018,.037,.88,1.8], [.23,-.005,.014,.93,-.7], [.29,0,.02,.94,0],
  [.5,0,0,.998,0], [.68,.009,.009,.95,0], [.803,-.026,.03,.87,0],
  [.865,.001,.012,.94,-1.2], [.91,.13,.021,.95,0], [1,1.14,.001,1,0],
];
const jet = [
  [0,-.65,.23,.33,-7], [.1,-.15,.011,.64,-4], [.24,-.036,-.02,.86,1],
  [.43,-.01,.012,.94,.4], [.56,0,0,.996,0], [.75,.016,-.016,.9,-1],
  [.833,.007,.015,.85,0], [.91,.128,-.074,.68,-5], [1,.93,-.39,.32,-8],
];
const bloom = [
  [0,0,.1,.13,-23], [.083,0,.03,.62,-9], [.155,0,0,.98,0],
  [.21,0,0,.85,3], [.28,0,0,.98,0], [.4,0,.01,.81,-4],
  [.49,0,0,1,0], [.547,0,0,.89,2], [.603,0,0,.98,0],
  [.75,0,.01,.82,-3], [.835,0,0,.98,0], [.91,0,-.035,.74,8], [1,0,-.19,.18,28],
];
const vortex = [
  [0,0,0,.055,-264], [.066,0,0,.36,-144], [.17,0,0,.69,-44],
  [.3,0,0,.87,-8], [.49,0,0,1,0], [.65,0,0,.87,7],
  [.8,0,0,.76,18], [.89,0,0,.64,69], [.96,0,0,.25,180], [1,0,0,.04,292],
];
const coronation = [
  [0,0,-.19,.38,0], [.1,0,-.059,.75,0], [.167,0,.04,.89,0],
  [.218,0,-.01,.96,0], [.288,0,.01,.92,0], [.54,0,0,1,0],
  [.735,0,0,.93,0], [.835,0,0,.986,0], [1,0,-.06,.7,0],
];
const apparition = [
  [0,0,.1,.53,0], [.14,0,.045,.78,0], [.28,0,0,.96,0],
  [.39,-.01,-.018,.91,-1], [.54,0,0,1,0], [.69,.01,.012,.94,1],
  [.8,0,0,.99,0], [.9,0,.028,.79,0], [1,0,.21,.38,0],
];
const sail = [
  [0,-.8,.01,.56,-3], [.1,-.2,.044,.72,1], [.23,-.021,.028,.89,-.8],
  [.38,-.012,.012,.925,.9], [.51,0,0,.99,0], [.635,.013,.028,.9,-1],
  [.756,.019,.012,.925,1], [.87,.102,.008,.83,-1], [1,.93,.005,.72,0],
];

// Wing atlases begin and end in the same pose. Six complete wingbeats
// over eight seconds preserve their authored order at 12 drawings per second.
// The two transformations below are one-way reveals, never looping portals.
const scenes = new Map([
  ['phoenix_rebirth', [rise, 6]], ['angelic_ascension', [rise, 4]],
  ['dragon_rider', [flight, 8]], ['heavenly_pegasus', [flight, 6]],
  ['private_jet', [jet, 6]], ['star_cruiser', [jet, 6]],
  ['hypercar', [drive, 5]], ['thunder_hypercar', [drive, 6]],
  ['royal_limo', [drive, 5]], ['infernal_rider', [drive, 6]],
  ['royal_yacht', [sail, 4]], ['blossom_love', [bloom, 5]],
  ['galaxy_portal', [vortex, 5]], ['kings_arrival', [coronation, 3]],
  ['storm_titan', [coronation, 5]], ['shadow_reaper', [apparition, 0]],
  ['celestial_sovereign', [apparition, 0]],
]);
const extended = new Set(['phoenix_rebirth', 'dragon_rider', 'thunder_hypercar', 'galaxy_portal', 'blossom_love']);

exports.atlasDurationMs = variant => scenes.has(variant) ? (extended.has(variant) ? 8000 : 6500) : undefined;

exports.cinematicFrameAt = function cinematicFrameAt(variant, elapsed, duration, count, loop = false) {
  if (!Number.isFinite(elapsed) || !Number.isFinite(duration) || duration <= 0 ||
      !Number.isInteger(count) || count < 1) return 0;
  if (!loop && elapsed >= duration) return count - 1;
  const phase = (Math.max(0, elapsed) % duration) / duration;
  const cycles = scenes.get(variant)?.[1] ?? 1;
  if (cycles) return Math.floor(phase * count * cycles) % count;
  // Reveal the character quickly, then spend time on the fully formed pose.
  const frame = phase < .22 ? phase * 6 / .22
    : phase < .78 ? 6 + (phase - .22) * 6 / .56 : 12 + (phase - .78) * 4 / .22;
  return Math.min(count - 1, Math.floor(frame * count / 16));
};

// Shape-preserving Hermite slopes smooth the camera through consecutive
// moves, with zero velocity at each change of direction (e.g. braking).
function slope(keys, i, axis) {
  const key = keys[i];
  const speed = neighbour => (neighbour[axis] - key[axis]) / (neighbour[0] - key[0]);
  if (!i) return speed(keys[1]);
  if (i === keys.length - 1) return speed(keys[i - 1]);
  const a = speed(keys[i - 1]), b = speed(keys[i + 1]);
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
}

exports.cinematicMotion = function cinematicMotion(variant, width, height, ratio) {
  const keys = scenes.get(variant)?.[0] ?? apparition;
  const frameWidth = Math.max(1, Math.min(width - 2, (height - 2) * ratio, 600));
  const frameHeight = frameWidth / ratio;
  const inputRange = [], x = [], y = [], scale = [], roll = [];
  function sample(time, dx, dy, zoom, degrees) {
    const tx = dx * width, ty = dy * height;
    const radians = Math.abs(degrees) * Math.PI / 180;
    const c = Math.abs(Math.cos(radians)), s = Math.abs(Math.sin(radians));
    // Keep even the rotated frame inside the stage while it holds its pose.
    // Approach and exit shots are allowed to cross the edge of the camera.
    if (time >= .17 && time <= .83) {
      zoom = Math.min(zoom, (width - 2 * Math.abs(tx)) / (frameWidth * c + frameHeight * s),
        (height - 2 * Math.abs(ty)) / (frameHeight * c + frameWidth * s));
    }
    inputRange.push(time);
    x.push(tx); y.push(ty); scale.push(zoom); roll.push(degrees + 'deg');
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1], span = b[0] - a[0];
    const steps = Math.ceil(span * 60);
    for (let j = 0; j < steps; j++) {
      const t = j / steps, u = 1 - t;
      const at = k => a[k] * u*u * (1 + 2*t) + b[k] * t*t * (1 + 2*u)
        + span * t*u * (u * slope(keys, i, k) - t * slope(keys, i + 1, k));
      sample(a[0] + span * t, at(1), at(2), at(3), at(4));
    }
  }
  sample(...keys[keys.length - 1]);
  return { frameWidth, frameHeight, inputRange, x, y, scale, roll };
};
