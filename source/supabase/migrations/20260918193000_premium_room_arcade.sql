-- Server-authoritative, free daily room arcade rewards.
-- Coins are virtual, non-transferable and have no cash value.
create table if not exists public.arcade_reward_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  game_key text not null check (game_key in ('fruit_party','greedy_wheel','carrom_clash','snugglee_roulette')),
  currency text not null default 'coins' check(currency in ('coins','crystals')),
  claim_date date not null default (now() at time zone 'utc')::date,
  coins integer not null check (coins between 1 and 50),
  created_at timestamptz not null default now(),
  unique(user_id,game_key,claim_date)
);
alter table public.arcade_reward_claims enable row level security;
grant select on public.arcade_reward_claims to authenticated;
drop policy if exists arcade_claims_own on public.arcade_reward_claims;
create policy arcade_claims_own on public.arcade_reward_claims for select to authenticated using(user_id=(select auth.uid()));

create or replace function public.claim_room_arcade_reward(p_room uuid,p_game text,p_currency text default 'coins')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  u uuid:=private.assert_active();
  reward integer;
  balance bigint;
  claim_id uuid;
begin
  if p_game not in ('fruit_party','greedy_wheel','carrom_clash','snugglee_roulette') then raise exception 'Unknown arcade game';end if;
  if p_currency not in ('coins','crystals') then raise exception 'Unknown reward currency';end if;
  if not exists(select 1 from public.rooms r join public.room_members m on m.room_id=r.id and m.user_id=u where r.id=p_room and r.is_live and r.games_enabled and m.last_seen_at>now()-interval '90 seconds') then raise exception 'Join a live room with games enabled';end if;
  if exists(select 1 from public.arcade_reward_claims where user_id=u and game_key=p_game and claim_date=(now() at time zone 'utc')::date) then raise exception 'Today’s reward was already collected for this game';end if;
  -- Deliberately small free rewards with a published 1–20 range; never debit a stake.
  reward:=case when random()<0.55 then 1+floor(random()*4)::integer when random()<0.88 then 5+floor(random()*6)::integer else 11+floor(random()*10)::integer end;
  insert into public.arcade_reward_claims(user_id,room_id,game_key,currency,coins) values(u,p_room,p_game,p_currency,reward) returning id into claim_id;
  insert into public.wallets(user_id) values(u) on conflict(user_id) do nothing;
  if p_currency='coins' then update public.wallets set coins=coins+reward,updated_at=now() where user_id=u returning coins into balance;
  else update public.wallets set crystals=crystals+reward,updated_at=now() where user_id=u returning crystals into balance;end if;
  insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata)
  values(u,p_currency,reward,balance,'Daily Snugglee Play reward','arcade_reward',claim_id::text,jsonb_build_object('game',p_game,'roomId',p_room,'cashValue',false));
  return jsonb_build_object('amount',reward,'currency',p_currency,'balance',balance,'game',p_game,'claimId',claim_id);
exception when unique_violation then raise exception 'Today’s reward was already collected for this game';
end;$$;
revoke all on function public.claim_room_arcade_reward(uuid,text,text) from public,anon;
grant execute on function public.claim_room_arcade_reward(uuid,text,text) to authenticated;
