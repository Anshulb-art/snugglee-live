begin;
-- Extend the engine and activate the requested Free/Coins/Crystals ticket modes.
-- Existing configured ticket prices are preserved; no wallet balances change here.
update private.game_hub_settings set paid_enabled=true where singleton;
alter table private.game_hub_matches drop constraint game_hub_matches_game_key_check;
alter table private.game_hub_matches add constraint game_hub_matches_game_key_check check(game_key in ('chess','jackaroo','connect4','reversi','dots','tictactoe','carrom','draw','spy','ludo','snakes','dominoes','checkers','mancala','memory','seabattle','crazy8','hearts','spades','dice','fruit','greedy','roulette','mines'));
create or replace function private.game_hub_commit(p_room uuid,p_user uuid,p_request uuid,p_previous uuid,p_version integer,p_action text,p_next jsonb)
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
   if count_players<>(case when g.game_key in ('jackaroo','draw','spy','ludo','hearts','spades') then 4 else 2 end) then raise exception 'Fill all seats first';end if;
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

commit;
