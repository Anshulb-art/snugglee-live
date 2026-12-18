// One visual resolver for the store and the room. No entitlement decisions here.
const { resolveClassicEntrance } = require('./classicEntranceSpecs');

// Resolve the shipped identifiers first. Titles may be localized or changed.
// The three special editions reuse a single lead with their own lighting.
const variants = Object.freeze({
  entrance_angelic_ascension: 'angelic_ascension',
  entrance_astral_gate: 'private_jet',
  entrance_blazing_motorcycle: 'blazing_motorcycle',
  entrance_blossom_love: 'blossom_love',
  entrance_dragon_rider: 'dragon_rider',
  entrance_galaxy_portal: 'galaxy_portal',
  entrance_heavenly_pegasus: 'heavenly_pegasus',
  entrance_infernal_rider: 'infernal_rider',
  entrance_kings_arrival: 'kings_arrival',
  entrance_queens_arrival: 'queens_arrival',
  entrance_motorcycle: 'motorcycle',
  entrance_phoenix_rebirth: 'phoenix_rebirth',
  entrance_royal_yacht: 'royal_yacht',
  entrance_shadow_reaper: 'shadow_reaper',
  entrance_sovereign_gate: 'royal_limo',
  entrance_star_cruiser: 'star_cruiser',
  entrance_storm_titan: 'storm_titan',
  entrance_thunder_hypercar: 'thunder_hypercar',
  entrance_voltage: 'hypercar',
  level_100_signature_entrance: 'celestial_sovereign',
  level_50_signature_entrance: 'phoenix_rebirth',
  entrance_phoenix_pursuit: 'blazing_motorcycle',
  entrance_eclipse_run: 'thunder_hypercar',
  entrance_dragon_crown: 'dragon_rider',
});

function isRetiredEntrance(sku, name) {
  // Keep the legacy Gate player separate from the retired crown and the limousine.
  return sku === 'entrance_crest' || sku === 'entrance_sovereign_crown' ||
    /^sovereign crown$/i.test(name?.trim() || '');
}
exports.isRetiredEntrance = isRetiredEntrance;

function resolveEntrance(sku, name) {
  if (isRetiredEntrance(sku, name)) return undefined;
  if (sku === 'entrance_sovereign_gate' && /^sovereign gate$/i.test(name?.trim() || '')) return 'sovereign_gate';
  if (Object.hasOwn(variants, sku)) return variants[sku];
  const classic = resolveClassicEntrance(sku, name);
  if (classic || sku?.startsWith('entrance_classic_')) return classic;
  const key = `${sku || ''} ${name || ''}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const rules = [
    [/blazing[ _]?motorcycle/, 'blazing_motorcycle'],
    [/motorcycle/, 'motorcycle'],
    [/celestial sovereign|level 100 signature/, 'celestial_sovereign'],
    [/sovereign gate/, 'sovereign_gate'],
    [/sovereign crown/, undefined],
    [/blossom|cherry|love/, 'blossom_love'],
    [/storm|titan/, 'storm_titan'],
    [/shadow|reaper/, 'shadow_reaper'],
    [/pegasus/, 'heavenly_pegasus'],
    [/galaxy|portal/, 'galaxy_portal'],
    [/angel|ascension/, 'angelic_ascension'],
    [/king.*arrival/, 'kings_arrival'],
    [/\bqueen(?: ?s)? arrival\b/, 'queens_arrival'],
    [/phoenix|rebirth/, 'phoenix_rebirth'],
    [/infernal|ghost|bike/, 'infernal_rider'],
    [/thunder|electric/, 'thunder_hypercar'],
    [/dragon/, 'dragon_rider'],
    [/yacht/, 'royal_yacht'],
    [/jet|aurora|astral/, 'private_jet'],
    [/limo|sovereign|royal/, 'royal_limo'],
    [/cruiser|star/, 'star_cruiser'],
    [/hypercar|neon|voltage|sports? car/, 'hypercar'],
  ];
  return rules.find(([pattern]) => pattern.test(key))?.[1];
}
exports.resolveEntrance = resolveEntrance;
