// Presentation only. The server catalog is authoritative for ownership and price.
const CLASSIC_ENTRANCE_SPECS = Object.freeze({
  motor_trike: Object.freeze({ durationMs: 2200, direction: 'left', light: 'embers', glow: '#FFD19A', accent: '#E6535B' }),
  gilded_hypercar: Object.freeze({ durationMs: 4200, direction: 'left', light: 'gilded', glow: '#FFE5AA', accent: '#D78B39' }),
  flight_supercar: Object.freeze({ durationMs: 4900, direction: 'center', light: 'flight', glow: '#C3F8FF', accent: '#5485FF' }),
  red_sports_car: Object.freeze({ durationMs: 2400, direction: 'right', light: 'embers', glow: '#FFD3AC', accent: '#FF5B72' }),
  rosso_wings: Object.freeze({ durationMs: 2400, direction: 'center', light: 'wings', glow: '#FFDFC3', accent: '#FF7794' }),
  obsidian_supercar: Object.freeze({ durationMs: 2200, direction: 'right', light: 'streak', glow: '#C9ECFF', accent: '#4B84FF' }),
  pearl_roadster: Object.freeze({ durationMs: 2200, direction: 'right', light: 'streak', glow: '#E4FFF3', accent: '#64D8C7' }),
  gold_convertible: Object.freeze({ durationMs: 2400, direction: 'left', light: 'gilded', glow: '#FFEDAA', accent: '#E8AD4F' }),
  midnight_motorcycle: Object.freeze({ durationMs: 2400, direction: 'left', light: 'streak', glow: '#CCD7FF', accent: '#8B66FF' }),
});

function classicEntranceSpec(variant) {
  return Object.hasOwn(CLASSIC_ENTRANCE_SPECS, variant) ? CLASSIC_ENTRANCE_SPECS[variant] : undefined;
}

exports.classicEntranceSpec = classicEntranceSpec;

const REFERENCE_NAMES = new Map([
  ['motor trike', 'motor_trike'],
  ['bugatti veyron', 'gilded_hypercar'],
  ['gilded hypercar', 'gilded_hypercar'],
  ['flight lamborghini', 'flight_supercar'],
  ['flight supercar', 'flight_supercar'],
  ['red sports car', 'red_sports_car'],
  ['ferrari enzo', 'rosso_wings'],
  ['rosso wings', 'rosso_wings'],
  ['black lamborghini', 'obsidian_supercar'],
  ['obsidian supercar', 'obsidian_supercar'],
  ['porsche 911 carrera', 'pearl_roadster'],
  ['pearl roadster', 'pearl_roadster'],
  ['gold convertible', 'gold_convertible'],
  ['midnight motorcycle', 'midnight_motorcycle'],
]);

exports.resolveClassicEntrance = function resolveClassicEntrance(sku, name) {
  if (sku?.startsWith('entrance_classic_')) {
    const variant = sku.slice('entrance_classic_'.length);
    return classicEntranceSpec(variant) ? variant : undefined;
  }
  return REFERENCE_NAMES.get(String(name ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
};
