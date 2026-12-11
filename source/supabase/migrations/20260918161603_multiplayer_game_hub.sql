begin;

-- Only the authenticated Edge rules engine may read full matches (including hands).
create table private.game_hub_settings (
 singleton boolean primary key default true check(singleton),
 paid_enabled boolean not null default false,
 coin_entry integer not null default 10 check(coin_entry between 1 and 1000),
 crystal_entry integer not null default 1 check(crystal_entry between 1 and 1000)
);
insert into private.game_hub_settings(singleton) values(true);
create table private.game_hub_rate (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 window_start timestamptz not null default now(), requests integer not null default 0
);
alter table private.game_hub_rate enable row level security;
revoke all on private.game_hub_rate from public,anon,authenticated;
create table private.game_hub_matches (
 id uuid primary key, room_id uuid not null references public.rooms(id) on delete cascade,
 host_id uuid not null references public.profiles(id) on delete cascade,
 game_key text not null check(game_key in ('chess','jackaroo','connect4','reversi','dots','tictactoe')),
 currency text not null check(currency in ('free','coins','crystals')), price integer not null check(price>=0),
 status text not null check(status in ('lobby','running','finished','cancelled')),
 players jsonb not null, state jsonb not null, version integer not null default 1,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index game_hub_recent on private.game_hub_matches(room_id,created_at desc);
create unique index game_hub_one_active on private.game_hub_matches(room_id) where status in ('lobby','running');
create index game_hub_host on private.game_hub_matches(host_id);
create table private.game_hub_requests (
 user_id uuid not null references public.profiles(id) on delete cascade, request_id uuid not null,
 match_id uuid not null references private.game_hub_matches(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(user_id,request_id)
);
create index game_hub_requests_match on private.game_hub_requests(match_id);
create table private.game_hub_entries (
 match_id uuid not null references private.game_hub_matches(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 currency text not null check(currency in ('coins','crystals')), amount integer not null check(amount>0),
 refunded boolean not null default false, primary key(match_id,user_id)
);
create index game_hub_entries_user on private.game_hub_entries(user_id);
alter table private.game_hub_matches enable row level security;
alter table private.game_hub_requests enable row level security;
alter table private.game_hub_entries enable row level security;
alter table private.game_hub_settings enable row level security;
revoke all on private.game_hub_matches,private.game_hub_requests,private.game_hub_entries,private.game_hub_settings from public,anon,authenticated;

create function private.game_hub_access(p_room uuid,p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=p_user) or exists(select 1 from public.account_controls where user_id=p_user and status<>'active') then raise exception 'Account unavailable';end if;
 if not exists(select 1 from public.rooms r where r.id=p_room and r.is_live and r.games_enabled and
 (r.created_by=p_user or exists(select 1 from public.room_members m where m.room_id=p_room and m.user_id=p_user and m.last_seen_at>now()-interval '90 seconds'))) then raise exception 'Join a live room with games enabled';end if;
 if exists(select 1 from public.room_bans where room_id=p_room and user_id=p_user and (expires_at is null or expires_at>now())) then raise exception 'Room access is blocked';end if;
end;$$;
revoke all on function private.game_hub_access(uuid,uuid) from public,anon,authenticated;

create function private.game_hub_load(p_room uuid,p_user uuid,p_request uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare g private.game_hub_matches%rowtype; cfg private.game_hub_settings%rowtype; repeated boolean; calls integer;
begin
 perform private.game_hub_access(p_room,p_user);
 insert into private.game_hub_rate(user_id,requests)values(p_user,1) on conflict(user_id) do update
 set requests=case when private.game_hub_rate.window_start<now()-interval '1 minute' then 1 else private.game_hub_rate.requests+1 end,
 window_start=case when private.game_hub_rate.window_start<now()-interval '1 minute' then now() else private.game_hub_rate.window_start end returning requests into calls;
 if calls>120 then raise exception 'Too many game requests. Wait a minute.';end if;
 select * into cfg from private.game_hub_settings;
 select * into g from private.game_hub_matches where room_id=p_room order by created_at desc limit 1;
 repeated:=exists(select 1 from private.game_hub_requests where user_id=p_user and request_id=p_request);
 return jsonb_build_object('match',case when g.id is null then null else to_jsonb(g) end,'settings',to_jsonb(cfg),'repeated',repeated,
 'canHost',exists(select 1 from public.rooms where id=p_room and created_by=p_user) or coalesce(private.room_member_rank(p_room,p_user),0)>=2);
end;$$;
revoke all on function private.game_hub_load(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function private.game_hub_load(uuid,uuid,uuid) to service_role;
create function public.game_hub_load(p_room uuid,p_user uuid,p_request uuid default null) returns jsonb language sql security invoker set search_path='' as $$select private.game_hub_load(p_room,p_user,p_request);$$;
revoke all on function public.game_hub_load(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.game_hub_load(uuid,uuid,uuid) to service_role;

-- CAS + request id + ordered wallet locks make retries and concurrent starts safe.
-- State is accepted ONLY from the service role after the Edge engine validates a move.
create function private.game_hub_commit(p_room uuid,p_user uuid,p_request uuid,p_previous uuid,p_version integer,p_action text,p_next jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g private.game_hub_matches%rowtype; cfg private.game_hub_settings%rowtype; v_id uuid; v_uid uuid; v_balance bigint; e private.game_hub_entries%rowtype; ids uuid[]; count_players integer;
begin
 perform private.game_hub_access(p_room,p_user);
 if p_request is null or p_next is null or octet_length(p_next::text)>65536 then raise exception 'Invalid game request';end if;
 if private.room_staff_hidden(p_room,p_user) then raise exception 'Become visible before playing';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,861));
 perform private.game_hub_access(p_room,p_user);
 select * into g from private.game_hub_matches where room_id=p_room order by created_at desc limit 1 for update;
 if exists(select 1 from private.game_hub_requests where user_id=p_user and request_id=p_request) then return to_jsonb(g);end if;
 if g.id is distinct from p_previous or (g.id is not null and g.version is distinct from p_version) then raise exception 'Game updated. Refresh and try again.';end if;
 select * into cfg from private.game_hub_settings;
 if p_action='create' then
  if not (exists(select 1 from public.rooms where id=p_room and created_by=p_user) or coalesce(private.room_member_rank(p_room,p_user),0)>=2) then raise exception 'Only the room host can open a table';end if;
  if g.status in ('lobby','running') then raise exception 'Finish the active table first';end if;
  if p_next->>'currency' not in ('free','coins','crystals') then raise exception 'Invalid currency';end if;
  if p_next->>'currency'<>'free' and not cfg.paid_enabled then raise exception 'Paid entry is not enabled; choose Free';end if;
  if (p_next->>'price')::integer is distinct from (case p_next->>'currency' when 'coins' then cfg.coin_entry when 'crystals' then cfg.crystal_entry else 0 end) then raise exception 'Entry price changed; review it again';end if;
  insert into private.game_hub_matches(id,room_id,host_id,game_key,currency,price,status,players,state)
  values((p_next->>'id')::uuid,p_room,p_user,p_next->>'game_key',p_next->>'currency',
   case p_next->>'currency' when 'coins' then cfg.coin_entry when 'crystals' then cfg.crystal_entry else 0 end,
   'lobby',jsonb_build_array(jsonb_build_object('id',p_user,'name',(select display_name from public.profiles where id=p_user))),p_next->'state') returning * into g;
 else
  if g.id is null or g.status not in ('lobby','running') then raise exception 'No active table';end if;
  if p_action not in ('join','leave','start','move','resign','cancel','timeout') then raise exception 'Unknown game action';end if;
  if p_action='start' and p_user<>g.host_id then raise exception 'Table host required';end if;
  if p_action='cancel' and p_user<>g.host_id and not (exists(select 1 from public.rooms where id=p_room and created_by=p_user) or coalesce(private.room_member_rank(p_room,p_user),0)>=2) then raise exception 'Table host required';end if;
  if p_action='timeout' and now()<g.updated_at+interval '10 minutes' then raise exception 'The turn has not timed out';end if;
  if p_next->>'status' not in ('lobby','running','finished','cancelled') or jsonb_typeof(p_next->'players')<>'array' then raise exception 'Invalid match state';end if;
  if p_action='join' then
   if g.status<>'lobby' then raise exception 'Wait for the next table';end if;
   if g.currency<>'free' and not cfg.paid_enabled then raise exception 'Paid entry is disabled';end if;
  end if;
  if p_action='start' then
   if g.status<>'lobby' then raise exception 'Match already started';end if;
   select array_agg((p->>'id')::uuid order by p->>'id'),count(distinct p->>'id') into ids,count_players from jsonb_array_elements(g.players)p;
   if count_players<>(case when g.game_key='jackaroo' then 4 else 2 end) then raise exception 'Fill all seats first';end if;
   foreach v_uid in array ids loop perform private.game_hub_access(p_room,v_uid);end loop;
   if g.currency<>'free' then
    if not cfg.paid_enabled then raise exception 'Paid entry is disabled';end if;
    perform 1 from public.wallets where user_id=any(ids) order by user_id for update;
    foreach v_uid in array ids loop
     v_balance:=null;
     if g.currency='coins' then update public.wallets set coins=coins-g.price,updated_at=now() where user_id=v_uid and coins>=g.price returning coins into v_balance;
     else update public.wallets set crystals=crystals-g.price,updated_at=now() where user_id=v_uid and crystals>=g.price returning crystals into v_balance;end if;
     if v_balance is null then raise exception 'A player has insufficient %; no players were charged',g.currency;end if;
     insert into private.game_hub_entries(match_id,user_id,currency,amount) values(g.id,v_uid,g.currency,g.price);
     insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
     values(v_uid,g.currency,-g.price,v_balance,'game_entry','game_match',g.id::text,jsonb_build_object('game',g.game_key));
    end loop;
   end if;
  end if;
  -- Administrative cancellation and abandoned matches refund every captured entry.
  if p_next->>'status'='cancelled' then
   perform 1 from public.wallets where user_id in (select user_id from private.game_hub_entries where match_id=g.id) order by user_id for update;
   for e in select * from private.game_hub_entries where match_id=g.id and not refunded loop
    if e.currency='coins' then update public.wallets set coins=coins+e.amount,updated_at=now() where user_id=e.user_id returning coins into v_balance;
    else update public.wallets set crystals=crystals+e.amount,updated_at=now() where user_id=e.user_id returning crystals into v_balance;end if;
    insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id)
     values(e.user_id,e.currency,e.amount,v_balance,'game_entry_refund','game_match',g.id::text);
    update private.game_hub_entries set refunded=true where match_id=e.match_id and user_id=e.user_id;
   end loop;
  end if;
  update private.game_hub_matches set state=p_next->'state',players=p_next->'players',status=p_next->>'status',version=version+1,updated_at=now() where id=g.id returning * into g;
 end if;
 insert into private.game_hub_requests(user_id,request_id,match_id) values(p_user,p_request,g.id);
 return to_jsonb(g);
end;$$;
revoke all on function private.game_hub_commit(uuid,uuid,uuid,uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function private.game_hub_commit(uuid,uuid,uuid,uuid,integer,text,jsonb) to service_role;
create function public.game_hub_commit(p_room uuid,p_user uuid,p_request uuid,p_previous uuid,p_version integer,p_action text,p_next jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.game_hub_commit(p_room,p_user,p_request,p_previous,p_version,p_action,p_next);$$;
revoke all on function public.game_hub_commit(uuid,uuid,uuid,uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.game_hub_commit(uuid,uuid,uuid,uuid,integer,text,jsonb) to service_role;
comment on table private.game_hub_settings is 'Entry tickets only. No wagering, prizes, payouts or client-written balances. Paid modes are disabled until operator release review.';

-- Refunds also run when the room ends, is deleted, or the scheduled presence
-- worker finds an abandoned table. A player need not stay connected to recover.
create function private.game_hub_cancel(p_id uuid,p_stale boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare g private.game_hub_matches%rowtype; r uuid; e private.game_hub_entries%rowtype; b bigint;
begin
 select room_id into r from private.game_hub_matches where id=p_id;
 if r is null then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended(r::text,861));
 select * into g from private.game_hub_matches where id=p_id for update;
 if g.status not in ('lobby','running') or (p_stale and g.updated_at>now()-interval '10 minutes') then return false;end if;
 perform 1 from public.wallets where user_id in (select user_id from private.game_hub_entries where match_id=g.id) order by user_id for update;
 for e in select * from private.game_hub_entries where match_id=g.id and not refunded loop
  if e.currency='coins' then update public.wallets set coins=coins+e.amount,updated_at=now() where user_id=e.user_id returning coins into b;
  else update public.wallets set crystals=crystals+e.amount,updated_at=now() where user_id=e.user_id returning crystals into b;end if;
  insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id)
   values(e.user_id,e.currency,e.amount,b,'game_entry_refund','game_match',g.id::text);
  update private.game_hub_entries set refunded=true where match_id=e.match_id and user_id=e.user_id;
 end loop;
 update private.game_hub_matches set status='cancelled',state=state||jsonb_build_object('result','Room closed or table inactive — entries refunded','winners','[]'::jsonb),version=version+1,updated_at=now() where id=g.id;
 return true;
end;$$;
revoke all on function private.game_hub_cancel(uuid,boolean) from public,anon,authenticated;
create function private.game_hub_room_closed() returns trigger language plpgsql security definer set search_path='' as $$
declare g record;
begin
 if tg_op='DELETE' or (old.is_live and not new.is_live) or (old.games_enabled and not new.games_enabled) then
  perform pg_advisory_xact_lock(hashtextextended(old.id::text,861));
  for g in select id from private.game_hub_matches where room_id=old.id and status in ('lobby','running') loop perform private.game_hub_cancel(g.id,false);end loop;
 end if;
 if tg_op='DELETE' then return old;else return new;end if;
end;$$;
revoke all on function private.game_hub_room_closed() from public,anon,authenticated;
create trigger game_hub_room_closed before update of is_live,games_enabled or delete on public.rooms for each row execute function private.game_hub_room_closed();
create function private.game_hub_account_deleted() returns trigger language plpgsql security definer set search_path='' as $$
declare g record;
begin
 for g in select id from private.game_hub_matches where status in ('lobby','running') and players @> jsonb_build_array(jsonb_build_object('id',old.id)) order by room_id loop
  perform private.game_hub_cancel(g.id,false);
 end loop;
 update private.game_hub_matches m set players=(select jsonb_agg(case when p->>'id'=old.id::text then jsonb_build_object('id','deleted','name','Deleted member') else p end order by ord)
  from jsonb_array_elements(m.players) with ordinality x(p,ord)),state=jsonb_set(state,'{result}','"Match ended"'::jsonb),version=version+1
 where players @> jsonb_build_array(jsonb_build_object('id',old.id));
 return old;
end;$$;
revoke all on function private.game_hub_account_deleted() from public,anon,authenticated;
create trigger game_hub_account_deleted before delete on public.profiles for each row execute function private.game_hub_account_deleted();
create function private.game_hub_sweep() returns integer language plpgsql security definer set search_path='' as $$
declare g record; n integer:=0;
begin
 for g in select id from private.game_hub_matches where status in ('lobby','running') and updated_at<now()-interval '10 minutes' order by room_id limit 200 loop
  if private.game_hub_cancel(g.id,true) then n:=n+1;end if;
 end loop;
 return n;
end;$$;
revoke all on function private.game_hub_sweep() from public,anon,authenticated;
grant execute on function private.game_hub_sweep() to service_role;
create function public.game_hub_sweep() returns integer language sql security invoker set search_path='' as $$select private.game_hub_sweep();$$;
revoke all on function public.game_hub_sweep() from public,anon,authenticated;
grant execute on function public.game_hub_sweep() to service_role;
create index game_hub_abandoned on private.game_hub_matches(updated_at) where status in ('lobby','running');
commit;
