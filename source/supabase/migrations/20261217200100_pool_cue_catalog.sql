-- The first pool cues. A cue changes how the stick looks and nothing else:
-- aim, power and physics are identical for every cue.
--
-- Each row uses one of the ways the shop already sells items: Coins, Crystals,
-- a time-limited pass, or a membership reward. Prices are a starting point and
-- can be changed here or in the table at any time; nothing is charged until a
-- member buys. Running this again changes nothing.

begin;

insert into public.cosmetics (sku, type, name, description, rarity, coin_price, crystal_price, duration_days, vip_required, active)
values
  ('cue_maple_classic',   'pool_cue', 'Maple Classic',   'Pale maple with a walnut handle.',              'common',    600,  null, null, null, true),
  ('cue_midnight_carbon', 'pool_cue', 'Midnight Carbon', 'Matte black with steel rings.',                 'rare',      1500, null, null, null, true),
  ('cue_crimson_flame',   'pool_cue', 'Crimson Flame',   'Deep red with a flame point.',                  'epic',      2800, null, null, null, true),
  ('cue_royal_gold',      'pool_cue', 'Royal Gold',      'Gold with violet diamonds and a velvet grip.',  'legendary', 5500, null, null, null, true),
  ('cue_emerald_inlay',   'pool_cue', 'Emerald Inlay',   'Green lacquer with gold diamonds.',             'rare',      null, 300,  null, null, true),
  ('cue_ocean_wave',      'pool_cue', 'Ocean Wave',      'Sea blue with bright wave stripes.',            'epic',      null, 550,  null, null, true),
  ('cue_neon_pulse',      'pool_cue', 'Neon Pulse',      'Dark shaft with neon stripes.',                 'legendary', null, 900,  null, null, true),
  ('cue_rose_quartz',     'pool_cue', 'Rose Quartz',     'Soft pink with white bands. A seven-day pass.', 'rare',      null, 120,  7,    null, true),
  ('cue_member_ivory',    'pool_cue', 'Member''s Ivory', 'Ivory and gold. Included with VIP 1 and above.', 'royal',     null, null, null, 1,    true)
on conflict (sku) do nothing;

commit;
