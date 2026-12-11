-- Milestone 3.4: original animated vehicle entrances.
update public.cosmetics
set name='Neon Hypercar',
    description='Animated high-performance hypercar arrival with speed trails, runway glow and a premium room banner.',
    animation_format='react_native_svg'
where sku='entrance_voltage';

update public.cosmetics
set name='Aurora Private Jet',
    description='Animated private-jet arrival with runway lights, luminous fuselage and sky-trail effects.',
    animation_format='react_native_svg'
where sku='entrance_astral_gate';

update public.cosmetics
set name='Sovereign Limousine',
    description='Animated royal limousine motorcade with gold bodywork, spotlight treatment and sovereign arrival banner.',
    animation_format='react_native_svg'
where sku='entrance_sovereign_gate';

insert into public.cosmetics (sku,type,name,description,rarity,animation_format,duration_days,active)
values ('entrance_star_cruiser','entrance','Star Cruiser','Animated mythic star-cruiser entrance with ion trail, orbital glow and premium room takeover.','mythic','react_native_svg',30,true)
on conflict (sku) do update
set name=excluded.name,
    description=excluded.description,
    rarity=excluded.rarity,
    animation_format=excluded.animation_format,
    duration_days=excluded.duration_days,
    active=true;
