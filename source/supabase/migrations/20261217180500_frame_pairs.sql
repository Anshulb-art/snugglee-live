-- Deploy after clients support all eight SKUs. The style shop resolves the
-- bundled artwork locally. Each version has its own permanent entitlement at
-- the Crystal Frost price. Existing catalog edits and inventory stay intact.
begin;

insert into public.cosmetics (
  sku, type, name, description, rarity, asset_url, animation_format,
  coin_price, crystal_price, duration_days, vip_required, active
)
values
  ('frame_luna_moth_motion', 'frame', 'Luna Moth · Motion',
   'Violet and ice-blue wings flutter around your portrait.',
   'rare', 'snugglee://frame/luna_moth_motion', 'native', null, 350, null, null, true),
  ('frame_luna_moth_still', 'frame', 'Luna Moth · Static',
   'Violet and ice-blue wings rest at the edge of your portrait.',
   'rare', 'snugglee://frame/luna_moth_still', 'static', null, 350, null, null, true),
  ('frame_pearl_tide_motion', 'frame', 'Pearl Tide · Motion',
   'Pearls follow a ribbon of sea glass around your portrait.',
   'rare', 'snugglee://frame/pearl_tide_motion', 'native', null, 350, null, null, true),
  ('frame_pearl_tide_still', 'frame', 'Pearl Tide · Static',
   'A strand of pearls sits on a ribbon of sea glass.',
   'rare', 'snugglee://frame/pearl_tide_still', 'static', null, 350, null, null, true),
  ('frame_solar_regalia_motion', 'frame', 'Solar Regalia · Motion',
   'Light glints across the rubies of a golden sun tiara.',
   'rare', 'snugglee://frame/solar_regalia_motion', 'native', null, 350, null, null, true),
  ('frame_solar_regalia_still', 'frame', 'Solar Regalia · Static',
   'A golden sun tiara set with rubies.',
   'rare', 'snugglee://frame/solar_regalia_still', 'static', null, 350, null, null, true),
  ('frame_ember_plume_motion', 'frame', 'Ember Plume · Motion',
   'Fiery feathers flicker in shades of orange and rose.',
   'rare', 'snugglee://frame/ember_plume_motion', 'native', null, 350, null, null, true),
  ('frame_ember_plume_still', 'frame', 'Ember Plume · Static',
   'Orange and rose feathers curl around your portrait.',
   'rare', 'snugglee://frame/ember_plume_still', 'static', null, 350, null, null, true)
on conflict (sku) do nothing;

commit;
