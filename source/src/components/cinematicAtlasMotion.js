// Keys are normalized time, horizontal and vertical displacement (in stage
// units), lens scale and roll in degrees. Each sequence uses a single clock
// for the entire entrance. Only the sprite's internal action repeats.
// Give the subject a long, steady read in the middle. Let its own drawings
// supply the wingbeats and wheel motion without pulsing the lens on every beat.
const rise = [
  [0,0,.26,.34,-6], [.075,0,.12,.65,-2.5], [.2,-.008,-.012,.9,0],
  [.36,0,.012,.936,.7], [.525,.01,-.01,.973,-.6], [.66,0,.007,.982,.4],
  [.78,-.008,-.004,.963,0], [.854,0,.04,.893,-1.7],
  [.922,0,-.108,.732,2], [1,0,-.64,.18,0],
];
const flight = [
  [0,-.63,.19,.33,-14], [.08,-.24,-.048,.58,-7], [.2,-.035,.04,.817,2.4],
  [.34,.022,-.021,.897,-1.5], [.475,0,.006,.956,.6],
  [.614,-.018,-.015,.954,-.7], [.756,.002,.013,.925,.8],
  [.83,.02,.034,.872,2.2], [.91,.19,-.046,.69,-7], [1,.75,-.4,.31,-16],
];
const drive = [
  [0,-.82,.1,.48,0], [.065,-.284,.085,.67,0], [.148,-.034,.041,.86,-.25],
  [.215,.009,.021,.926,.65], [.275,0,.018,.938,0], [.535,0,0,.991,0],
  [.72,.009,.013,.954,0], [.823,-.017,.02,.924,0],
  [.885,.054,.017,.936,-.55], [1,1.14,.001,1,0],
];
const jet = [
  [0,-.65,.23,.33,-7], [.1,-.15,.011,.64,-4], [.24,-.036,-.02,.86,1],
  [.43,-.01,.012,.94,.4], [.56,0,0,.982,0], [.75,.016,-.016,.93,-1],
  [.833,.026,.015,.895,0], [.91,.17,-.074,.72,-5], [1,.93,-.39,.32,-8],
];
const bloom = [
  [0,0,.1,.13,-18], [.085,0,.03,.615,-7], [.18,0,0,.94,0],
  [.27,0,0,.895,2], [.42,0,.008,.94,-1.4], [.525,0,0,.983,0],
  [.68,0,.008,.914,1.6], [.795,0,0,.951,-.7],
  [.91,0,-.035,.74,6], [1,0,-.19,.18,21],
];
const vortex = [
  [0,0,0,.055,-264], [.066,0,0,.36,-144], [.17,0,0,.69,-44],
  [.3,0,0,.87,-8], [.49,0,0,1,0], [.65,0,0,.87,7],
  [.8,0,0,.76,18], [.89,0,0,.64,69], [.96,0,0,.25,180], [1,0,0,.04,292],
];
const coronation = [
  [0,0,-.19,.38,0], [.1,0,-.059,.75,0], [.185,0,.025,.901,0],
  [.265,0,-.005,.939,0], [.34,0,.005,.935,0], [.604,0,0,.992,0],
  [.8,0,.004,.964,0], [.91,0,-.018,.899,0], [1,0,-.071,.68,0],
];
const apparition = [
  [0,0,.1,.53,0], [.14,0,.045,.78,0], [.295,0,0,.927,0],
  [.42,-.01,-.012,.958,-.7], [.58,0,0,.99,0], [.72,.008,.008,.975,.6],
  [.826,0,0,.948,0], [.9,0,.028,.79,0], [1,0,.21,.38,0],
];
const sail = [
  [0,-.8,.01,.56,-2], [.1,-.2,.044,.72,.7], [.23,-.032,.024,.873,-.65],
  [.38,-.019,.012,.924,.65], [.525,-.006,.018,.964,-.62],
  [.68,.008,.011,.957,.7], [.79,.024,.017,.912,-.4],
  [.87,.102,.008,.854,-.6], [1,.93,.005,.72,0],
];

// Separate trajectories give a fighter, an ocean liner and a saloon their
// own apparent mass. The downward component of each drive is a constant
// tyre contact line minus the scaled distance from hub to image centre.
const angel = [
  [0,0,.39,.39,0], [.084,0,.13,.67,0], [.215,0,.015,.886,0],
  [.38,0,-.013,.925,0], [.615,0,.009,.966,0], [.76,0,-.005,.94,0],
  [.843,0,.021,.905,0], [.915,0,-.135,.725,0], [1,0,-.7,.35,0],
];
const gallop = [
  [0,-.69,.28,.46,-9], [.092,-.198,.024,.705,-5], [.22,-.045,.025,.864,1.3],
  [.38,-.015,-.029,.926,-.9], [.48,.003,.013,.936,1.1],
  [.61,.012,-.025,.952,-1.1], [.735,.022,.018,.922,.7],
  [.836,.038,-.012,.906,-2.1], [.928,.283,-.178,.767,-11], [1,.88,-.43,.57,-13],
];
const cruiser = [
  [0,-.91,-.32,.19,11], [.085,-.247,-.13,.53,6], [.19,-.055,-.032,.785,1.3],
  [.336,-.025,.021,.873,-.65], [.52,-.018,.006,.936,.15], [.69,.01,-.025,.908,.85],
  [.816,.029,.005,.862,1.2], [.906,.105,-.023,.88,-.65], [1,1.12,-.199,1.24,-7],
];
const levelDrive = (keys, offset, radius) => keys.map(([time, x, , scale, roll]) =>
  [time, x, offset - radius*scale, scale, roll]);
const saloon = levelDrive([
  [0,-.92,0,.56,0], [.082,-.263,0,.718,0], [.19,-.037,0,.83,0],
  [.276,-.007,0,.865,.12], [.35,-.007,0,.867,0], [.62,-.003,0,.926,0],
  [.79,0,0,.932,0], [.86,.033,0,.925,0], [1,1.08,0,.998,0],
],.268,.252);
const voltage = levelDrive([
  [0,-.95,0,.54,0], [.071,-.26,0,.7,-.46], [.168,-.047,0,.842,0],
  [.242,.004,0,.887,.5], [.312,-.015,0,.901,0], [.54,-.007,0,.94,0],
  [.718,.006,0,.925,0], [.825,-.023,0,.88,0], [.902,.052,0,.9,-.9], [1,1.12,0,1.04,-.7],
],.267,.29);
const rider = levelDrive([
  [0,-.74,0,.46,0], [.08,-.204,0,.674,-5], [.168,-.044,0,.814,-1],
  [.25,.016,0,.866,1.1], [.31,.016,0,.888,0], [.569,.013,0,.979,0],
  [.76,.029,0,.924,0], [.845,.022,0,.902,0], [.921,.201,0,.939,-6], [1,1.08,0,1,-9],
],.302,.318);
// A point of light spins open, the seat rises out of it and its wings
// unfold. Bring the suspended crown to rest before taking the throne out.
const sanctuary = [
  [0,0,.048,.29,-86], [.058,0,.015,.76,-27], [.128,0,.008,.927,0],
  [.218,0,.044,.864,0], [.352,0,-.013,.938,0], [.49,0,.006,.914,0],
  [.62,0,-.012,.954,0], [.71,0,.008,.95,0], [.818,0,-.005,.982,0],
  [.88,0,.013,.941,0], [.935,0,-.026,.976,0], [1,0,-.45,.29,0],
];
// A short drop on each charge followed by a recoil from the peak. Keep
// the face upright through every change in the illustrated lightning.
const titan = [
  [0,0,-.51,.27,0], [.073,0,-.088,.717,0], [.13,0,.044,.916,0],
  [.199,0,.005,.884,0], [.267,0,.018,.866,0], [.321,0,-.018,.959,0],
  [.445,0,.021,.918,0], [.529,0,-.009,.976,0], [.646,0,.017,.922,0],
  [.722,0,-.016,.959,0], [.818,0,.023,.898,0], [.916,0,-.023,.958,0],
  [1,0,-.37,.25,0],
];

// Wing atlases begin and end in the same pose. Six complete wingbeats
// over eight seconds preserve their authored order at 12 drawings per second.
// The two transformations below are one-way reveals, never looping portals.
const scenes = new Map([
  ['phoenix_rebirth', [rise, 6]], ['angelic_ascension', [angel, 4]],
  ['dragon_rider', [flight, 8]], ['heavenly_pegasus', [gallop, 6]],
  ['private_jet', [jet, 6]], ['star_cruiser', [cruiser, 6]],
  ['hypercar', [voltage, 5]], ['thunder_hypercar', [drive, 6]],
  ['royal_limo', [saloon, 5]], ['infernal_rider', [rider, 6]],
  ['royal_yacht', [sail, 4]], ['blossom_love', [bloom, 5]],
  ['galaxy_portal', [vortex, 5]], ['kings_arrival', [coronation, 1]],
  ['queens_arrival', [coronation, 1]],
  ['storm_titan', [titan, 5]], ['shadow_reaper', [apparition, 0]],
  ['celestial_sovereign', [sanctuary, 0]],
]);
const extended = new Set(['phoenix_rebirth', 'dragon_rider', 'thunder_hypercar', 'galaxy_portal', 'blossom_love']);

exports.atlasDurationMs = variant => scenes.has(variant) ? (extended.has(variant) ? 8000 : 6500) : undefined;

// Give the portal six quick drawings, let the throne settle, open the wings
// and hold the final pose for the last light sweep. A shared table drives
// frame selection and the native step curve.
const throneTimes = [0,.046,.09,.13,.166,.201,.232,.264,.363,.412,.455,.493,.586,.635,.681,.736,1];
const reaperTimes = Array.from({length:17}, (_,i) =>
  i<=6 ? i*.22/6 : i<=12 ? .22+(i-6)*.56/6 : .78+(i-12)*.22/4);
const reveal = variant => variant === "celestial_sovereign" ? throneTimes : reaperTimes;
function frameEdge(time, step, count) {
  const pos = step*16/count;
  const i = Math.floor(pos);
  return time[i]+(time[i+1]-time[i])*(pos-i);
}

exports.cinematicFrameAt = function cinematicFrameAt(variant, elapsed, duration, count, loop = false) {
  if (!Number.isFinite(elapsed) || !Number.isFinite(duration) || duration <= 0 ||
      !Number.isInteger(count) || count < 1) return 0;
  if (!loop && elapsed >= duration) return count - 1;
  const phase = (Math.max(0, elapsed) % duration) / duration;
  const cycles = scenes.get(variant)?.[1] ?? 1;
  if (cycles) return Math.floor(phase * count * cycles) % count;
  const time = reveal(variant);
  let frame = 0, upper = count;
  while (upper-frame > 1) {
    const mid = Math.floor((frame+upper)/2);
    if (mid === frame || mid === upper) break;
    if (phase >= frameEdge(time, mid, count)) frame = mid;
    else upper = mid;
  }
  return frame;
};

// The camera and artwork share one clock. Adjacent holds meet at a *pair*
// of identical times; RN's range lookup picks the first matching interval,
// then snaps to the next. There is no interpolated trip across the atlas.
// A tiny bias puts exact frame boundaries on the new drawing.
function sheetTrack(variant, count) {
  const cycles = scenes.get(variant)?.[1] ?? 1;
  const length = (cycles || 1) * count;
  const inputRange = [0], frames = [0];
  for (let step = 1; step < length; step++) {
    const edge = cycles ? step/length : frameEdge(reveal(variant),step,count);
    inputRange.push(edge - 1e-8, edge - 1e-8);
    frames.push((step - 1) % count, step % count);
  }
  inputRange.push(1);
  frames.push(count - 1);
  return { inputRange, frames };
}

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

exports.cinematicMotion = function cinematicMotion(variant, width, height, ratio, count = 16) {
  const keys = scenes.get(variant)?.[0] ?? apparition;
  // Registered poses can extend beyond the old atlas cell after a row
  // shift. Leave room for the wing tip and tail, including angled holds.
  const clearance = variant === 'dragon_rider' ? .875 : variant === 'heavenly_pegasus' ? .924 : 1;
  const frameWidth = Math.max(1, clearance * Math.min(width - 2, (height - 2) * ratio, 600));
  const frameHeight = frameWidth / ratio;
  const inputRange = [], x = [], y = [], scale = [], roll = [];
  // Follow the illustrated stroke with a small delayed rise. The wings
  // supply the motion and the body retains momentum around each reversal.
  const beat = variant === 'angelic_ascension' ? [4, .014, -.12]
    : variant === 'phoenix_rebirth' ? [6, .015, -.03]
    : variant === 'heavenly_pegasus' ? [6, .017, .05]
    : variant === 'dragon_rider' ? [8, .009, .04] : null;
  function sample(time, dx, dy, zoom, degrees) {
    if (beat) {
      const [cycles, lift, lag] = beat;
      const envelope = Math.min(1,time*6,(1-time)*6);
      dy += lift*envelope*Math.cos(2*Math.PI*(time*cycles+lag));
    }
    const tx = dx * width, ty = dy * height;
    const radians = Math.abs(degrees) * Math.PI / 180;
    const c = Math.abs(Math.cos(radians)), s = Math.abs(Math.sin(radians));
    // Keep even the rotated frame inside the stage while it holds its pose.
    // Approach and exit shots are allowed to cross the edge of the camera.
    // Ease into the safe area before the hold so the lens never snaps
    // inward when a wide stage clips the tip of a wing.
    const blend = Math.min(1, Math.max(0, (Math.min(time, 1 - time) - .105) / .065));
    if (blend > 0) {
      const safe = Math.min((width - 2 * Math.abs(tx)) / (frameWidth * c + frameHeight * s),
        (height - 2 * Math.abs(ty)) / (frameHeight * c + frameWidth * s));
      // Rounded minimum avoids a hard velocity change where the authored
      // zoom just touches the stage boundary. Never exceed the safe size.
      const d = zoom - safe;
      const correction = (d + Math.sqrt(d * d + .015 * .015)) / 2;
      zoom -= Math.min(zoom * .99, correction) * blend * blend * (3 - 2 * blend);
    }
    inputRange.push(time);
    x.push(tx); y.push(ty); scale.push(zoom); roll.push(degrees + 'deg');
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1], span = b[0] - a[0];
    const steps = Math.ceil(span * 100);
    for (let j = 0; j < steps; j++) {
      const t = j / steps, u = 1 - t;
      const at = k => a[k] * u*u * (1 + 2*t) + b[k] * t*t * (1 + 2*u)
        + span * t*u * (u * slope(keys, i, k) - t * slope(keys, i + 1, k));
      sample(a[0] + span * t, at(1), at(2), at(3), at(4));
    }
  }
  sample(...keys[keys.length - 1]);
  return { frameWidth, frameHeight, inputRange, x, y, scale, roll, sheet: sheetTrack(variant, count) };
};
