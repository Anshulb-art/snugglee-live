// Coordinates measured from the original 2172 × 724 transparent artwork sheet.
// Outer rows with exactly zero alpha are excluded per cell; every visible pixel remains.
// Each cell is portrait-shaped. Treating it as a square deforms the opening.
exports.MILESTONE_FRAME_SHEET = Object.freeze({ width: 2172, height: 724 });
exports.MILESTONE_FRAME_CELLS = Object.freeze([
  { variant: 'level20', x: 0, y: 32, width: 434, height: 692, centerX: 215.5, centerY: 356, opening: 272 },
  { variant: 'level40', x: 434, y: 23, width: 435, height: 661, centerX: 210.5, centerY: 358.5, opening: 270 },
  { variant: 'level60', x: 869, y: 53, width: 434, height: 671, centerX: 216, centerY: 357.5, opening: 270 },
  { variant: 'level80', x: 1303, y: 51, width: 435, height: 595, centerX: 215, centerY: 356, opening: 272 },
  { variant: 'level100', x: 1738, y: 54, width: 434, height: 622, centerX: 214, centerY: 365, opening: 272 },
].map(Object.freeze));

exports.milestoneFrameLayout = function milestoneFrameLayout(variant, diameter) {
  const cell = exports.MILESTONE_FRAME_CELLS.find(entry => entry.variant === variant);
  if (!cell || !Number.isFinite(diameter) || diameter <= 0) return null;
  const sheet = exports.MILESTONE_FRAME_SHEET;
  const scale = Math.min(diameter / cell.width, diameter / cell.height);
  const width = cell.width * scale, height = cell.height * scale;
  const left = (diameter - width) / 2, top = (diameter - height) / 2;
  const portraitDiameter = cell.opening * scale;
  return {
    scale,
    frame: { left, top, width, height },
    sheet: { width: sheet.width * scale, height: sheet.height * scale, left: -cell.x * scale, top: -cell.y * scale },
    portrait: {
      left: left + cell.centerX * scale - portraitDiameter / 2,
      top: top + (cell.centerY - cell.y) * scale - portraitDiameter / 2,
      diameter: portraitDiameter,
    },
  };
};
