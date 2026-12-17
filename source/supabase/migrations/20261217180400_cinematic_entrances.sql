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
   'A blazing superbike rides through a golden ember trail in an eight-second entrance.',
   'legendary', 'snugglee://entrance/phoenix_pursuit', 'static', 5999, null, 30, 6, true),
  ('entrance_eclipse_run', 'entrance', 'Eclipse Run',
   'A silver hypercar sweeps through indigo light in an eight-second entrance.',
   'legendary', 'snugglee://entrance/eclipse_run', 'static', 5999, null, 30, 6, true),
  ('entrance_dragon_crown', 'entrance', 'Dragon Crown',
   'A dragon glides through jade light and gold dust in an eight-second arrival.',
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

-- Preserve custom store copy on installations that edited this listing.
update public.cosmetics
set description = 'A cobalt coupe drives in, turns and accelerates away under cool blue lighting.'
where sku = 'entrance_classic_flight_supercar' and type = 'entrance'
  and description = 'A cobalt coupe changes perspective as a silver jet formation flies overhead.';

commit;
