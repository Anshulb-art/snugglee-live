-- Catalog metadata only. The client animates the bundled artwork. As in the
-- classic vehicle catalog, "static" describes the source asset and duration_days
-- is the ownership period. Existing purchase and equipment rules stay in force.
begin;

insert into public.cosmetics (
  sku, type, name, description, rarity, asset_url, animation_format,
  coin_price, crystal_price, duration_days, vip_required, active
)
values
  ('entrance_phoenix_pursuit', 'entrance', 'Phoenix Pursuit',
   'A fiery superbike races a phoenix above a golden city in an eight-second entrance.',
   'legendary', 'snugglee://entrance/phoenix_pursuit', 'static', 5999, null, 30, 6, true),
  ('entrance_eclipse_run', 'entrance', 'Eclipse Run',
   'An electric hypercar outruns a jet squadron through an indigo city in an eight-second chase.',
   'legendary', 'snugglee://entrance/eclipse_run', 'static', 5999, null, 30, 6, true),
  ('entrance_dragon_crown', 'entrance', 'Dragon Crown',
   'A dragon emerges from a celestial portal above moonlit mountains in an eight-second arrival.',
   'legendary', 'snugglee://entrance/dragon_crown', 'static', 5999, null, 30, 6, true),
  -- Some installations lack the original motorcycle row. Never reinsert an
  -- existing SKU under a new ID or reactivate a deliberately disabled item.
  ('entrance_blazing_motorcycle', 'entrance', 'Blazing Motorcycle',
   'A titanium superbike with ember-lit wheels and a cinematic eight-second arrival.',
   'legendary', 'snugglee://entrance/blazing_motorcycle', 'static', 5999, null, 30, 6, true)
on conflict (sku) do nothing;

-- Change only the exact copy shipped by the two previous motorcycle catalogs.
update public.cosmetics
set description = 'A titanium superbike with ember-lit wheels and a cinematic eight-second arrival.'
where sku = 'entrance_blazing_motorcycle' and type = 'entrance'
  and description in (
    'A titanium superbike with ember-lit wheels and a cinematic 2.1-second arrival.',
    'A titanium superbike with ember-lit wheels, flowing fire and a cinematic four-second arrival.'
  );

commit;
