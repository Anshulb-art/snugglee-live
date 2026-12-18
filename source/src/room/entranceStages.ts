// Presentation only. Room entrances never decode an environment image.
// Travel gives the heading of the subject for the emitted light or spray.
type Air =
  | "embers"
  | "mist"
  | "storm"
  | "eclipse"
  | "wraith"
  | "feathers"
  | "petals"
  | "orbit"
  | "clouds"
  | "warp"
  | "wake"
  | "gilt"
  | "neon"
  | "sparks"
  | "drift"
  | "jade"
  | "sunburst"
  | "afterburn";

function stage(air: Air, tint: string, light: string, travel: -1 | 0 | 1 = 0) {
  return { air, tint, light, travel };
}
export type Stage = ReturnType<typeof stage>;

const stages = new Map<string, Stage>([
  ["phoenix_rebirth", stage("embers", "#ff5917", "#ffdc8c")],
  ["dragon_rider", stage("embers", "#f24211", "#fff297", 1)],
  ["storm_titan", stage("storm", "#287bff", "#adf4ff")],
  ["shadow_reaper", stage("wraith", "#9535ff", "#ddacff")],
  ["heavenly_pegasus", stage("clouds", "#89c4ff", "#ffeecc", 1)],
  ["angelic_ascension", stage("feathers", "#ffc465", "#fff4d6")],
  ["blossom_love", stage("petals", "#fe5f9a", "#ffe4ee")],
  ["galaxy_portal", stage("orbit", "#9738fe", "#b5dfff")],
  ["private_jet", stage("clouds", "#ef8351", "#ffeabb", 1)],
  ["star_cruiser", stage("warp", "#2188ff", "#a4f6ff", 1)],
  ["royal_yacht", stage("wake", "#52a1c9", "#e0fdff", 1)],
  ["celestial_sovereign", stage("gilt", "#d68145", "#ffe6ac")],
  ["thunder_hypercar", stage("storm", "#377bfe", "#dff9ff", 1)],
  ["hypercar", stage("neon", "#2872ff", "#fd82f2", 1)],
  ["royal_limo", stage("gilt", "#b67238", "#ffe2a2", 1)],
  ["infernal_rider", stage("embers", "#fe3f19", "#ffbf53", 1)],
  ["motorcycle", stage("sparks", "#ff361c", "#ffd887", 1)],
  ["motor_trike", stage("petals", "#ff6d9c", "#fff0df", -1)],
  ["gilded_hypercar", stage("drift", "#e98923", "#fff1bd", -1)],
  ["midnight_motorcycle", stage("mist", "#796bff", "#ddcdff", -1)],
  ["flight_supercar", stage("clouds", "#89c3ff", "#fff4dd", 1)],
  ["rosso_wings", stage("gilt", "#e95026", "#ffe896", 1)],
  ["pearl_roadster", stage("drift", "#39bcd9", "#ffedd2", 1)],
  ["gold_convertible", stage("drift", "#da6646", "#fff8d5", -1)],
  ["obsidian_supercar", stage("neon", "#26aeff", "#c3f6ff", 1)],
  ["red_sports_car", stage("drift", "#f60c43", "#ff9d72", 1)],
  ["blazing_motorcycle", stage("sparks", "#fc601a", "#ffe698", 1)],
]);

// Stage changes require a matching lead, even for an inconsistent local cache.
const editions = new Map<string, [string, Stage]>([
  ["entrance_eclipse_run", ["thunder_hypercar", stage("eclipse", "#8555ff", "#ffc984", 1)]],
  ["entrance_dragon_crown", ["dragon_rider", stage("jade", "#53e9bd", "#ffe7a7", 1)]],
  ["level_50_signature_entrance", ["phoenix_rebirth", stage("sunburst", "#f28041", "#ffefaf")]],
  ["entrance_phoenix_pursuit", ["blazing_motorcycle", stage("afterburn", "#ff4f14", "#ffefa8", 1)]],
]);
export function entranceStage(variant: string, sku?: string) {
  const special = sku && editions.get(sku);
  return special && special[0] === variant ? special[1] : stages.get(variant);
}
