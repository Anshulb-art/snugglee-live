-- Stable public links; private access grants remain account-bound, never bearer URLs.
begin;
alter table private.room_invitations add column id uuid not null default gen_random_uuid();
alter table private.room_invitations add column status text not null default 'pending' check(status in ('pending','opened','joined','expired'));
alter table private.room_invitations add column opened_at timestamptz;
alter table private.room_invitations add column joined_at timestamptz;
create unique index room_invitation_identity on private.room_invitations(id);
create index room_invitation_sender_time on private.room_invitations(invited_by,created_at desc);
create index room_invitation_recipient on private.room_invitations(user_id,expires_at);

create table private.room_share_events (
 id uuid primary key default gen_random_uuid(), room_id uuid not null references public.rooms(id) on delete cascade,
 user_id uuid references public.profiles(id) on delete set null, kind text not null check(kind in ('share','open','join','invite','invite_join')),
 request_key uuid not null, channel text, created_at timestamptz not null default now(), unique(kind,request_key)
);
alter table private.room_share_events enable row level security;
create index room_share_stats on private.room_share_events(room_id,created_at,kind);
create index room_share_actor on private.room_share_events(user_id,created_at);
-- Optional policies/verified eligibility claims are provisioned by the trusted server only.
create table private.room_entry_policy (
 room_id uuid primary key references public.rooms(id) on delete cascade,
 capacity integer not null default 1000 check(capacity between 2 and 10000),
 minimum_age integer check(minimum_age between 18 and 100), allowed_regions text[]
);
create table private.room_access_claims (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 verified_age integer, verified_region text, expires_at timestamptz not null
);
alter table private.room_entry_policy enable row level security;
alter table private.room_access_claims enable row level security;
revoke all on private.room_share_events,private.room_entry_policy,private.room_access_claims from public,anon,authenticated;
grant all on private.room_share_events,private.room_entry_policy,private.room_access_claims to service_role;

create function private.room_link_preview(p_public_id text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r public.rooms%rowtype; p public.profiles%rowtype;
begin
 if p_public_id is null or p_public_id !~ '^[1-9][0-9]{0,15}$' then return '{"state":"unavailable"}'::jsonb;end if;
 select * into r from public.rooms where room_id::text=p_public_id;
 if not found then return '{"state":"unavailable"}'::jsonb;end if;
 if r.is_private then return '{"state":"private","name":"Private room"}'::jsonb;end if;
 select * into p from public.profiles where id=r.created_by;
 return jsonb_build_object('state',case when r.is_live then 'live' else 'offline' end,'publicId',r.room_id::text,
 'name',r.name,'coverUrl',r.cover_url,'hostName',p.display_name,'hostPublicId',p.public_id::text);
end;$$;
revoke all on function private.room_link_preview(text) from public;
grant execute on function private.room_link_preview(text) to anon,authenticated,service_role;
create function public.room_link_preview(p_public_id text) returns jsonb language sql security invoker set search_path='' as $$select private.room_link_preview(p_public_id)$$;
revoke all on function public.room_link_preview(text) from public;
grant execute on function public.room_link_preview(text) to anon,authenticated,service_role;

create function private.resolve_room_link(p_public_id text,p_open_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();r public.rooms%rowtype;info jsonb;
begin
 if p_public_id is null or p_public_id !~ '^[1-9][0-9]{0,15}$' or p_open_key is null then raise exception 'Invalid room link';end if;
 select * into r from public.rooms where room_id::text=p_public_id;
 if not found then return '{"state":"unavailable"}'::jsonb;end if;
 if exists(select 1 from public.room_bans where room_id=r.id and user_id=u and (expires_at is null or expires_at>now()))
 or exists(select 1 from public.user_blocks where (blocker_id=r.created_by and blocked_id=u) or (blocker_id=u and blocked_id=r.created_by))
 then return '{"state":"blocked"}'::jsonb;end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,391));
 if (select count(*) from private.room_share_events where user_id=u and kind='open' and created_at>now()-interval '1 minute')>=60 then raise exception 'Please wait before opening more room links';end if;
 insert into private.room_share_events(room_id,user_id,kind,request_key,channel) values(r.id,u,'open',p_open_key,'app') on conflict(kind,request_key) do nothing;
 update private.room_invitations set status='opened',opened_at=coalesce(opened_at,now()) where room_id=r.id and user_id=u and status='pending' and expires_at>now();
 info:=private.room_link_preview(p_public_id);
 -- Internal route IDs are authenticated only. Private previews remain redacted.
 return info||jsonb_build_object('roomId',r.id,'live',r.is_live,'hostId',case when not r.is_private then r.created_by else null end);
end;$$;
revoke all on function private.resolve_room_link(text,uuid) from public,anon;
grant execute on function private.resolve_room_link(text,uuid) to authenticated;
create function public.resolve_room_link(p_public_id text,p_open_key uuid) returns jsonb language sql security invoker set search_path='' as $$select private.resolve_room_link(p_public_id,p_open_key)$$;
revoke all on function public.resolve_room_link(text,uuid) from public,anon;
grant execute on function public.resolve_room_link(text,uuid) to authenticated;

-- Used only by the web server, with a random per-open key. No IP/user-agent stored.
create function public.record_room_web_open(p_public_id text,p_key uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 insert into private.room_share_events(room_id,kind,request_key,channel)
 select id,'open',p_key,'web' from public.rooms where room_id::text=p_public_id and not is_private
 on conflict(kind,request_key) do nothing;
end;$$;
revoke all on function public.record_room_web_open(text,uuid) from public,anon,authenticated;
grant execute on function public.record_room_web_open(text,uuid) to service_role;

create function private.room_share(p_room_id uuid,p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();r public.rooms%rowtype;manager boolean;staff boolean;targets uuid[];target uuid;
 i private.room_invitations%rowtype;sender_name text;outcomes jsonb:='[]';key uuid;mode text;cid uuid;sent integer:=0;stats jsonb;
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>4096 then raise exception 'Invalid share request';end if;
 staff:=exists(select 1 from public.profiles where id=u and role::text in ('owner','super_admin'));
 if p_action='analytics' then
  if p_room_id is null and not staff then raise exception 'Staff access required';end if;
  if p_room_id is not null and not staff and not exists(select 1 from public.rooms where id=p_room_id and created_by=u) then raise exception 'Host access required';end if;
  select jsonb_build_object('shares',count(*) filter(where kind='share'),'linkOpens',count(*) filter(where kind='open'),
   'joins',count(*) filter(where kind='join'),'uniqueJoiners',count(distinct user_id) filter(where kind='join'),
   'invites',count(*) filter(where kind='invite')) into stats
  from private.room_share_events where (p_room_id is null or room_id=p_room_id) and created_at>now()-interval '30 days';
  return stats||jsonb_build_object('inviteJoins',(select count(*) from private.room_share_events e where e.kind='invite' and (p_room_id is null or e.room_id=p_room_id) and e.created_at>now()-interval '30 days' and exists(select 1 from private.room_share_events j where j.kind='invite_join' and j.request_key=e.request_key)),'days',30);
 end if;
 select * into r from public.rooms where id=p_room_id;
 if not found then raise exception 'This room is no longer available';end if;
 manager:=r.created_by=u or staff;
 if not manager and (not r.is_live or not exists(select 1 from public.room_members where room_id=r.id and user_id=u and last_seen_at>now()-interval '90 seconds')) then raise exception 'Join this live room first';end if;
 if exists(select 1 from public.room_bans where room_id=r.id and user_id=u and (expires_at is null or expires_at>now())) then raise exception 'Room access unavailable';end if;
 if r.is_private and not manager then raise exception 'Only the host can share invitations to this private room';end if;
 if p_action='details' then
  return jsonb_build_object('publicId',r.room_id::text,'name',r.name,'coverUrl',r.cover_url,'hostName',(select display_name from public.profiles where id=r.created_by),'live',r.is_live,'private',r.is_private,'canViewAnalytics',manager);
 elsif p_action='recipients' then
  return coalesce((select jsonb_agg(to_jsonb(p)) from (
   select p.id,p.public_id::text,p.display_name,p.avatar_url,exists(select 1 from public.friendships f where f.status='accepted' and ((f.user_a=u and f.user_b=p.id) or (f.user_b=u and f.user_a=p.id))) as friend
   from public.profiles p where p.id<>u and (exists(select 1 from public.follows where follower_id=u and following_id=p.id) or exists(select 1 from public.friendships f where f.status='accepted' and ((f.user_a=u and f.user_b=p.id) or (f.user_b=u and f.user_a=p.id))))
   and not exists(select 1 from public.user_blocks where (blocker_id=u and blocked_id=p.id) or (blocker_id=p.id and blocked_id=u))
   and (coalesce(p_payload->>'search','')='' or p.display_name ilike '%'||left(p_payload->>'search',60)||'%' or p.public_id::text=left(p_payload->>'search',16))
   order by p.display_name,p.id limit 100)p),'[]'::jsonb);
 elsif p_action='record' then
  key:=(p_payload->>'requestKey')::uuid;mode:=p_payload->>'channel';
  if key is null or mode not in('copy','native','qr','id') or mode is null then raise exception 'Invalid share event';end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,392));
  if not exists(select 1 from private.room_share_events where room_id=r.id and user_id=u and kind='share' and channel=mode and created_at>now()-interval '1 minute') then
   insert into private.room_share_events(room_id,user_id,kind,request_key,channel) values(r.id,u,'share',key,mode) on conflict(kind,request_key) do nothing;
  end if;
  return '{"ok":true}'::jsonb;
 elsif p_action<>'invite' then raise exception 'Unknown share action';end if;
 mode:=coalesce(p_payload->>'mode','invite');
 if mode not in('invite','message') then raise exception 'Invalid invitation type';end if;
 if jsonb_typeof(p_payload->'recipients') is distinct from 'array' or jsonb_array_length(p_payload->'recipients') not between 1 and 20 then raise exception 'Choose up to 20 people';end if;
 select array_agg(distinct value::uuid order by value::uuid) into targets from jsonb_array_elements_text(p_payload->'recipients');
 select display_name into sender_name from public.profiles where id=u;
 perform pg_advisory_xact_lock(hashtextextended(u::text,392));
 foreach target in array targets loop
  if target=u or not exists(select 1 from public.profiles where id=target)
   or exists(select 1 from public.user_blocks where (blocker_id=u and blocked_id=target) or (blocker_id=target and blocked_id=u))
   or exists(select 1 from public.room_bans where room_id=r.id and user_id=target and (expires_at is null or expires_at>now()))
   or not (exists(select 1 from public.friendships f where f.status='accepted' and ((f.user_a=u and f.user_b=target) or (f.user_b=u and f.user_a=target))) or (mode='invite' and exists(select 1 from public.follows where follower_id=u and following_id=target)))
  then outcomes:=outcomes||jsonb_build_array(jsonb_build_object('userId',target,'status','unavailable'));continue;end if;
  perform pg_advisory_xact_lock(hashtextextended(r.id::text||target::text,393));
  select * into i from private.room_invitations where room_id=r.id and user_id=target for update;
  if found and i.expires_at>now() and (i.status in('pending','opened') or i.created_at>now()-interval '5 minutes') then
   outcomes:=outcomes||jsonb_build_array(jsonb_build_object('userId',target,'status','already_sent'));continue;
  end if;
  if (select count(*) from private.room_share_events where user_id=u and kind='invite' and created_at>now()-interval '1 hour')>=30 then
   outcomes:=outcomes||jsonb_build_array(jsonb_build_object('userId',target,'status','limited'));continue;
  end if;
  -- Serialize recipient writes across different sharers to prevent duplicate notifications.
  perform pg_advisory_xact_lock(hashtextextended(r.id::text||target::text,393));
  if exists(select 1 from private.room_invitations where room_id=r.id and user_id=target and expires_at>now() and (status in('pending','opened') or created_at>now()-interval '5 minutes')) then
   outcomes:=outcomes||jsonb_build_array(jsonb_build_object('userId',target,'status','already_sent'));continue;
  end if;
  if mode='message' then
   cid:=public.get_or_create_direct_conversation(target);
   if not private.dm_pair_allowed(cid) then outcomes:=outcomes||jsonb_build_array(jsonb_build_object('userId',target,'status','unavailable'));continue;end if;
   insert into public.direct_messages(conversation_id,sender_id,message_type,body) values(cid,u,'text','Join me in '||r.name||E' on Snugglee Live\nhttps://snuggleeliveapp.com/room/'||r.room_id::text);
  end if;
  insert into private.room_invitations(room_id,user_id,invited_by,expires_at) values(r.id,target,u,now()+interval '24 hours')
   on conflict(room_id,user_id) do update set id=gen_random_uuid(),invited_by=u,expires_at=excluded.expires_at,created_at=now(),status='pending',opened_at=null,joined_at=null returning * into i;
  insert into private.room_share_events(room_id,user_id,kind,request_key,channel) values(r.id,u,'invite',i.id,mode);
  insert into public.notifications(user_id,type,title,body,data) values(target,'room_invite','Room invitation',sender_name||' invited you to join “'||left(r.name,60)||'”',jsonb_build_object('type','room_invite','roomId',r.id,'publicRoomId',r.room_id::text,'inviteId',i.id,'expiresAt',i.expires_at));
  outcomes:=outcomes||jsonb_build_array(jsonb_build_object('userId',target,'status','sent'));sent:=sent+1;
 end loop;
 return jsonb_build_object('sent',sent,'results',outcomes);
end;$$;
revoke all on function private.room_share(uuid,text,jsonb) from public,anon;
grant execute on function private.room_share(uuid,text,jsonb) to authenticated;
create function public.room_share(p_room_id uuid,p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.room_share(p_room_id,p_action,p_payload)$$;
revoke all on function public.room_share(uuid,text,jsonb) from public,anon;
grant execute on function public.room_share(uuid,text,jsonb) to authenticated;

-- All entry paths, including old clients and manually entered IDs, get the same capacity/eligibility checks.
alter function private.room_session(uuid,text,jsonb) rename to room_session_before_sharing;
revoke all on function private.room_session_before_sharing(uuid,text,jsonb) from public,anon,authenticated;
create function private.room_session(p_room_id uuid,p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();r public.rooms%rowtype;result jsonb;policy private.room_entry_policy%rowtype;claims private.room_access_claims%rowtype;key uuid;sid uuid;
begin
 if p_action='join' then
  perform pg_advisory_xact_lock(hashtextextended(p_room_id::text,388));
  select * into r from public.rooms where id=p_room_id for update;
  if not found then return '{"ok":false,"code":"unavailable","error":"This room is no longer available."}'::jsonb;end if;
  select * into policy from private.room_entry_policy where room_id=r.id;
  select * into claims from private.room_access_claims where user_id=u and expires_at>now();
  if (policy.minimum_age is not null and coalesce(claims.verified_age,0)<policy.minimum_age)
   or (cardinality(policy.allowed_regions)>0 and (claims.verified_region is null or not claims.verified_region=any(policy.allowed_regions))) then
   return '{"ok":false,"code":"restricted","error":"This room is not available for your account."}'::jsonb;
  end if;
  if r.created_by<>u and not exists(select 1 from public.room_members where room_id=r.id and user_id=u and last_seen_at>now()-interval '90 seconds')
   and (select count(*) from public.room_members where room_id=r.id and last_seen_at>now()-interval '90 seconds')>=coalesce(policy.capacity,1000) then
   return '{"ok":false,"code":"full","error":"This room is full. Please try again shortly."}'::jsonb;
  end if;
 end if;
 result:=private.room_session_before_sharing(p_room_id,p_action,p_payload);
 if p_action='join' and result->>'ok'='true' then
  key:=nullif(p_payload->>'shareOpenKey','')::uuid;sid:=(p_payload->>'visitId')::uuid;
  if exists(select 1 from private.room_share_events where kind='open' and request_key=key and room_id=p_room_id and user_id=u and created_at>now()-interval '24 hours') then
   insert into private.room_share_events(room_id,user_id,kind,request_key,channel) values(p_room_id,u,'join',sid,'app') on conflict(kind,request_key) do nothing;
  end if;
  insert into private.room_share_events(room_id,user_id,kind,request_key,channel) select p_room_id,u,'invite_join',i.id,'app' from private.room_invitations i where i.room_id=p_room_id and i.user_id=u and i.expires_at>now() and i.status in('pending','opened') on conflict(kind,request_key) do nothing;
  update private.room_invitations set status='joined',joined_at=coalesce(joined_at,now()) where room_id=p_room_id and user_id=u and expires_at>now() and status in('pending','opened');
 end if;
 return result;
end;$$;
revoke all on function private.room_session(uuid,text,jsonb) from public,anon;
grant execute on function private.room_session(uuid,text,jsonb) to authenticated;
create or replace function public.room_session(p_room_id uuid,p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.room_session(p_room_id,p_action,p_payload)$$;
-- Lifecycle status is computed from expiry even if no background sweeper has run.
create function private.room_invite_status(p_ids uuid[]) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();begin
 if cardinality(p_ids)>100 then raise exception 'Too many invitations';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'status',case when joined_at is not null then 'joined' when expires_at<=now() then 'expired' else status end,'expiresAt',expires_at)) from private.room_invitations where user_id=u and id=any(p_ids)),'[]'::jsonb);
end;$$;
revoke all on function private.room_invite_status(uuid[]) from public,anon;
grant execute on function private.room_invite_status(uuid[]) to authenticated;
create function public.room_invite_status(p_ids uuid[]) returns jsonb language sql security invoker set search_path='' as $$select private.room_invite_status(p_ids)$$;
revoke all on function public.room_invite_status(uuid[]) from public,anon;
grant execute on function public.room_invite_status(uuid[]) to authenticated;
do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then alter publication supabase_realtime add table public.notifications;end if;
end;$$;
commit;
