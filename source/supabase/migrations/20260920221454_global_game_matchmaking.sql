begin;
-- Global tables reuse the private engine, entries and wallet ledger. They are
-- deliberately not rooms: joining a game never creates a room or opens a mic.
alter table private.game_hub_matches alter column room_id drop not null;
alter table private.game_hub_matches add column scope text not null default 'room' check(scope in ('room','global'));
alter table private.game_hub_matches add constraint game_hub_scope_room check((scope='room' and room_id is not null) or (scope='global' and room_id is null));
alter table private.game_hub_matches drop constraint game_hub_matches_game_key_check;
alter table private.game_hub_matches add constraint game_hub_matches_game_key_check check(game_key in ('chess','jackaroo','connect4','reversi','dots','tictactoe','carrom','draw','spy','ludo','snakes','dominoes','checkers','mancala','memory','seabattle','crazy8','hearts','spades','dice','fruit','greedy','roulette','mines','pool'));

create table private.game_match_queue (
 ticket_id uuid primary key,
 user_id uuid not null references public.profiles(id) on delete cascade,
 game_key text not null,
 currency text not null check(currency in ('free','coins','crystals')),
 price integer not null check(price>=0),
 seats integer not null check(seats in (2,4)),
 status text not null default 'waiting' check(status in ('waiting','matched','cancelled','expired','completed')),
 match_id uuid references private.game_hub_matches(id) on delete cascade,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '75 seconds'
);
create unique index game_queue_one_active on private.game_match_queue(user_id) where status in ('waiting','matched');
create index game_queue_matching on private.game_match_queue(game_key,currency,price,created_at) where status='waiting';
create index game_queue_user_recent on private.game_match_queue(user_id,created_at desc);
create index game_queue_match on private.game_match_queue(match_id);
create table private.game_match_presence (
 match_id uuid not null references private.game_hub_matches(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 last_seen_at timestamptz not null default now(),
 primary key(match_id,user_id)
);
create index game_presence_user on private.game_match_presence(user_id);
alter table private.game_match_queue enable row level security;
alter table private.game_match_presence enable row level security;
revoke all on private.game_match_queue,private.game_match_presence from public,anon,authenticated;

create function private.game_account_allowed(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=p_user)
 and not exists(select 1 from public.account_controls where user_id=p_user and status<>'active')
 and not private.live_restricted(p_user,'GLOBAL_ACCOUNT');
$$;
revoke all on function private.game_account_allowed(uuid) from public,anon,authenticated;
create or replace function private.game_hub_access(p_room uuid,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.game_account_allowed(p_user) then raise exception 'Account unavailable';end if;
 if not exists(select 1 from public.rooms r where r.id=p_room and r.is_live and r.games_enabled and
 (r.created_by=p_user or exists(select 1 from public.room_members m where m.room_id=p_room and m.user_id=p_user and m.last_seen_at>now()-interval '90 seconds'))) then raise exception 'Join a live room with games enabled';end if;
 if private.live_restricted(p_user,'ROOM_ACCESS',p_room) or exists(select 1 from public.room_bans where room_id=p_room and user_id=p_user and (expires_at is null or expires_at>now())) then raise exception 'Room access is blocked';end if;
end;$$;
create function private.game_player_count(p_game text) returns integer language sql immutable set search_path='' as $$
 select case when p_game in ('jackaroo','draw','spy','ludo','hearts','spades') then 4
 when p_game in ('chess','connect4','reversi','dots','tictactoe','carrom','snakes','dominoes','checkers','mancala','memory','seabattle','crazy8','dice','fruit','greedy','roulette','mines','pool') then 2 else null end;
$$;
revoke all on function private.game_player_count(text) from public,anon,authenticated;

-- One match lock protects cancellation/refunds across sweep, requests and deletion.
create or replace function private.game_hub_cancel(p_id uuid,p_stale boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare g private.game_hub_matches%rowtype; r uuid; e private.game_hub_entries%rowtype; b bigint;
begin
 select coalesce(room_id,id) into r from private.game_hub_matches where id=p_id;
 if r is null then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended(r::text,861));
 select * into g from private.game_hub_matches where id=p_id for update;
 if g.status not in ('lobby','running') then return false;end if;
 if p_stale and g.updated_at>now()-interval '10 minutes' and
  not (g.scope='global' and exists(select 1 from private.game_match_presence where match_id=g.id and last_seen_at<now()-interval '2 minutes')) then return false;end if;
 perform 1 from public.wallets where user_id in (select user_id from private.game_hub_entries where match_id=g.id) order by user_id for update;
 for e in select * from private.game_hub_entries where match_id=g.id and not refunded order by user_id loop
  if e.currency='coins' then update public.wallets set coins=coins+e.amount,updated_at=now() where user_id=e.user_id returning coins into b;
  else update public.wallets set crystals=crystals+e.amount,updated_at=now() where user_id=e.user_id returning crystals into b;end if;
  insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id)
   values(e.user_id,e.currency,e.amount,b,'game_entry_refund','game_match',g.id::text);
  update private.game_hub_entries set refunded=true where match_id=e.match_id and user_id=e.user_id;
 end loop;
 update private.game_hub_matches set status='cancelled',state=state||jsonb_build_object('result','Table disconnected or closed — entries refunded','winners','[]'::jsonb),version=version+1,updated_at=now() where id=g.id;
 update private.game_match_queue set status='completed' where match_id=g.id and status='matched';
 return true;
end;$$;

create or replace function private.game_hub_sweep() returns integer language plpgsql security definer set search_path='' as $$
declare g record; n integer:=0;
begin
 update private.game_match_queue set status='expired' where status='waiting' and expires_at<=now();
 for g in select id from private.game_hub_matches m where status in ('lobby','running') and
  (updated_at<now()-interval '10 minutes' or (scope='global' and exists(select 1 from private.game_match_presence p where p.match_id=m.id and p.last_seen_at<now()-interval '2 minutes')))
  order by coalesce(room_id,id) limit 200 loop
  if private.game_hub_cancel(g.id,true) then n:=n+1;end if;
 end loop;
 return n;
end;$$;

-- All queue writers share a short database transaction lock. No network calls
-- occur while held. A unique active-ticket index is the second line of defense.
create function private.game_matchmake(p_user uuid,p_operation text,p_request uuid default null,p_ticket uuid default null,p_game text default null,p_currency text default null,p_price integer default null,p_initial jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare q private.game_match_queue%rowtype; candidate private.game_match_queue%rowtype; cfg private.game_hub_settings%rowtype; g private.game_hub_matches%rowtype;
 ids uuid[]:='{}'; tickets uuid[]:='{}'; uid uuid; n integer; calls integer; balance bigint; new_match_id uuid; selected_players jsonb; found_count integer;
begin
 if not private.game_account_allowed(p_user) then raise exception 'Account access restricted';end if;
 if p_operation is null or p_operation not in ('join','status','cancel') then raise exception 'Invalid matchmaking action';end if;
 if p_operation in ('join','cancel') and p_request is null then raise exception 'A request ID is required';end if;
 insert into private.game_hub_rate(user_id,requests) values(p_user,1) on conflict(user_id) do update set
 requests=case when private.game_hub_rate.window_start<now()-interval '1 minute' then 1 else private.game_hub_rate.requests+1 end,
 window_start=case when private.game_hub_rate.window_start<now()-interval '1 minute' then now() else private.game_hub_rate.window_start end returning requests into calls;
 if calls>120 then raise exception 'Too many game requests. Wait a minute.';end if;
 perform pg_advisory_xact_lock(862,1);
 select * into cfg from private.game_hub_settings where singleton for share;
 perform private.game_hub_sweep();
 if p_operation='join' then
  select * into q from private.game_match_queue where ticket_id=p_request;
  if q.ticket_id is not null and (q.user_id<>p_user or q.game_key is distinct from p_game or q.currency is distinct from p_currency or q.price is distinct from p_price) then raise exception 'Invalid request ID';end if;
  if q.ticket_id is null then
   select * into q from private.game_match_queue where user_id=p_user and status in ('waiting','matched') order by created_at desc limit 1;
   if q.ticket_id is not null then
    if q.game_key is distinct from p_game or q.currency is distinct from p_currency or q.price is distinct from p_price then raise exception 'Leave your active search or table first';end if;
   else
    n:=private.game_player_count(p_game);
    if n is null or p_currency is null or p_currency not in ('free','coins','crystals') then raise exception 'Choose an available game and mode';end if;
    if p_currency<>'free' and not cfg.paid_enabled then raise exception 'Paid entry is not enabled; choose Free';end if;
    if p_price is distinct from (case p_currency when 'coins' then cfg.coin_entry when 'crystals' then cfg.crystal_entry else 0 end) then raise exception 'Entry price changed; review it again';end if;
    if jsonb_typeof(p_initial) is distinct from 'object' or octet_length(p_initial::text)>65536 then raise exception 'Game engine state required';end if;
    if p_currency<>'free' and not exists(select 1 from public.wallets where user_id=p_user and (case p_currency when 'coins' then coins else crystals end)>=p_price) then raise exception 'Insufficient % for this entry',p_currency;end if;
    insert into private.game_match_queue(ticket_id,user_id,game_key,currency,price,seats) values(p_request,p_user,p_game,p_currency,p_price,n) returning * into q;
   end if;
  end if;
 elsif p_ticket is not null then
  select * into q from private.game_match_queue where ticket_id=p_ticket and user_id=p_user;
  if q.ticket_id is null then raise exception 'Search not found';end if;
 else
  if p_operation='cancel' then raise exception 'Choose the search to cancel';end if;
  select * into q from private.game_match_queue where user_id=p_user order by (status in ('waiting','matched')) desc,created_at desc limit 1;
 end if;
 if q.status='waiting' and q.currency<>'free' and (not cfg.paid_enabled or q.price is distinct from (case q.currency when 'coins' then cfg.coin_entry else cfg.crystal_entry end)) then
  update private.game_match_queue set status='expired' where ticket_id=q.ticket_id returning * into q;
 end if;
 if p_operation='cancel' and q.status='waiting' then
  update private.game_match_queue set status='cancelled' where ticket_id=q.ticket_id returning * into q;
 elsif q.status='waiting' then
  update private.game_match_queue set expires_at=now()+interval '75 seconds' where ticket_id=q.ticket_id returning * into q;
 end if;
 -- A join may complete the queue. Status is a heartbeat, never an undisclosed fee.
 if p_operation='join' and q.status='waiting' then
  ids:=array[q.user_id];tickets:=array[q.ticket_id];
  for candidate in select * from private.game_match_queue where status='waiting' and expires_at>now() and game_key=q.game_key and currency=q.currency and price=q.price order by created_at,ticket_id loop
   if candidate.user_id=q.user_id then continue;end if;
   if not private.game_account_allowed(candidate.user_id) then update private.game_match_queue set status='expired' where ticket_id=candidate.ticket_id;continue;end if;
   if exists(select 1 from public.user_blocks where (blocker_id=candidate.user_id and blocked_id=any(ids)) or (blocked_id=candidate.user_id and blocker_id=any(ids))) then continue;end if;
   ids:=array_append(ids,candidate.user_id);tickets:=array_append(tickets,candidate.ticket_id);
   exit when cardinality(ids)=q.seats;
  end loop;
  if cardinality(ids)=q.seats then
   select array_agg(user_id order by created_at,ticket_id) into ids from private.game_match_queue where ticket_id=any(tickets);
   -- Recheck exact consent/prices and all balances at the moment matching starts.
   if q.currency<>'free' and (not cfg.paid_enabled or q.price is distinct from (case q.currency when 'coins' then cfg.coin_entry else cfg.crystal_entry end)) then raise exception 'Entry price changed; restart your search';end if;
   perform 1 from public.wallets where user_id=any(ids) order by user_id for update;
   if q.currency<>'free' then
    foreach uid in array ids loop
     if not exists(select 1 from public.wallets where user_id=uid and (case q.currency when 'coins' then coins else crystals end)>=q.price) then
      update private.game_match_queue set status='expired' where user_id=uid and status='waiting';
      -- Keep remaining willing players searching; no partial debits.
      ids:='{}';exit;
     end if;
    end loop;
   end if;
   if cardinality(ids)=q.seats then
    new_match_id:=gen_random_uuid();
    select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name) order by x.ord) into selected_players from unnest(ids) with ordinality x(id,ord) join public.profiles p on p.id=x.id;
    insert into private.game_hub_matches(id,room_id,scope,host_id,game_key,currency,price,status,players,state) values(new_match_id,null,'global',ids[1],q.game_key,q.currency,q.price,'running',selected_players,p_initial) returning * into g;
    foreach uid in array ids loop
     insert into private.game_match_presence(match_id,user_id) values(g.id,uid);
     if q.currency<>'free' then
      if q.currency='coins' then update public.wallets set coins=coins-q.price,updated_at=now() where user_id=uid returning coins into balance;
      else update public.wallets set crystals=crystals-q.price,updated_at=now() where user_id=uid returning crystals into balance;end if;
      insert into private.game_hub_entries(match_id,user_id,currency,amount) values(g.id,uid,q.currency,q.price);
      insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata) values(uid,q.currency,-q.price,balance,'game_entry','game_match',g.id::text,jsonb_build_object('game',q.game_key,'scope','global'));
     end if;
    end loop;
    update private.game_match_queue set status='matched',match_id=g.id where ticket_id=any(tickets);
   end if;
  end if;
  select * into q from private.game_match_queue where ticket_id=q.ticket_id;
 end if;
 if q.match_id is not null then
  select * into g from private.game_hub_matches where id=q.match_id;
  update private.game_match_presence set last_seen_at=now() where match_id=q.match_id and user_id=p_user and g.status='running';
  if g.status in ('finished','cancelled') and q.status='matched' then update private.game_match_queue set status='completed' where ticket_id=q.ticket_id returning * into q;end if;
 else g:=null;end if;
 select least(q.seats,count(*)::integer) into found_count from private.game_match_queue waiting where status='waiting' and expires_at>now() and game_key=q.game_key and currency=q.currency and price=q.price and not exists(select 1 from public.user_blocks where (blocker_id=p_user and blocked_id=waiting.user_id) or (blocked_id=p_user and blocker_id=waiting.user_id));
 return jsonb_build_object('settings',to_jsonb(cfg),'canHost',false,'match',case when g.id is null then null else to_jsonb(g) end,
 'queue',case when q.ticket_id is null then null else jsonb_build_object('ticketId',q.ticket_id,'status',q.status,'game',q.game_key,'currency',q.currency,'price',q.price,'playersFound',case when q.status='matched' then q.seats else found_count end,'playersNeeded',q.seats,'expiresAt',q.expires_at) end);
end;$$;
revoke all on function private.game_matchmake(uuid,text,uuid,uuid,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function private.game_matchmake(uuid,text,uuid,uuid,text,text,integer,jsonb) to service_role;
create function public.game_matchmake(p_user uuid,p_operation text,p_request uuid default null,p_ticket uuid default null,p_game text default null,p_currency text default null,p_price integer default null,p_initial jsonb default null) returns jsonb language sql security invoker set search_path='' as $$select private.game_matchmake(p_user,p_operation,p_request,p_ticket,p_game,p_currency,p_price,p_initial);$$;
revoke all on function public.game_matchmake(uuid,text,uuid,uuid,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.game_matchmake(uuid,text,uuid,uuid,text,text,integer,jsonb) to service_role;

create function private.game_global_load(p_match uuid,p_user uuid,p_request uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare g private.game_hub_matches%rowtype; cfg private.game_hub_settings%rowtype; calls integer;
begin
 if not private.game_account_allowed(p_user) then raise exception 'Account access restricted';end if;
 select * into g from private.game_hub_matches where id=p_match and scope='global' and players @> jsonb_build_array(jsonb_build_object('id',p_user));
 if g.id is null then raise exception 'Table not available to this account';end if;
 insert into private.game_hub_rate(user_id,requests) values(p_user,1) on conflict(user_id) do update set
 requests=case when private.game_hub_rate.window_start<now()-interval '1 minute' then 1 else private.game_hub_rate.requests+1 end,
 window_start=case when private.game_hub_rate.window_start<now()-interval '1 minute' then now() else private.game_hub_rate.window_start end returning requests into calls;
 if calls>120 then raise exception 'Too many game requests. Wait a minute.';end if;
 perform pg_advisory_xact_lock(hashtextextended(g.id::text,861));
 perform private.game_hub_cancel(g.id,true);
 update private.game_match_presence set last_seen_at=now() where match_id=g.id and user_id=p_user;
 select * into g from private.game_hub_matches where id=p_match;
 select * into cfg from private.game_hub_settings;
 return jsonb_build_object('match',to_jsonb(g),'settings',to_jsonb(cfg),'canHost',false,'repeated',exists(select 1 from private.game_hub_requests where user_id=p_user and request_id=p_request and match_id=p_match));
end;$$;
revoke all on function private.game_global_load(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function private.game_global_load(uuid,uuid,uuid) to service_role;
create function public.game_global_load(p_match uuid,p_user uuid,p_request uuid default null) returns jsonb language sql security invoker set search_path='' as $$select private.game_global_load(p_match,p_user,p_request);$$;
revoke all on function public.game_global_load(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.game_global_load(uuid,uuid,uuid) to service_role;

create function private.game_global_commit(p_match uuid,p_user uuid,p_request uuid,p_version integer,p_action text,p_next jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare g private.game_hub_matches%rowtype; uid uuid;
begin
 if not private.game_account_allowed(p_user) then raise exception 'Account access restricted';end if;
 if p_request is null or p_next is null or octet_length(p_next::text)>65536 then raise exception 'Invalid game request';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_match::text,861));
 select * into g from private.game_hub_matches where id=p_match and scope='global' for update;
 if g.id is null or not g.players @> jsonb_build_array(jsonb_build_object('id',p_user)) then raise exception 'Table not available to this account';end if;
 if exists(select 1 from private.game_hub_requests where user_id=p_user and request_id=p_request and match_id=p_match) then return to_jsonb(g);end if;
 if g.version is distinct from p_version then raise exception 'Game updated. Refresh and try again.';end if;
 if g.status<>'running' then raise exception 'This match is finished';end if;
 if p_action not in ('move','resign','timeout') or p_action is null then raise exception 'Global tables start automatically; use Resign to leave';end if;
 if p_next->>'id' is distinct from g.id::text or p_next->'players' is distinct from g.players or p_next->>'currency' is distinct from g.currency or (p_next->>'price')::integer is distinct from g.price or p_next->>'game_key' is distinct from g.game_key then raise exception 'Match identity cannot change';end if;
 if p_next->>'status' not in ('running','finished','cancelled') or jsonb_typeof(p_next->'state') is distinct from 'object' then raise exception 'Invalid match state';end if;
 for uid in select (p->>'id')::uuid from jsonb_array_elements(g.players)p loop
  if not private.game_account_allowed(uid) then
   perform private.game_hub_cancel(g.id,false);select * into g from private.game_hub_matches where id=p_match;return to_jsonb(g);
  end if;
 end loop;
 if p_action='timeout' then
  if not private.game_hub_cancel(g.id,true) then raise exception 'The turn has not timed out';end if;
 else
  if g.updated_at<now()-interval '10 minutes' or exists(select 1 from private.game_match_presence where match_id=g.id and last_seen_at<now()-interval '2 minutes') then raise exception 'Table disconnected; refresh to restore its state';end if;
  if p_next->>'status'='cancelled' then raise exception 'Only an expired table can be cancelled';end if;
  update private.game_hub_matches set state=p_next->'state',status=p_next->>'status',version=version+1,updated_at=now() where id=g.id returning * into g;
  update private.game_match_presence set last_seen_at=now() where match_id=g.id and user_id=p_user;
  if g.status='finished' then update private.game_match_queue set status='completed' where match_id=g.id and status='matched';end if;
 end if;
 select * into g from private.game_hub_matches where id=p_match;
 insert into private.game_hub_requests(user_id,request_id,match_id) values(p_user,p_request,g.id);
 return to_jsonb(g);
end;$$;
revoke all on function private.game_global_commit(uuid,uuid,uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function private.game_global_commit(uuid,uuid,uuid,integer,text,jsonb) to service_role;
create function public.game_global_commit(p_match uuid,p_user uuid,p_request uuid,p_version integer,p_action text,p_next jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.game_global_commit(p_match,p_user,p_request,p_version,p_action,p_next);$$;
revoke all on function public.game_global_commit(uuid,uuid,uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.game_global_commit(uuid,uuid,uuid,integer,text,jsonb) to service_role;
comment on table private.game_match_queue is 'Authenticated real-player matching. Entry charged atomically only when the complete table starts; no prizes, wagering, payouts or bots.';

create table private.game_hub_messages (
 id uuid primary key,
 match_id uuid not null references private.game_hub_matches(id) on delete cascade,
 sender_id uuid references public.profiles(id) on delete set null,
 sender_name text not null,
 body text not null check(length(body) between 1 and 500),
 created_at timestamptz not null default now()
);
create index game_messages_recent on private.game_hub_messages(match_id,created_at desc);
create index game_messages_sender on private.game_hub_messages(sender_id,created_at desc);
alter table private.game_hub_messages enable row level security;
revoke all on private.game_hub_messages from public,anon,authenticated;
create function private.game_global_chat(p_match uuid,p_user uuid,p_request uuid default null,p_body text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare g private.game_hub_matches%rowtype; b text:=btrim(p_body); result jsonb;
begin
 if not private.game_account_allowed(p_user) then raise exception 'Account access restricted';end if;
 select * into g from private.game_hub_matches where id=p_match and scope='global' and players @> jsonb_build_array(jsonb_build_object('id',p_user));
 if g.id is null then raise exception 'Table not available to this account';end if;
 if p_body is not null then
  if p_request is null or b is null or length(b) not between 1 and 500 then raise exception 'Messages must contain 1–500 characters';end if;
  if private.live_restricted(p_user,'GLOBAL_CHAT') then raise exception 'Your chat access is temporarily restricted.';end if;
  if g.status<>'running' then raise exception 'This match is finished';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,863));
  if exists(select 1 from private.game_hub_messages where id=p_request and (match_id<>p_match or sender_id is distinct from p_user)) then raise exception 'Invalid message request';end if;
  if not exists(select 1 from private.game_hub_messages where id=p_request) then
   if (select count(*) from private.game_hub_messages where sender_id=p_user and created_at>now()-interval '10 seconds')>=6 then raise exception 'Messages are being sent too quickly';end if;
   insert into private.game_hub_messages(id,match_id,sender_id,sender_name,body) values(p_request,p_match,p_user,(select display_name from public.profiles where id=p_user),b);
  end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'senderId',sender_id,'senderName',case when sender_id is null then 'Deleted member' else sender_name end,'body',body,'createdAt',created_at) order by created_at),'[]'::jsonb) into result from
 (select * from private.game_hub_messages where match_id=p_match and not exists(select 1 from public.user_blocks where (blocker_id=p_user and blocked_id=sender_id) or (blocked_id=p_user and blocker_id=sender_id)) order by created_at desc limit 50)m;
 return result;
end;$$;
revoke all on function private.game_global_chat(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.game_global_chat(uuid,uuid,uuid,text) to service_role;
create function public.game_global_chat(p_match uuid,p_user uuid,p_request uuid default null,p_body text default null) returns jsonb language sql security invoker set search_path='' as $$select private.game_global_chat(p_match,p_user,p_request,p_body);$$;
revoke all on function public.game_global_chat(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.game_global_chat(uuid,uuid,uuid,text) to service_role;
create function private.game_global_voice_state(p_match uuid,p_user uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;
begin
 v:=private.game_global_load(p_match,p_user,null);
 if v->'match'->>'status' is distinct from 'running' then raise exception 'This match is finished';end if;
 return jsonb_build_object('uid',(select public_id from public.profiles where id=p_user),'canPublish',not private.live_restricted(p_user,'GLOBAL_MIC'));
end;$$;
revoke all on function private.game_global_voice_state(uuid,uuid) from public,anon,authenticated;
grant execute on function private.game_global_voice_state(uuid,uuid) to service_role;
create function public.game_global_voice_state(p_match uuid,p_user uuid) returns jsonb language sql security invoker set search_path='' as $$select private.game_global_voice_state(p_match,p_user);$$;
revoke all on function public.game_global_voice_state(uuid,uuid) from public,anon,authenticated;
grant execute on function public.game_global_voice_state(uuid,uuid) to service_role;
notify pgrst,'reload schema';

commit;
