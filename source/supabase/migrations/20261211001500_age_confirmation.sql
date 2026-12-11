-- Age confirmation (18+). Step 1 of 2: safe to apply before the new app version is live.
-- Birth dates are private: stored outside public.profiles, which is readable by all members.

create table if not exists public.account_age_confirmations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  birth_date date,
  is_adult boolean not null,
  decided_at timestamptz not null default now()
);
alter table public.account_age_confirmations enable row level security;
revoke all on public.account_age_confirmations from anon, authenticated;
grant select on public.account_age_confirmations to authenticated;
drop policy if exists "age confirmation own read" on public.account_age_confirmations;
create policy "age confirmation own read" on public.account_age_confirmations
  for select to authenticated using (user_id = auth.uid());

alter table public.profiles add column if not exists age_confirmed boolean not null default false;

-- Only confirm_adult_age() or the service role may change profiles.age_confirmed.
create or replace function public.protect_profile_age_confirmed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.age_confirmed is distinct from old.age_confirmed
     and coalesce(current_setting('snugglee.age_confirm', true), '') <> '1'
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Age confirmation cannot be changed directly';
  end if;
  return new;
end $$;
drop trigger if exists protect_profile_age_confirmed on public.profiles;
create trigger protect_profile_age_confirmed before update of age_confirmed on public.profiles
  for each row execute function public.protect_profile_age_confirmed();

-- One decision per account. An under-18 answer is recorded and cannot be retried.
create or replace function public.confirm_adult_age(p_birth_date date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_today date := (now() at time zone 'utc')::date;
  v_existing public.account_age_confirmations%rowtype;
  v_adult boolean;
begin
  if v_user is null then
    raise exception using errcode = '42501', message = 'Sign in to continue';
  end if;
  if p_birth_date is null or p_birth_date > v_today or p_birth_date < v_today - interval '120 years' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_date');
  end if;

  select * into v_existing from public.account_age_confirmations where user_id = v_user for update;
  if found then
    return jsonb_build_object('ok', v_existing.is_adult,
      'reason', case when v_existing.is_adult then null else 'underage' end);
  end if;

  v_adult := p_birth_date <= (v_today - interval '18 years')::date;
  -- Keep the birth date only for adults; for a refusal only the decision is kept.
  insert into public.account_age_confirmations (user_id, birth_date, is_adult)
  values (v_user, case when v_adult then p_birth_date else null end, v_adult);

  if v_adult then
    perform set_config('snugglee.age_confirm', '1', true);
    update public.profiles set age_confirmed = true where id = v_user;
    perform set_config('snugglee.age_confirm', '', true);
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('ok', false, 'reason', 'underage');
end $$;
revoke all on function public.confirm_adult_age(date) from public, anon;
grant execute on function public.confirm_adult_age(date) to authenticated;
