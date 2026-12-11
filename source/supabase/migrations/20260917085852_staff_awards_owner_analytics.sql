-- Staff awards are entitlements, never purchased currency or cash.
begin;
create table private.staff_awards (
 request_id uuid primary key, actor_id uuid references public.profiles(id) on delete set null,
 recipient_id uuid references public.profiles(id) on delete set null, item_id uuid,
 kind text not null check(kind in ('cosmetic','badge','help')), reason text not null,
 days integer not null, expires_at timestamptz, created_at timestamptz not null default now()
);
alter table private.staff_awards enable row level security;
revoke all on private.staff_awards from public,anon,authenticated;
create index staff_awards_actor_time on private.staff_awards(actor_id,created_at);
insert into public.badge_catalog(sku,name,description,artwork_key,rarity)
values ('staff_event_champion','Event Champion','Awarded by Snugglee staff for a verified event win.','champion','rare'),
 ('staff_welcome_host','Rising Host','Recognises a new host who completed a successful community session.','verified','rare')
on conflict(sku) do nothing;
create function private.staff_award(p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); r text; target uuid; item uuid; req uuid; k text; reason text; days integer; label text; expiry timestamptz; prior private.staff_awards; result jsonb;
begin
 select role::text into r from public.profiles where id=u for share;
 if r not in ('owner','super_admin') or r is null then raise exception 'Owner or super admin required';end if;
 if p_action='catalog' then
  return jsonb_build_object('items',coalesce((select jsonb_agg(x) from (
   select id,name,sku,'cosmetic' as kind,type::text as type from public.cosmetics where active and type::text in ('frame','avatar_frame','entrance','chat_bubble','mic_skin','profile_theme')
   union all select id,name,sku,'badge','badge' from public.badge_catalog where active and sku in ('staff_event_champion','staff_welcome_host')
  ) x),'[]'::jsonb),'maxDays',case when r='owner' then 30 else 7 end);
 elsif p_action='history' then
  return coalesce((select jsonb_agg(x) from (select a.*,p.display_name from private.staff_awards a join public.profiles p on p.id=a.recipient_id where r='owner' or a.actor_id=u order by a.created_at desc limit 30)x),'[]'::jsonb);
 elsif p_action not in ('grant','help') then raise exception 'Unknown award action';end if;
 target:=(p_payload->>'userId')::uuid; item:=(p_payload->>'itemId')::uuid; req:=(p_payload->>'requestId')::uuid;
 k:=case when p_action='help' then 'help' else p_payload->>'kind' end; reason:=btrim(p_payload->>'reason'); days:=coalesce((p_payload->>'days')::integer,7);
 if req is null or target is null or (item is null and k<>'help') or k is null or k not in ('cosmetic','badge','help') or (k='help' and p_action<>'help') or reason is null or length(reason) not between 10 and 500 then raise exception 'Choose a recipient, reward and event reason (10–500 characters)';end if;
 if days not between 1 and (case when r='owner' then 30 else 7 end) then raise exception 'Award duration exceeds staff allowance';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,3818));
 select * into prior from private.staff_awards where request_id=req;
 if found then
  if prior.actor_id is distinct from u or prior.recipient_id<>target or prior.item_id is distinct from item or prior.kind<>k or prior.days<>days or prior.reason<>reason then raise exception 'Request ID already used for a different award';end if;
  return to_jsonb(prior);
 end if;
 if target=u then raise exception 'Staff cannot award themselves';end if;
 perform 1 from public.profiles where id=target and role='user' for share;
 if not found then raise exception 'Choose a regular member or host';end if;
 if exists(select 1 from public.account_controls where user_id=target and status<>'active') then raise exception 'Recipient account is restricted';end if;
 if k<>'help' and r='super_admin' and (select count(*) from private.staff_awards where actor_id=u and kind<>'help' and created_at>=date_trunc('day',now()))>=20 then raise exception 'Daily staff award limit reached';end if;
 if k='help' and (select count(*) from private.staff_awards where actor_id=u and kind='help' and created_at>=date_trunc('day',now()))>=50 then raise exception 'Daily staff guidance limit reached';end if;
 if k='help' then
  label:='A message from Snugglee support';
 elsif k='badge' then
  select name into label from public.badge_catalog where id=item and active and sku in ('staff_event_champion','staff_welcome_host');
  if not found then raise exception 'Badge is not eligible for staff awards';end if;
  insert into public.user_badges(user_id,badge_id,source,equipped) values(target,item,'staff_award',false) on conflict do nothing;
 else
  select name into label from public.cosmetics where id=item and active and type::text in ('frame','avatar_frame','entrance','chat_bubble','mic_skin','profile_theme');
  if not found then raise exception 'Reward is unavailable';end if;
  expiry:=now()+make_interval(days=>days);
  insert into public.user_cosmetics(user_id,cosmetic_id,expires_at,equipped,source) values(target,item,expiry,false,'staff_award')
  on conflict(user_id,cosmetic_id) do update set expires_at=case when public.user_cosmetics.expires_at is null then null else greatest(public.user_cosmetics.expires_at,excluded.expires_at) end;
  select expires_at into expiry from public.user_cosmetics where user_id=target and cosmetic_id=item;
 end if;
 insert into private.staff_awards(request_id,actor_id,recipient_id,item_id,kind,reason,days,expires_at) values(req,u,target,item,k,reason,days,expiry) returning to_jsonb(staff_awards) into result;
 insert into public.notifications(user_id,type,title,body,data) values(target,case when k='help' then 'staff_help' else 'staff_award' end,case when k='help' then 'Snugglee staff sent guidance' else 'You received an award!' end,label||' · '||reason,jsonb_build_object('awardId',req,'kind',k,'itemId',item,'expiresAt',expiry));
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,case when k='help' then 'staff_help' else 'staff_award' end,'user',target::text,result);
 return result;
end;$$;
revoke all on function private.staff_award(text,jsonb) from public,anon;
grant execute on function private.staff_award(text,jsonb) to authenticated;
create function public.staff_award(p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.staff_award(p_action,p_payload);$$;
revoke all on function public.staff_award(text,jsonb) from public,anon;
grant execute on function public.staff_award(text,jsonb) to authenticated;

-- A restrictive policy closes other permissive SELECT routes as well.
create policy "owner analytics only" on public.user_activity_stats as restrictive for select to authenticated
using (exists(select 1 from public.profiles where id=(select auth.uid()) and role='owner'));
create policy "owner analytics read" on public.user_activity_stats for select to authenticated
using (exists(select 1 from public.profiles where id=(select auth.uid()) and role='owner'));
create policy "owner visits only" on public.room_visits as restrictive for select to authenticated
using (exists(select 1 from public.profiles where id=(select auth.uid()) and role='owner'));
create policy "owner visits read" on public.room_visits for select to authenticated
using (exists(select 1 from public.profiles where id=(select auth.uid()) and role='owner'));
create function private.owner_analytics() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); result jsonb;
begin
 if not exists(select 1 from public.profiles where id=u and role='owner') then raise exception 'Owner access required';end if;
 select jsonb_build_object('users',(select count(*) from public.profiles),'liveRooms',(select count(*) from public.rooms where is_live),'roomSeconds',coalesce(sum(room_seconds),0),'roomsJoined',coalesce(sum(rooms_joined),0),'roomMessages',coalesce(sum(room_messages_sent),0),'directMessages',coalesce(sum(direct_messages_sent),0),'giftsSent',coalesce(sum(gifts_sent_count),0),'giftCoins',coalesce(sum(gifts_sent_value),0)) into result from public.user_activity_stats;
 return result;
end;$$;
revoke all on function private.owner_analytics() from public,anon;
grant execute on function private.owner_analytics() to authenticated;
create function public.owner_analytics() returns jsonb language sql security invoker set search_path='' as $$select private.owner_analytics();$$;
revoke all on function public.owner_analytics() from public,anon;
grant execute on function public.owner_analytics() to authenticated;

-- Room-access controls stay available to hosts, but analytics requires owner.
alter function private.room_session(uuid,text,jsonb) rename to room_session_before_owner_analytics;
revoke all on function private.room_session_before_owner_analytics(uuid,text,jsonb) from public,anon,authenticated;
create function private.room_session(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_action='analytics' and not exists(select 1 from public.profiles where id=auth.uid() and role='owner') then raise exception 'Owner access required';end if;
 return private.room_session_before_owner_analytics(p_room,p_action,p_payload);
end;$$;
revoke all on function private.room_session(uuid,text,jsonb) from public,anon;
grant execute on function private.room_session(uuid,text,jsonb) to authenticated;
commit;
