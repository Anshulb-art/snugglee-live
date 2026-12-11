-- Add the new catalog rows only. Purchases, eligibility, expiry, and exclusive
-- equipping continue to use the existing acquire_cosmetic and equip_member_style RPCs.
insert into public.cosmetics
  (sku, type, name, description, rarity, asset_url, animation_format, coin_price, crystal_price, duration_days, vip_required, active)
values
  ('entrance_classic_motor_trike', 'entrance', 'Motor Trike',
   'A ruby three-wheeler sweeps across the room in a trail of embers.', 'epic',
   'snugglee://entrance/motor_trike', 'static', 2999, null, 30, 4, true),
  ('entrance_classic_gilded_hypercar', 'entrance', 'Gilded Hypercar',
   'A champagne-gold grand tourer settles into a band of light before sweeping away.', 'legendary',
   'snugglee://entrance/gilded_hypercar', 'static', 5999, null, 30, 6, true),
  ('entrance_classic_flight_supercar', 'entrance', 'Flight Supercar',
   'A cobalt coupe changes perspective as a silver jet formation flies overhead.', 'legendary',
   'snugglee://entrance/flight_supercar', 'static', 5999, null, 30, 6, true),
  ('entrance_classic_red_sports_car', 'entrance', 'Red Sports Car',
   'A crimson coupe cuts across the room in a short, ember-lit pass.', 'epic',
   'snugglee://entrance/red_sports_car', 'static', 2999, null, 30, 4, true),
  ('entrance_classic_rosso_wings', 'entrance', 'Rosso Wings',
   'A ruby supercar makes a centered entrance with raised butterfly doors.', 'legendary',
   'snugglee://entrance/rosso_wings', 'static', 4999, null, 30, 5, true),
  ('entrance_classic_obsidian_supercar', 'entrance', 'Obsidian Supercar',
   'A graphite wedge races through a wash of electric-blue light.', 'epic',
   'snugglee://entrance/obsidian_supercar', 'static', 3999, null, 30, 5, true),
  ('entrance_classic_pearl_roadster', 'entrance', 'Pearl Roadster',
   'A pearl-white open-top roadster glides in on a cool teal light trail.', 'epic',
   'snugglee://entrance/pearl_roadster', 'static', 2999, null, 30, 4, true),
  ('entrance_classic_gold_convertible', 'entrance', 'Gold Convertible',
   'A gold cabriolet rolls through a pool of warm light.', 'epic',
   'snugglee://entrance/gold_convertible', 'static', 2999, null, 30, 4, true),
  ('entrance_classic_midnight_motorcycle', 'entrance', 'Midnight Motorcycle',
   'A cobalt and chrome cruiser brings a violet-blue headlight sweep.', 'epic',
   'snugglee://entrance/midnight_motorcycle', 'static', 2999, null, 30, 4, true)
on conflict (sku) do nothing;

-- Sync the older catalog copy with the existing 3.9.8 playback duration.
update public.cosmetics
set description = 'A titanium superbike with ember-lit wheels and a cinematic 2.1-second arrival.'
where sku = 'entrance_blazing_motorcycle'
  and description = 'A titanium superbike with ember-lit wheels, flowing fire and a cinematic four-second arrival.';
