-- Milestone 3.1: richer VIP/aristocracy metadata, premium cosmetics, and custom room backgrounds.
alter table public.vip_tiers add column if not exists benefits jsonb not null default '[]'::jsonb;
alter table public.vip_tiers add column if not exists featured_frame text;
alter table public.vip_tiers add column if not exists featured_entrance text;
alter table public.vip_tiers add column if not exists chat_style text;
alter table public.aristocracy_tiers add column if not exists privileges jsonb not null default '[]'::jsonb;
alter table public.aristocracy_tiers add column if not exists crest_key text;
alter table public.aristocracy_tiers add column if not exists entrance_key text;
alter table public.aristocracy_tiers add column if not exists mic_skin_key text;

update public.vip_tiers set benefits = case tier
 when 1 then '["VIP identity badge","VIP profile accent","Daily crystal boost"]'::jsonb
 when 2 then '["Everything in VIP I","Premium chat accent","Extra event crystal rewards"]'::jsonb
 when 3 then '["Everything in VIP II","Animated avatar frame access","Live-room spotlight badge"]'::jsonb
 when 4 then '["Everything in VIP III","Animated entrance access","Expanded Style Vault collection"]'::jsonb
 when 5 then '["Everything in VIP IV","Premium name treatment","Enhanced mic-seat identity"]'::jsonb
 when 6 then '["Everything in VIP V","Royal cosmetic collection","Priority support queue"]'::jsonb
 when 7 then '["Everything in VIP VI","Signature animated entrance","Advanced profile aura"]'::jsonb
 when 8 then '["Everything in VIP VII","Top-tier VIP frame","Exclusive room aura","VIP VIII nameplate"]'::jsonb end,
 featured_frame = case when tier>=8 then 'sovereign' when tier>=6 then 'royal_orbit' when tier>=3 then 'aurora_pulse' else 'vip_glow' end,
 featured_entrance = case when tier>=8 then 'celestial_crown' when tier>=7 then 'astral_gate' when tier>=4 then 'voltage' else null end,
 chat_style = case when tier>=8 then 'royal_glass' when tier>=5 then 'premium_glow' when tier>=2 then 'vip_accent' else 'vip_basic' end;

update public.aristocracy_tiers set privileges = case tier
 when 1 then '["Prestige crest","Supporter title","Profile identity accent"]'::jsonb
 when 2 then '["Everything in Patron","Noble animated frame","Room badge"]'::jsonb
 when 3 then '["Everything in Noble","Enhanced entrance","Priority mic-seat styling"]'::jsonb
 when 4 then '["Everything in Baron","Prestige nameplate","Room aura"]'::jsonb
 when 5 then '["Everything in Count","Royal chat treatment","Profile crest upgrade"]'::jsonb
 when 6 then '["Everything in Marquis","High-prestige entrance","Mic throne skin"]'::jsonb
 when 7 then '["Everything in Duke","Royal stage aura","Elite identity effects"]'::jsonb
 when 8 then '["Everything in Prince","Sovereign crest","Signature global entrance","Founder-grade mic throne"]'::jsonb end,
 crest_key = case when tier>=8 then 'sovereign' when tier>=6 then 'ducal' when tier>=4 then 'noble_gold' else 'patron' end,
 entrance_key = case when tier>=8 then 'sovereign_gate' when tier>=6 then 'royal_passage' when tier>=3 then 'prestige_arrival' else null end,
 mic_skin_key = case when tier>=8 then 'sovereign_throne' when tier>=6 then 'royal_throne' when tier>=3 then 'prestige_ring' else 'classic_crest' end;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('room-backgrounds','room-backgrounds',true,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=10485760,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "room backgrounds upload own" on storage.objects;
drop policy if exists "room backgrounds update own" on storage.objects;
drop policy if exists "room backgrounds delete own" on storage.objects;
create policy "room backgrounds upload own" on storage.objects for insert to authenticated with check (bucket_id='room-backgrounds' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "room backgrounds update own" on storage.objects for update to authenticated using (bucket_id='room-backgrounds' and (storage.foldername(name))[1]=auth.uid()::text) with check (bucket_id='room-backgrounds' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "room backgrounds delete own" on storage.objects for delete to authenticated using (bucket_id='room-backgrounds' and (storage.foldername(name))[1]=auth.uid()::text);

insert into public.cosmetics (sku,type,name,description,rarity,asset_url,animation_format,coin_price,duration_days,vip_required,active)
values
 ('frame_aurora_pulse','frame','Aurora Pulse','Reactive animated frame with orbiting light and speaker pulse.','epic','snugglee://frame/aurora-pulse','native_vector',699,30,3,true),
 ('frame_royal_orbit','frame','Royal Orbit','Layered orbital frame with premium gold particles.','legendary','snugglee://frame/royal-orbit','native_vector',1299,30,6,true),
 ('frame_sovereign','frame','Sovereign Crown','Top-tier animated crown frame with aura and particles.','mythic','snugglee://frame/sovereign','native_vector',1999,30,8,true),
 ('entrance_voltage','entrance','Voltage','Electric arrival with pulse trails and stage flash.','epic','snugglee://entrance/voltage','native_vector',999,30,4,true),
 ('entrance_astral_gate','entrance','Astral Gate','Full-stage portal entrance with orbiting particles.','legendary','snugglee://entrance/astral-gate','native_vector',2499,30,7,true),
 ('entrance_sovereign_gate','entrance','Sovereign Gate','Mythic royal entrance with crown, beams and room-wide aura.','mythic','snugglee://entrance/sovereign-gate','native_vector',3999,30,8,true),
 ('mic_royal_throne','mic_skin','Royal Throne','Animated premium mic-seat ring.','royal','snugglee://mic/royal-throne','native_vector',1499,30,6,true),
 ('bubble_royal_glass','chat_bubble','Royal Glass','Premium layered glass chat bubble with animated highlight.','royal','snugglee://bubble/royal-glass','native_vector',899,30,5,true)
on conflict (sku) do update set description=excluded.description,rarity=excluded.rarity,asset_url=excluded.asset_url,animation_format=excluded.animation_format,coin_price=excluded.coin_price,duration_days=excluded.duration_days,vip_required=excluded.vip_required,active=true;
