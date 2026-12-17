// One visual resolver for the store and the room. No entitlement decisions here.
const { resolveClassicEntrance } = require('./classicEntranceSpecs');

// These editions combine an existing animated lead with a second layer and unique scenery.
// Match the immutable SKU before the legacy display-name rules, including after localization.
function resolveEntrance(sku, name) {
  if (sku === 'entrance_phoenix_pursuit') return 'blazing_motorcycle';
  if (sku === 'entrance_eclipse_run') return 'thunder_hypercar';
  if (sku === 'entrance_dragon_crown') return 'dragon_rider';
  const classic = resolveClassicEntrance(sku, name);
  if (classic || sku?.startsWith('entrance_classic_')) return classic;
  const key = `${sku || ''} ${name || ''}`.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  const rules = [
    [/blazing[ _]?motorcycle/, 'blazing_motorcycle'],
    [/motorcycle/, 'motorcycle'],
    [/celestial sovereign|level 100 signature/, 'celestial_sovereign'],
    [/sovereign gate/, 'sovereign_gate'],
    [/blossom|cherry|love/, 'blossom_love'],
    [/storm|titan/, 'storm_titan'],
    [/shadow|reaper/, 'shadow_reaper'],
    [/pegasus/, 'heavenly_pegasus'],
    [/galaxy|portal/, 'galaxy_portal'],
    [/angel|ascension/, 'angelic_ascension'],
    [/king.*arrival/, 'kings_arrival'],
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
