-- A visual collection for the existing earned Aristocracy tiers. No balances,
-- thresholds, item IDs, active entitlements, or moderation privileges change.
begin;

-- The old tier 3 occupied the unique title "Baron". Free it before tier 2.
update public.aristocracy_tiers
set name = 'Viscount', accent = '#C5A1F5'
where tier = 3;

update public.aristocracy_tiers as tier
set name = rank.title, accent = rank.accent
from (values
  (1, 'Knight', '#A6D6FA'),
  (2, 'Baron', '#82D8AF'),
  (4, 'Count', '#B3C7FE'),
  (5, 'Marquis', '#FFA6A9')
) as rank(id, title, accent)
where tier.tier = rank.id;

update public.cosmetics as item
set name = tier.name || ' Portrait Frame',
    description = 'An engraved Nobility frame for your profile and live-room mic seat.'
from public.aristocracy_tiers as tier
where tier.tier between 1 and 5
  and item.sku = 'membership_aristocracy_' || tier.tier || '_frame'
  and item.type = 'frame';

update public.membership_decorations as decoration
set name = tier.name || ' · ' || split_part(decoration.name, ' · ', 2)
from public.aristocracy_tiers as tier
where decoration.kind = 'aristocracy' and decoration.tier = tier.tier
  and tier.tier between 1 and 5 and decoration.name like ('Noble ' || tier.tier || ' · %');

commit;
