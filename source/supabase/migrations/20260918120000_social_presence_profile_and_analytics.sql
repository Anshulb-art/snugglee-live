begin;

alter table public.profiles add column if not exists gender text;
alter table public.profiles add column if not exists show_gender boolean not null default false;
alter table public.profiles drop constraint if exists profiles_gender_check;
alter table public.profiles add constraint profiles_gender_check check(gender is null or gender in('woman','man','non_binary','self_described','prefer_not_to_say'));

create table if not exists public.user_presence(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 last_seen_at timestamptz not null default now()
);
alter table public.user_presence enable row level security;
revoke all on public.user_presence from public,anon;
grant select on public.user_presence to authenticated;
drop policy if exists visible_presence on public.user_presence;
create policy visible_presence on public.user_presence for select to authenticated using(
 user_id=auth.uid() or exists(select 1 from public.user_preferences p where p.user_id=user_presence.user_id and p.show_online_status)
);
create or replace view public.visible_user_presence with(security_invoker=true) as select user_id,last_seen_at from public.user_presence;
grant select on public.visible_user_presence to authenticated;
create or replace function public.touch_user_presence() returns void language sql security definer set search_path='' as $$
 insert into public.user_presence(user_id,last_seen_at) values(auth.uid(),now()) on conflict(user_id) do update set last_seen_at=excluded.last_seen_at
$$;
revoke all on function public.touch_user_presence() from public,anon;
grant execute on function public.touch_user_presence() to authenticated;

alter table private.profile_visits add column if not exists visit_count integer not null default 1;
create or replace function private.profile_visitors(p_action text,p_target uuid,p_page integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); permitted boolean; people jsonb; used integer;
begin
 if p_action='record' then
  if p_target=u then return '{"ok":true}'::jsonb;end if;
  if p_target is null or not exists(select 1 from public.profiles where id=p_target) then raise exception 'Profile unavailable';end if;
  if exists(select 1 from public.user_blocks where (blocker_id=u and blocked_id=p_target) or (blocker_id=p_target and blocked_id=u)) then return '{"ok":true}'::jsonb;end if;
  insert into private.request_limits(user_id,action,window_start,count) values(u,'profile_visit',date_trunc('minute',now()),1) on conflict(user_id,action) do update set count=case when private.request_limits.window_start=date_trunc('minute',now()) then private.request_limits.count+1 else 1 end,window_start=date_trunc('minute',now()) returning count into used;
  if used>60 then raise exception 'Too many profile visits. Try again shortly.';end if;
  insert into private.profile_visits(profile_id,visitor_id,visited_at,visit_count) values(p_target,u,now(),1)
  on conflict(profile_id,visitor_id) do update set visited_at=now(),visit_count=private.profile_visits.visit_count+1;
  insert into public.profile_social_stats(user_id,visitors_count) values(p_target,(select count(*) from private.profile_visits where profile_id=p_target)) on conflict(user_id) do update set visitors_count=excluded.visitors_count;
  return '{"ok":true}'::jsonb;
 elsif p_action='list' then
  if p_target is not null and p_target<>u then raise exception 'Only your own visitors are available';end if;
  if p_page is null or p_page<0 or p_page>10000 then raise exception 'Invalid page';end if;
  select exists(select 1 from public.profiles where id=u and role in('owner','super_admin')) or
   exists(select 1 from public.vip_memberships where user_id=u and tier>=3 and (expires_at is null or expires_at>now())) or
   exists(select 1 from public.aristocracy_status where user_id=u and tier>=3) into permitted;
  if not permitted then return '{"locked":true,"people":[]}'::jsonb;end if;
  select coalesce(jsonb_agg(x),'[]'::jsonb) into people from (
   select p.id,p.display_name,p.avatar_url,p.username,p.public_id,v.visited_at,v.visit_count
   from private.profile_visits v join public.profiles p on p.id=v.visitor_id where v.profile_id=u and v.visited_at>now()-interval '30 days'
   and not exists(select 1 from public.user_blocks b where (b.blocker_id=u and b.blocked_id=p.id) or (b.blocker_id=p.id and b.blocked_id=u))
   order by v.visited_at desc,v.visitor_id limit 25 offset p_page*25
  )x;
  return jsonb_build_object('locked',false,'people',people);
 end if;raise exception 'Unsupported action';
end;$$;

create or replace function public.super_admin_analytics() returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.platform_role;
begin select role into r from public.profiles where id=auth.uid();if r not in('owner','super_admin') then raise exception 'Super admin access required';end if;
 insert into public.user_presence(user_id,last_seen_at) values(auth.uid(),now()) on conflict(user_id) do update set last_seen_at=excluded.last_seen_at;
 return jsonb_build_object('users',(select count(*) from public.profiles p left join public.account_controls a on a.user_id=p.id where coalesce(a.status,'active')='active'),'onlineNow',(select count(*) from public.user_presence where last_seen_at>now()-interval '3 minutes'),'liveRooms',(select count(*) from public.rooms where is_live),'directMessages',(select count(*) from public.direct_messages),'roomMessages',(select count(*) from public.room_messages),'friendships',(select count(*) from public.friendships where status='accepted'),'newUsersToday',(select count(*) from public.profiles p left join public.account_controls a on a.user_id=p.id where p.created_at>=date_trunc('day',now()) and coalesce(a.status,'active')='active'));
end;$$;
revoke all on function public.super_admin_analytics() from public,anon;
grant execute on function public.super_admin_analytics() to authenticated;

-- Keep owner analytics in the current backend update as older installations
-- may not have applied the original staff/analytics migration.
create or replace function private.owner_analytics() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); result jsonb;
begin
 if not exists(select 1 from public.profiles where id=u and role='owner') then raise exception 'Owner access required';end if;
 insert into public.user_presence(user_id,last_seen_at) values(u,now()) on conflict(user_id) do update set last_seen_at=excluded.last_seen_at;
 select jsonb_build_object(
  'users',(select count(*) from public.profiles p left join public.account_controls a on a.user_id=p.id where coalesce(a.status,'active')='active'),
  'onlineNow',(select count(*) from public.user_presence where last_seen_at>now()-interval '3 minutes'),
  'newUsersToday',(select count(*) from public.profiles p left join public.account_controls a on a.user_id=p.id where p.created_at>=date_trunc('day',now()) and coalesce(a.status,'active')='active'),
  'friendships',(select count(*) from public.friendships where status='accepted'),
  'liveRooms',(select count(*) from public.rooms where is_live),
  'roomSeconds',coalesce(sum(room_seconds),0),
  'roomsJoined',coalesce(sum(rooms_joined),0),
  'roomMessages',coalesce(sum(room_messages_sent),0),
  'directMessages',coalesce(sum(direct_messages_sent),0),
  'giftsSent',coalesce(sum(gifts_sent_count),0),
  'giftCoins',coalesce(sum(gifts_sent_value),0)
 ) into result from public.user_activity_stats;
 return result;
end;$$;
revoke all on function private.owner_analytics() from public,anon;
grant execute on function private.owner_analytics() to authenticated;
create or replace function public.owner_analytics() returns jsonb
language sql security invoker set search_path='' as $$select private.owner_analytics();$$;
revoke all on function public.owner_analytics() from public,anon;
grant execute on function public.owner_analytics() to authenticated;

-- Levels start at 1 even before the first earned point.
create or replace function public.level_for_points(p_track public.level_track,p_points bigint)
returns smallint language sql stable set search_path='public' as $$
 select greatest(1,coalesce(max(level),1))::smallint
 from public.level_thresholds
 where track=p_track and required_points<=greatest(p_points,0);
$$;

-- Atomic daily check-in. Super admins receive at least VIP 3 and 100
-- promotional coins once per UTC day. All users receive 50 User points.
create or replace function private.daily_check_in(p_action text default 'claim') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); r public.platform_role; campaign uuid; day_no smallint;
 cycle date; reward jsonb; claimed boolean; coin_reward bigint; crystal_reward bigint;
 point_reward bigint; balance bigint; result jsonb;
begin
 select role into r from public.profiles where id=u;
 select id into campaign from public.reward_campaigns where active and starts_at<=now() and (ends_at is null or ends_at>now()) order by starts_at desc limit 1;
 if campaign is null then raise exception 'Daily rewards are unavailable';end if;
 day_no:=extract(isodow from current_date)::smallint;
 cycle:=current_date-(day_no-1);
 select exists(select 1 from public.daily_reward_claims where user_id=u and campaign_id=campaign and cycle_start=cycle and day_number=day_no) into claimed;
 select coalesce(i.reward,'{}'::jsonb) into reward from public.daily_reward_items i where i.campaign_id=campaign and i.day_number=day_no;
 reward:=jsonb_set(reward,'{user_points}',to_jsonb(coalesce((reward->>'user_points')::bigint,0)+50),true);
 if r='super_admin' then reward:=jsonb_set(reward,'{coins}','100'::jsonb,true);end if;
 if p_action='status' then return jsonb_build_object('claimedToday',claimed,'dayNumber',day_no,'reward',reward);end if;
 if p_action<>'claim' then raise exception 'Unsupported daily check-in action';end if;
 if claimed then return jsonb_build_object('claimedToday',true,'alreadyClaimed',true,'dayNumber',day_no,'reward',reward);end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||current_date::text,91820));
 insert into public.daily_reward_claims(user_id,campaign_id,cycle_start,day_number,reward)
 values(u,campaign,cycle,day_no,reward) on conflict do nothing;
 if not found then return jsonb_build_object('claimedToday',true,'alreadyClaimed',true,'dayNumber',day_no,'reward',reward);end if;
 coin_reward:=coalesce((reward->>'coins')::bigint,0);crystal_reward:=coalesce((reward->>'crystals')::bigint,0);point_reward:=coalesce((reward->>'user_points')::bigint,0);
 insert into public.wallets(user_id,coins,crystals) values(u,coin_reward,crystal_reward)
 on conflict(user_id) do update set coins=public.wallets.coins+excluded.coins,crystals=public.wallets.crystals+excluded.crystals,updated_at=now()
 returning coins into balance;
 if coin_reward>0 then insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id) values(u,'coins',coin_reward,balance,'Daily check-in','daily_reward',campaign::text||':'||current_date::text);end if;
 if crystal_reward>0 then insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id) select u,'crystals',crystal_reward,crystals,'Daily check-in','daily_reward',campaign::text||':'||current_date::text from public.wallets where user_id=u;end if;
 insert into public.level_progress(user_id,user_points) values(u,point_reward) on conflict(user_id) do update set user_points=public.level_progress.user_points+excluded.user_points,updated_at=now();
 if r='super_admin' then
  insert into public.vip_memberships(user_id,tier,lifetime_points,expires_at,status_source) values(u,3,0,null,'staff')
  on conflict(user_id) do update set tier=greatest(coalesce(public.vip_memberships.tier,0),3),expires_at=case when coalesce(public.vip_memberships.tier,0)<=3 then null else public.vip_memberships.expires_at end,status_source=case when coalesce(public.vip_memberships.tier,0)<=3 then 'staff' else public.vip_memberships.status_source end,updated_at=now();
 end if;
 perform private.snugglee_message(u,'reward','Congratulations! Daily reward received','Your daily reward was added: '||coin_reward||' coins, '||crystal_reward||' crystals and '||point_reward||' User points.',jsonb_build_object('coins',coin_reward,'crystals',crystal_reward,'userPoints',point_reward));
 select jsonb_build_object('claimedToday',true,'alreadyClaimed',false,'dayNumber',day_no,'reward',reward,'userLevel',public.level_for_points('user',user_points)) into result from public.level_progress where user_id=u;
 return result;
end;$$;
revoke all on function private.daily_check_in(text) from public,anon;
grant execute on function private.daily_check_in(text) to authenticated;
create or replace function public.daily_check_in(p_action text default 'claim') returns jsonb
language sql security invoker set search_path='' as $$select private.daily_check_in(p_action);$$;
revoke all on function public.daily_check_in(text) from public,anon;
grant execute on function public.daily_check_in(text) to authenticated;

-- Unified Snugglee Team system messages and unread badge state.
create table if not exists private.user_notification_state(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 bag_seen_at timestamptz not null default now()
);
alter table private.user_notification_state enable row level security;
revoke all on private.user_notification_state from public,anon,authenticated;
insert into private.user_notification_state(user_id) select id from public.profiles on conflict do nothing;

create table if not exists private.user_app_versions(
 user_id uuid not null references public.profiles(id) on delete cascade,
 version text not null,
 seen_at timestamptz not null default now(),
 primary key(user_id,version)
);
alter table private.user_app_versions enable row level security;
revoke all on private.user_app_versions from public,anon,authenticated;

create or replace function private.snugglee_message(p_user uuid,p_type text,p_title text,p_body text,p_data jsonb default '{}')
returns uuid language plpgsql security definer set search_path='' as $$
declare message_id uuid;
begin
 if p_user is null or p_type is null or length(p_type)>60 or p_title is null or length(p_title)>140 or p_body is null or length(p_body)>1000 then raise exception 'Invalid system message';end if;
 insert into public.notifications(user_id,type,title,body,data)
 values(p_user,p_type,p_title,p_body,coalesce(p_data,'{}'::jsonb)||jsonb_build_object('sender','Snugglee Team'))
 returning id into message_id;
 return message_id;
end;$$;
revoke all on function private.snugglee_message(uuid,text,text,text,jsonb) from public,anon,authenticated;

create or replace function private.inventory_system_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare item_name text; item_kind text;
begin
 if tg_table_name='user_cosmetics' then select name,type::text into item_name,item_kind from public.cosmetics where id=new.cosmetic_id;
 else select name,'badge' into item_name,item_kind from public.badge_catalog where id=new.badge_id;end if;
 perform private.snugglee_message(new.user_id,'inventory_item','Congratulations! New item received','You received '||coalesce(item_name,'a new reward')||'. Open My Bag to preview and equip it.',jsonb_build_object('itemKind',coalesce(item_kind,'reward')));
 return new;
end;$$;
drop trigger if exists user_cosmetics_system_message on public.user_cosmetics;
create trigger user_cosmetics_system_message after insert on public.user_cosmetics for each row execute function private.inventory_system_message();
drop trigger if exists user_badges_system_message on public.user_badges;
create trigger user_badges_system_message after insert on public.user_badges for each row execute function private.inventory_system_message();

create or replace function private.role_system_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare role_label text;
begin
 if new.role is distinct from old.role then
  role_label:=initcap(replace(new.role::text,'_',' '));
  perform private.snugglee_message(new.id,'role_changed','Your Snugglee role changed','Congratulations! You have been appointed '||role_label||'. This is your role now.',jsonb_build_object('role',new.role));
 end if;
 return new;
end;$$;
drop trigger if exists profile_role_system_message on public.profiles;
create trigger profile_role_system_message after update of role on public.profiles for each row execute function private.role_system_message();

create or replace function private.account_control_system_message() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status is distinct from old.status then
  if new.status='active' then perform private.snugglee_message(new.user_id,'account_restored','Account restored','Your Snugglee account is active again.',jsonb_build_object('status',new.status));
  else perform private.snugglee_message(new.user_id,'account_restricted','Account restricted','Your account has been '||new.status||' by the Snugglee system.'||case when new.reason<>'' then ' Reason: '||new.reason else '' end,jsonb_build_object('status',new.status,'reason',new.reason));end if;
 end if;
 return new;
end;$$;
drop trigger if exists account_control_system_message on public.account_controls;
create trigger account_control_system_message after update of status on public.account_controls for each row execute function private.account_control_system_message();

create or replace function private.moderation_system_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare duration_text text; action_text text;
begin
 duration_text:=case when new.expires_at is null then 'permanently' when new.expires_at<=now()+interval '48 hours' then 'for '||greatest(1,ceil(extract(epoch from(new.expires_at-now()))/3600))::int||' hour(s)' when new.expires_at<=now()+interval '60 days' then 'for '||greatest(1,ceil(extract(epoch from(new.expires_at-now()))/86400))::int||' day(s)' else 'until '||to_char(new.expires_at,'YYYY-MM-DD HH24:MI UTC') end;
 action_text:=case new.action when 'mute' then 'muted in room chat or on mic' when 'kick' then 'removed from the room' when 'room_block' then 'blocked from the room' else replace(new.action,'_',' ') end;
 perform private.snugglee_message(new.target_id,'moderation_action','Snugglee moderation update','Your account was '||action_text||' '||duration_text||'.'||case when new.reason is not null then ' Reason: '||new.reason else '' end,jsonb_build_object('roomId',new.room_id,'action',new.action,'expiresAt',new.expires_at));
 return new;
end;$$;
drop trigger if exists moderation_action_system_message on public.room_moderation_actions;
create trigger moderation_action_system_message after insert on public.room_moderation_actions for each row when (new.action in ('mute','kick','room_block')) execute function private.moderation_system_message();

create or replace function private.unread_summary() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); direct_count bigint; system_count bigint; bag_count bigint; seen timestamptz;
begin
 select coalesce(bag_seen_at,'epoch'::timestamptz) into seen from private.user_notification_state where user_id=u;
 if seen is null then seen:='epoch'::timestamptz;end if;
 select count(*) into direct_count from public.direct_messages d join public.conversation_members m on m.conversation_id=d.conversation_id and m.user_id=u where d.sender_id<>u and d.deleted_at is null and d.created_at>coalesce(m.last_read_at,m.joined_at);
 select count(*) into system_count from public.notifications where user_id=u and read_at is null;
 select (select count(*) from public.user_cosmetics where user_id=u and acquired_at>seen)+(select count(*) from public.user_badges where user_id=u and acquired_at>seen) into bag_count;
 return jsonb_build_object('directUnread',direct_count,'systemUnread',system_count,'messageUnread',direct_count+system_count,'bagUnread',bag_count);
end;$$;
revoke all on function private.unread_summary() from public,anon;
grant execute on function private.unread_summary() to authenticated;
create or replace function public.unread_summary() returns jsonb language sql security invoker set search_path='' as $$select private.unread_summary();$$;
revoke all on function public.unread_summary() from public,anon;
grant execute on function public.unread_summary() to authenticated;

create or replace function private.mark_bag_seen() returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();
begin insert into private.user_notification_state(user_id,bag_seen_at) values(u,now()) on conflict(user_id) do update set bag_seen_at=excluded.bag_seen_at;end;$$;
revoke all on function private.mark_bag_seen() from public,anon;
grant execute on function private.mark_bag_seen() to authenticated;
create or replace function public.mark_bag_seen() returns void language sql security invoker set search_path='' as $$select private.mark_bag_seen();$$;
revoke all on function public.mark_bag_seen() from public,anon;
grant execute on function public.mark_bag_seen() to authenticated;

create or replace function private.register_app_version(p_version text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); inserted boolean:=false;
begin
 if p_version is null or p_version!~'^[0-9]+[.][0-9]+[.][0-9]+$' then raise exception 'Invalid app version';end if;
 insert into private.user_app_versions(user_id,version) values(u,p_version) on conflict do nothing;
 inserted:=found;
 if inserted then perform private.snugglee_message(u,'app_update','Snugglee has been updated','Welcome to Snugglee '||p_version||'. Open Notifications to discover the latest improvements.',jsonb_build_object('version',p_version));end if;
 return jsonb_build_object('registered',true,'newVersion',inserted);
end;$$;
revoke all on function private.register_app_version(text) from public,anon;
grant execute on function private.register_app_version(text) to authenticated;
create or replace function public.register_app_version(p_version text) returns jsonb language sql security invoker set search_path='' as $$select private.register_app_version(p_version);$$;
revoke all on function public.register_app_version(text) from public,anon;
grant execute on function public.register_app_version(text) to authenticated;

commit;
