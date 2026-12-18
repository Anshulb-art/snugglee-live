const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { resolveEntrance } = require("../src/components/entranceCatalog");
const { entranceDurationMs } = require("../src/components/entrancePlayback");

// Every live listing, level reward and proposed edition. In particular,
// a translated label must never cause a different vehicle to be rendered.
const collection = [
  ["entrance_angelic_ascension", "angelic_ascension"],
  ["entrance_astral_gate", "private_jet"],
  ["entrance_blazing_motorcycle", "blazing_motorcycle"],
  ["entrance_blossom_love", "blossom_love"],
  ["entrance_classic_flight_supercar", "flight_supercar"],
  ["entrance_classic_gilded_hypercar", "gilded_hypercar"],
  ["entrance_classic_gold_convertible", "gold_convertible"],
  ["entrance_classic_midnight_motorcycle", "midnight_motorcycle"],
  ["entrance_classic_motor_trike", "motor_trike"],
  ["entrance_classic_obsidian_supercar", "obsidian_supercar"],
  ["entrance_classic_pearl_roadster", "pearl_roadster"],
  ["entrance_classic_red_sports_car", "red_sports_car"],
  ["entrance_classic_rosso_wings", "rosso_wings"],
  ["entrance_dragon_rider", "dragon_rider"],
  ["entrance_galaxy_portal", "galaxy_portal"],
  ["entrance_heavenly_pegasus", "heavenly_pegasus"],
  ["entrance_infernal_rider", "infernal_rider"],
  ["entrance_kings_arrival", "kings_arrival"],
  ["entrance_queens_arrival", "queens_arrival"],
  ["entrance_motorcycle", "motorcycle"],
  ["entrance_phoenix_rebirth", "phoenix_rebirth"],
  ["entrance_royal_yacht", "royal_yacht"],
  ["entrance_shadow_reaper", "shadow_reaper"],
  ["entrance_sovereign_gate", "royal_limo"],
  ["entrance_star_cruiser", "star_cruiser"],
  ["entrance_storm_titan", "storm_titan"],
  ["entrance_thunder_hypercar", "thunder_hypercar"],
  ["entrance_voltage", "hypercar"],
  ["level_100_signature_entrance", "celestial_sovereign"],
  ["level_50_signature_entrance", "phoenix_rebirth"],
  ["entrance_phoenix_pursuit", "blazing_motorcycle"],
  ["entrance_dragon_crown", "dragon_rider"],
  ["entrance_eclipse_run", "thunder_hypercar"],
];
test("all 30 listings and three lighting editions play one known lead for 6.5 to 9 seconds", () => {
  const subjects = new Set();
  for (const [sku, variant] of collection) {
    for (const label of [undefined, "Ankunft", "Motor Trike"]) {
      assert.equal(resolveEntrance(sku, label), variant, sku);
    }
    const duration = entranceDurationMs(variant);
    assert.ok(duration >= 6500 && duration <= 9000, sku);
    subjects.add(variant);
  }
  assert.equal(subjects.size, 29);
  assert.equal(new Set(collection.map((entry) => entry[0])).size, 33);
});
test("retire only the crest and keep the renamed limousine", () => {
  assert.equal(resolveEntrance("entrance_sovereign_gate", "Sovereign Limousine"), "royal_limo");
  assert.equal(resolveEntrance("entrance_sovereign_gate", "Sovereign Gate"), "sovereign_gate");
});
test("ambient lighting cannot launch another character, vehicle or clock", () => {
  const code = fs.readFileSync(require.resolve("../src/room/EntranceLandscape.tsx"), "utf8");
  assert.doesNotMatch(
    code,
    /AnimatedEntranceSequence|MotorcycleEntrance|VehicleEntrance|SovereignEntrance|\.png|Animated\.(?:timing|loop)|setInterval/,
  );
});
