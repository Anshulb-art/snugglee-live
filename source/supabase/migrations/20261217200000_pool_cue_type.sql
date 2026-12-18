-- Pool cues become a kind of shop item, next to frames and entrances.
-- A new enum value cannot be used in the transaction that adds it, so the
-- catalogue rows follow in the next migration.
alter type public.cosmetic_type add value if not exists 'pool_cue';
