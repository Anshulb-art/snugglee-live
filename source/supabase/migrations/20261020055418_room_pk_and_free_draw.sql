-- Free, server-authoritative room activities. No entry charges, wallet writes,
-- rewards or background worker. PK reads existing verified coin gift receipts.
begin;

create table private.room_pk_sessions (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.rooms(id) on delete cascade,
 host_id uuid not null references public.profiles(id) on delete cascade,
 opponent_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'pending' check(status in('pending','active','completed','cancelled','declined','expired')),
 duration integer not null check(duration in(60,180,300)),
 created_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null,
 starts_at timestamptz,
 ends_at timestamptz,
 host_score bigint not null default 0 check(host_score>=0),
 opponent_score bigint not null default 0 check(opponent_score>=0),
 version bigint not null default 1,
 check(host_id<>opponent_id),
 check((starts_at is null and ends_at is null) or (starts_at is not null and ends_at>starts_at))
);
create unique index room_pk_one_live on private.room_pk_sessions(room_id) where status in('pending','active');
create index room_pk_latest on private.room_pk_sessions(room_id,created_at desc,id desc);
create index room_pk_host on private.room_pk_sessions(host_id);
create index room_pk_opponent on private.room_pk_sessions(opponent_id);

create table private.room_free_draws (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.rooms(id) on delete cascade,
 drawn_by uuid not null references public.profiles(id) on delete cascade,
 winner_id uuid not null references public.profiles(id) on delete cascade,
 participant_count integer not null check(participant_count between 2 and 1000),
 created_at timestamptz not null default clock_timestamp()
);
create index room_free_draw_latest on private.room_free_draws(room_id,created_at desc,id desc);
create index room_free_draw_actor on private.room_free_draws(drawn_by);
create index room_free_draw_winner on private.room_free_draws(winner_id);

-- Nonce receipts preserve delayed retry results after the visible room changes.
create table private.room_activity_requests (
 room_id uuid not null references public.rooms(id) on delete cascade,
 actor_id uuid not null references public.profiles(id) on delete cascade,
 request_key uuid not null,
 action text not null check(action in('start_pk','accept_pk','decline_pk','cancel_pk','draw')),
 payload jsonb not null,
 pk_id uuid references private.room_pk_sessions(id) on delete cascade,
 draw_id uuid references private.room_free_draws(id) on delete cascade,
 created_at timestamptz not null default clock_timestamp(),
 primary key(room_id,actor_id,request_key)
);
create index room_activity_request_actor on private.room_activity_requests(actor_id);
create index room_activity_request_retention on private.room_activity_requests(room_id,created_at);
create index room_activity_request_pk on private.room_activity_requests(pk_id);
create index room_activity_request_draw on private.room_activity_requests(draw_id);

alter table private.room_pk_sessions enable row level security;
alter table private.room_free_draws enable row level security;
alter table private.room_activity_requests enable row level security;
revoke all on private.room_pk_sessions,private.room_free_draws,private.room_activity_requests from public,anon,authenticated;

create function private.room_activity_impl(p_room uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=private.assert_active();
 r public.rooms%rowtype;
 pk private.room_pk_sessions%rowtype;
 d private.room_free_draws%rowtype;
 req private.room_activity_requests%rowtype;
 v_now timestamptz;
 issued_at timestamptz;
 guard_pass integer;
 eligible_ids uuid[];
 seated_ids uuid[];
 eligible jsonb;
 manager boolean;
 can_start boolean;
 key uuid;
 opponent uuid;
 pk_id uuid;
 requested_version bigint;
 seconds integer;
 replay boolean:=false;
 raw bytea;
 sample bigint;
 ceiling bigint;
 n integer;
 winner uuid;
 hs bigint:=0;
 os bigint:=0;
 pk_json jsonb:='null'::jsonb;
 draw_json jsonb:='null'::jsonb;
begin
 if p_room is null or p_action is null or p_action not in('get','start_pk','accept_pk','decline_pk','cancel_pk','draw')
 or p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>2048 then raise exception 'Invalid room activity request';end if;
 -- Reject outsiders before room locking, then recheck after mutations wait.
 -- Common snapshots take no advisory lock; rare state transitions use CAS.
 for guard_pass in 1..(case when p_action='get' then 1 else 2 end) loop
  u:=private.assert_active();v_now:=clock_timestamp();
  select * into r from public.rooms where id=p_room;
  if not found or not r.is_live or not r.games_enabled then raise exception 'Join a live room with games enabled';end if;
  if not exists(select 1 from public.room_members where room_id=p_room and user_id=u and last_seen_at>v_now-interval '90 seconds') then raise exception 'Join this live room first';end if;
  if private.room_staff_hidden(p_room,u) then raise exception 'Become visible before using room activities';end if;
  if private.live_restricted(u,'ROOM_ACCESS',p_room)
  or exists(select 1 from public.room_bans where room_id=p_room and user_id=u and (expires_at is null or expires_at>v_now)) then raise exception 'Room access is blocked';end if;
  if p_action<>'get' then
   if coalesce(p_payload->>'requestKey','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'A valid request key is required';end if;
   if coalesce(p_payload->>'issuedAt','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$' then raise exception 'A valid activity request time is required';end if;
   issued_at:=(p_payload->>'issuedAt')::timestamptz;
   if issued_at<v_now-interval '24 hours' or issued_at>v_now+interval '5 minutes' then raise exception 'Activity request expired. Refresh and try again';end if;
   if guard_pass=1 then perform pg_advisory_xact_lock(hashtextextended(p_room::text,181026));end if;
  end if;
 end loop;
 manager:=coalesce(private.room_member_rank(p_room,u),0)>=2;
 can_start:=r.created_by=u;

 -- Draw from all fresh, visible, permitted members. Bound only returned details.
 select coalesce(array_agg(x.id order by x.id),'{}'::uuid[]),
 coalesce(array_agg(x.id order by x.id) filter(where x.seated),'{}'::uuid[]),
 coalesce(jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'avatar_url',x.avatar_url,'seated',x.seated) order by x.id) filter(where x.audience_rank<=100 or (x.seated and x.seat_rank<=13)),'[]'::jsonb)
 into eligible_ids,seated_ids,eligible from (
 select m.user_id id,left(p.display_name,128) name,p.avatar_url,m.seat_number is not null seated,
 row_number() over(order by m.user_id) audience_rank,
 row_number() over(partition by (m.seat_number is not null) order by m.seat_number,m.user_id) seat_rank
 from public.room_members m join public.profiles p on p.id=m.user_id
 where m.room_id=p_room and m.last_seen_at>v_now-interval '90 seconds'
 and not private.room_staff_hidden(p_room,m.user_id)
 and not exists(select 1 from public.account_controls a where a.user_id=m.user_id and a.status<>'active')
 and not private.live_restricted(m.user_id,'GLOBAL_ACCOUNT')
 and not private.live_restricted(m.user_id,'ROOM_ACCESS',p_room)
 and not exists(select 1 from public.room_bans b where b.room_id=p_room and b.user_id=m.user_id and (b.expires_at is null or b.expires_at>v_now))
 )x;
 n:=cardinality(eligible_ids);
 if n>1000 then raise exception 'This room exceeds the activity participant limit';end if;

 if p_action<>'get' then
  key:=(p_payload->>'requestKey')::uuid;
  select * into req from private.room_activity_requests where room_id=p_room and actor_id=u and request_key=key;
  if found then
   if req.action<>p_action or req.payload<>(p_payload-'requestKey') then raise exception 'Request key already used for another action';end if;
   replay:=true;
  end if;
 end if;

 if p_action='get' then
  select * into pk from private.room_pk_sessions where room_id=p_room order by created_at desc,id desc limit 1;
 else
  select * into pk from private.room_pk_sessions where room_id=p_room order by created_at desc,id desc limit 1 for update;
 end if;
 if pk.id is not null then
  if pk.status='pending' and pk.expires_at<=v_now then
   update private.room_pk_sessions set status='expired',version=version+1 where id=pk.id and version=pk.version and status='pending';
   select * into pk from private.room_pk_sessions where room_id=p_room order by created_at desc,id desc limit 1;
  elsif pk.status='active' and pk.ends_at<=v_now then
   -- Freeze once at the original server deadline, excluding later gifts.
   select coalesce(sum(g.coin_value) filter(where g.recipient_id=pk.host_id),0)::bigint,
    coalesce(sum(g.coin_value) filter(where g.recipient_id=pk.opponent_id),0)::bigint into hs,os
   from public.gift_receipts g where g.room_id=p_room and g.created_at>=pk.starts_at and g.created_at<pk.ends_at
   and g.recipient_id in(pk.host_id,pk.opponent_id) and g.coin_value>0 and g.crystal_value=0 and not g.system_spend;
   update private.room_pk_sessions set status='completed',host_score=hs,opponent_score=os,version=version+1 where id=pk.id and version=pk.version and status='active';
   select * into pk from private.room_pk_sessions where room_id=p_room order by created_at desc,id desc limit 1;
  elsif pk.status in('pending','active') and (not pk.host_id=any(eligible_ids) or not pk.opponent_id=any(eligible_ids)) then
   update private.room_pk_sessions set status='cancelled',version=version+1 where id=pk.id and version=pk.version and status in('pending','active');
   select * into pk from private.room_pk_sessions where room_id=p_room order by created_at desc,id desc limit 1;
  end if;
 end if;

 if not replay and p_action='start_pk' then
  if not can_start then raise exception 'Only the room host can invite a PK opponent';end if;
  if coalesce(p_payload->>'opponentId','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'Choose a seated opponent';end if;
  opponent:=(p_payload->>'opponentId')::uuid;
  if opponent=u or not opponent=any(seated_ids) or not u=any(seated_ids) then raise exception 'Both PK players must be visibly seated in this room';end if;
  if coalesce(p_payload->>'duration','180') not in('60','180','300') then raise exception 'Choose a 1, 3 or 5 minute PK';end if;
  seconds:=coalesce((p_payload->>'duration')::integer,180);
  if pk.status in('pending','active') then raise exception 'A PK is already open in this room';end if;
  if exists(select 1 from private.room_pk_sessions where room_id=p_room and created_at>v_now-interval '10 seconds') then raise exception 'Wait 10 seconds before another PK invitation';end if;
  if (select count(*) from private.room_pk_sessions where room_id=p_room and created_at>v_now-interval '1 hour')>=20 then raise exception 'This room has reached 20 PK invitations this hour';end if;
  insert into private.room_pk_sessions(room_id,host_id,opponent_id,duration,created_at,expires_at)
  values(p_room,u,opponent,seconds,v_now,v_now+interval '60 seconds') returning * into pk;
 elsif not replay and p_action in('accept_pk','decline_pk','cancel_pk') then
  if coalesce(p_payload->>'pkId','')!~*'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  or coalesce(p_payload->>'version','')!~'^[0-9]{1,18}$' then raise exception 'PK changed. Refresh and try again';end if;
  pk_id:=(p_payload->>'pkId')::uuid;requested_version:=(p_payload->>'version')::bigint;
  if pk.id is null or pk.id<>pk_id or pk.version<>requested_version then raise exception 'PK changed. Refresh and try again';end if;
  if p_action in('accept_pk','decline_pk') then
   if u<>pk.opponent_id then raise exception 'Only the invited opponent can answer this PK';end if;
   if pk.status<>'pending' then raise exception 'This PK invitation is no longer open';end if;
   if p_action='accept_pk' then
    if not pk.host_id=any(seated_ids) or not pk.opponent_id=any(seated_ids) then raise exception 'Both PK players must be visibly seated in this room';end if;
    update private.room_pk_sessions set status='active',starts_at=v_now,ends_at=v_now+make_interval(secs=>pk.duration),version=version+1 where id=pk.id returning * into pk;
   else
    update private.room_pk_sessions set status='declined',version=version+1 where id=pk.id returning * into pk;
   end if;
  else
   if u not in(pk.host_id,pk.opponent_id) then raise exception 'Only the PK players can cancel this PK';end if;
   if pk.status not in('pending','active') then raise exception 'This PK has already ended';end if;
   update private.room_pk_sessions set status='cancelled',version=version+1 where id=pk.id returning * into pk;
  end if;
 elsif not replay and p_action='draw' then
  if not manager then raise exception 'Only the room host or an admin can draw';end if;
  if n<2 then raise exception 'At least two eligible members are needed for a free draw';end if;
  if exists(select 1 from private.room_free_draws where room_id=p_room and created_at>v_now-interval '10 seconds') then raise exception 'Wait 10 seconds before the next free draw';end if;
  -- Four cryptographic bytes with rejection sampling avoid modulo bias.
  ceiling:=4294967296-(4294967296 % n);
  loop
   raw:=extensions.gen_random_bytes(4);
   sample:=get_byte(raw,0)::bigint*16777216+get_byte(raw,1)::bigint*65536+get_byte(raw,2)::bigint*256+get_byte(raw,3)::bigint;
   exit when sample<ceiling;
  end loop;
  winner:=eligible_ids[(sample % n)::integer+1];
  insert into private.room_free_draws(room_id,drawn_by,winner_id,participant_count,created_at)
   values(p_room,u,winner,n,v_now) returning * into d;
 end if;

 if p_action<>'get' and not replay then
  insert into private.room_activity_requests(room_id,actor_id,request_key,action,payload,pk_id,draw_id)
   values(p_room,u,key,p_action,p_payload-'requestKey',case when p_action<>'draw' then pk.id end,case when p_action='draw' then d.id end);
 end if;
 -- Exact retry payloads expire after 24 hours, well before nonce cleanup.
 -- Bounded indexed batches amortize retention without another scheduled worker.
 if p_action<>'get' then
  delete from private.room_activity_requests where (room_id,actor_id,request_key) in(
   select room_id,actor_id,request_key from private.room_activity_requests
   where room_id=p_room and created_at<v_now-interval '30 days' order by created_at limit 200);
  delete from private.room_pk_sessions where id in(
   select s.id from private.room_pk_sessions s where s.room_id=p_room and s.created_at<v_now-interval '30 days'
   and s.status not in('pending','active')
   and s.id<>(select x.id from private.room_pk_sessions x where x.room_id=p_room order by x.created_at desc,x.id desc limit 1)
   and not exists(select 1 from private.room_activity_requests q where q.pk_id=s.id)
   order by s.created_at limit 20);
  delete from private.room_free_draws where id in(
   select s.id from private.room_free_draws s where s.room_id=p_room and s.created_at<v_now-interval '30 days'
   and s.id<>(select x.id from private.room_free_draws x where x.room_id=p_room order by x.created_at desc,x.id desc limit 1)
   and not exists(select 1 from private.room_activity_requests q where q.draw_id=s.id)
   order by s.created_at limit 20);
 end if;
 if replay and req.pk_id is not null then select * into pk from private.room_pk_sessions where id=req.pk_id;end if;
 if replay and req.draw_id is not null then select * into d from private.room_free_draws where id=req.draw_id;end if;
 if d.id is null then select * into d from private.room_free_draws where room_id=p_room order by created_at desc,id desc limit 1;end if;

 if pk.id is not null and not private.room_staff_hidden(p_room,pk.host_id) and not private.room_staff_hidden(p_room,pk.opponent_id) then
  hs:=pk.host_score;os:=pk.opponent_score;
  if pk.status='active' then
   select coalesce(sum(g.coin_value) filter(where g.recipient_id=pk.host_id),0)::bigint,
    coalesce(sum(g.coin_value) filter(where g.recipient_id=pk.opponent_id),0)::bigint into hs,os
   from public.gift_receipts g where g.room_id=p_room and g.created_at>=pk.starts_at and g.created_at<least(pk.ends_at,v_now)
   and g.recipient_id in(pk.host_id,pk.opponent_id) and g.coin_value>0 and g.crystal_value=0 and not g.system_spend;
  end if;
  pk_json:=jsonb_build_object('id',pk.id,'status',pk.status,'host',(select jsonb_build_object('id',id,'name',left(display_name,128),'avatar_url',avatar_url,'score',hs) from public.profiles where id=pk.host_id),
   'opponent',(select jsonb_build_object('id',id,'name',left(display_name,128),'avatar_url',avatar_url,'score',os) from public.profiles where id=pk.opponent_id),
   'startsAt',pk.starts_at,'endsAt',pk.ends_at,'expiresAt',pk.expires_at,'duration',pk.duration,'version',pk.version);
 end if;
 if d.id is not null and not private.room_staff_hidden(p_room,d.winner_id) then
  draw_json:=jsonb_build_object('id',d.id,'winner',(select jsonb_build_object('id',id,'name',left(display_name,128),'avatar_url',avatar_url) from public.profiles where id=d.winner_id),
   'createdAt',d.created_at,'participantCount',d.participant_count);
 end if;
 return jsonb_build_object('serverTime',v_now,'canManage',manager,'canStartPk',can_start,'eligible',eligible,'eligibleCount',n,'pk',pk_json,'draw',draw_json);
end;$$;
revoke all on function private.room_activity_impl(uuid,text,jsonb) from public,anon;
grant execute on function private.room_activity_impl(uuid,text,jsonb) to authenticated;

create function public.room_activity(p_room uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$select private.room_activity_impl(p_room,p_action,p_payload);$$;
revoke all on function public.room_activity(uuid,text,jsonb) from public,anon;
grant execute on function public.room_activity(uuid,text,jsonb) to authenticated;
comment on function public.room_activity(uuid,text,jsonb) is 'Authenticated room activities: consent-based PK gift score and free participant draw. No entry fee, wallet prize, or payout. Poll only while an activity panel is open.';
commit;
