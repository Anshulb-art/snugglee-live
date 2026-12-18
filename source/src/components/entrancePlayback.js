// Time-based frames skip forward after a dropped render instead of slowing down.
const { classicEntranceSpec } = require('./classicEntranceSpecs');
exports.classicEntranceSpec = classicEntranceSpec;

// The vehicle films and both illustrated coronations play from local sheets.
const isRoyalArrival = variant => variant === 'kings_arrival' || variant === 'queens_arrival';
exports.isRoyalArrival = isRoyalArrival;
exports.hasArrivalFilm = variant => variant === 'blazing_motorcycle' || variant === 'red_sports_car' || isRoyalArrival(variant);

exports.ENTRANCE_DURATION_MS = 4000;
exports.frameAt = function frameAt(elapsedMs, fps, count) {
  if (!Number.isFinite(elapsedMs) || !Number.isFinite(fps) || fps <= 0 || !Number.isInteger(count) || count < 1) return 0;
  return Math.floor(Math.max(0, elapsedMs) * fps / 1000) % count;
};

const { atlasDurationMs, cinematicFrameAt, cinematicMotion } = require('./cinematicAtlasMotion');
exports.cinematicFrameAt = cinematicFrameAt;
exports.cinematicMotion = cinematicMotion;
exports.entranceDurationMs = variant => isRoyalArrival(variant) ? 9000
  : variant === 'hypercar' ? 8000
  : variant === 'blazing_motorcycle' ? 8000
  : variant === 'motorcycle' ? 6500
  : classicEntranceSpec(variant)?.durationMs ?? atlasDurationMs(variant) ?? exports.ENTRANCE_DURATION_MS;

// Keep compact catalog loops at their original cadence.
exports.atlasPreviewDurationMs = variant => ['hypercar', 'royal_limo'].includes(variant) ? 4200
  : ['thunder_hypercar', 'private_jet'].includes(variant) ? 4900 : exports.ENTRANCE_DURATION_MS;

// An authored arrival uses each frame once, in order. Only the preview repeats
// the entire entrance, keeping the bitmap and the native travel in phase.
exports.entranceFrameAt = function entranceFrameAt(elapsedMs, durationMs, count, loop = false) {
  if (!Number.isFinite(elapsedMs) || !Number.isFinite(durationMs) || durationMs <= 0 || !Number.isInteger(count) || count < 1) return 0;
  const elapsed = Math.max(0, elapsedMs);
  const phase = (loop ? elapsed % durationMs : elapsed) / durationMs;
  return Math.min(count - 1, Math.floor(phase * count));
};

// Fit the entire authored sprite inside its actual parent, including its largest
// scale and vertical travel. Width-only sizing crops tall arrivals in mic stages.
exports.fitEntranceArtwork = function fitEntranceArtwork(width, height, aspectRatio = 1, compact = false) {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 1;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 1;
  const ratio = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1;
  const padding = Math.min(10, safeWidth * .025, safeHeight * .025);
  const travelY = Math.min(compact ? 5 : 8, safeHeight * .04);
  const maxScale = 1.06;
  const availableWidth = Math.max(1, safeWidth - padding * 2) / maxScale;
  const availableHeight = Math.max(1, safeHeight - padding * 2 - travelY * 2) / maxScale;
  const artworkWidth = Math.min(availableWidth, availableHeight * ratio, compact ? 185 : 400);
  return { width: artworkWidth, height: artworkWidth / ratio, travelY, maxScale };
};

exports.atlasFrameAspectRatio = function atlasFrameAspectRatio(width, height, columns, rows) {
  if (![width, height, columns, rows].every(value => Number.isFinite(value) && value > 0)) return 1;
  return (width / columns) / (height / rows);
};

const fullEntranceCell = Object.freeze({ x: 0, y: 0, width: 1, height: 1 });
// Constant bounds encompass every frame's visible hero, with generous margins
// outside the union of alpha >= 8 pixels. Very faint vertical outer padding
// (at most alpha 2/255 in these assets) is clipped; original PNGs, horizontal
// trails and constant per-frame scale remain intact.
const entranceContentBounds = Object.freeze({
  hypercar: Object.freeze({ x: 0, y: .34, width: 1, height: .49 }),
  royal_limo: Object.freeze({ x: 0, y: .35, width: 1, height: .47 }),
  thunder_hypercar: Object.freeze({ x: 0, y: .20, width: 1, height: .60 }),
  private_jet: Object.freeze({ x: 0, y: .25, width: 1, height: .66 }),
  star_cruiser: Object.freeze({ x: 0, y: .16, width: 1, height: .58 }),
  royal_yacht: Object.freeze({ x: 0, y: .18, width: 1, height: .66 }),
});
exports.entranceContentRect = function entranceContentRect(variant) {
  return Object.hasOwn(entranceContentBounds, variant) ? entranceContentBounds[variant] : fullEntranceCell;
};
exports.sanitizeEntranceContentRect = function sanitizeEntranceContentRect(rect) {
  if (!rect || !['x', 'y', 'width', 'height'].every(key => Number.isFinite(rect[key])) ||
    rect.x < 0 || rect.y < 0 || rect.width <= 0 || rect.height <= 0 ||
    rect.x + rect.width > 1 || rect.y + rect.height > 1) return fullEntranceCell;
  return rect;
};
exports.entranceContentAspectRatio = function entranceContentAspectRatio(frameAspect, rect) {
  const crop = exports.sanitizeEntranceContentRect(rect);
  return (Number.isFinite(frameAspect) && frameAspect > 0 ? frameAspect : 1) * crop.width / crop.height;
};
// Uniform source scaling plus a clipped viewport: never squeeze the whole atlas
// to the cropped aspect. The same geometry drives live playback and posters.
exports.atlasCropLayout = function atlasCropLayout(width, height, columns, rows, index, rect) {
  const crop = exports.sanitizeEntranceContentRect(rect);
  const w = Number.isFinite(width) && width > 0 ? width : 1;
  const h = Number.isFinite(height) && height > 0 ? height : 1;
  const cols = Number.isInteger(columns) && columns > 0 ? columns : 1;
  const lines = Number.isInteger(rows) && rows > 0 ? rows : 1;
  const frame = Number.isInteger(index) && index >= 0 ? index % (cols * lines) : 0;
  const cellWidth = w / crop.width, cellHeight = h / crop.height;
  return { width: cellWidth * cols, height: cellHeight * lines,
    left: -(frame % cols + crop.x) * cellWidth,
    top: -(Math.floor(frame / cols) + crop.y) * cellHeight };
};

// Spend most of the arrival on its hero pose. A continuously sliding sprite is
// hard to recognise and leaves small previews before their owner can see it.
exports.entranceTravel = function entranceTravel(width, compact = false, centered = false) {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 1;
  const distance = centered ? 0 : compact ? Math.min(14, safeWidth * .06) : safeWidth;
  return {
    inputRange: [0, .04, .08, .14, .22, .78, .84, .92, 1],
    outputRange: [-distance, -distance * .55, -distance * .18, -distance * .025, 0, 0, distance * .025, distance * .35, distance],
  };
};

exports.entrancePalette = function entrancePalette(variant) {
  const classic = classicEntranceSpec(variant);
  if (classic) return { glow: classic.glow, accent: classic.accent };
  if (variant === 'queens_arrival') return { glow: '#98E7D7', accent: '#F6D89E' };
  if (['motorcycle', 'blazing_motorcycle', 'infernal_rider', 'phoenix_rebirth'].includes(variant)) return { glow: '#F4B36C', accent: '#F27B52' };
  if (['hypercar', 'thunder_hypercar', 'storm_titan', 'private_jet', 'star_cruiser'].includes(variant)) return { glow: '#89DEEB', accent: '#8C9DE9' };
  if (['blossom_love', 'angelic_ascension', 'heavenly_pegasus'].includes(variant)) return { glow: '#EFD7F4', accent: '#D7A6D8' };
  if (['galaxy_portal', 'shadow_reaper', 'dragon_rider'].includes(variant)) return { glow: '#B5A2EF', accent: '#8EBAE3' };
  return { glow: '#F0D9A4', accent: '#CAB1E8' };
};
