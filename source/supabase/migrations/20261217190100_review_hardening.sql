-- Follow-ups from the 17 December review. Each step stands alone and can be
-- applied again without changing anything further.

begin;

-- 1. Translation cache
-- An earlier translate-message stored the public service's own notices (daily
-- quota reached, text too long) as if they were translations. Remove them so
-- those messages are translated again. Real translations are untouched.
delete from public.message_translations
where translated_body ~* '^\s*(MYMEMORY WARNING|QUERY LENGTH LIMIT EXCEEDED|INVALID (LANGUAGE PAIR|SOURCE LANGUAGE|TARGET LANGUAGE|EMAIL)|PLEASE SELECT TWO DISTINCT LANGUAGES|NO QUERY SPECIFIED)';
delete from public.room_message_translations
where translated_body ~* '^\s*(MYMEMORY WARNING|QUERY LENGTH LIMIT EXCEEDED|INVALID (LANGUAGE PAIR|SOURCE LANGUAGE|TARGET LANGUAGE|EMAIL)|PLEASE SELECT TWO DISTINCT LANGUAGES|NO QUERY SPECIFIED)';

-- 2. Platform analytics
-- The role check read "r not in ('owner','super_admin')". For a signed-in
-- account without a profile the role is NULL, the comparison is NULL rather
-- than true, and the check did not refuse. Only an unrelated foreign key on
-- the next statement stopped the call. Refuse a missing role explicitly.
do $$
declare
  v_definition text := pg_get_functiondef('public.super_admin_analytics()'::regprocedure);
  v_before constant text := $q$if r not in('owner','super_admin') then$q$;
  v_after constant text := $q$if r is null or r not in('owner','super_admin') then$q$;
begin
  if position(v_after in v_definition) > 0 then
    return;
  end if;
  if position(v_before in v_definition) = 0 then
    raise exception 'Review public.super_admin_analytics before upgrading.';
  end if;
  -- CREATE OR REPLACE keeps the existing owner and grants.
  execute replace(v_definition, v_before, v_after);
end;
$$;

-- 3. Online status
-- visible_presence is meant to show a member everyone who shares their online
-- status. It looked that setting up in user_preferences, but a member can read
-- only their own preferences row, so the lookup never matched anyone else and
-- the green "online" dot never appeared for friends, chats or profiles.
-- Answer that one yes/no question through a helper instead; the rest of a
-- member's preferences stays private.
create or replace function private.shares_online_status(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_preferences p
    where p.user_id = p_user and p.show_online_status
  );
$$;
revoke all on function private.shares_online_status(uuid) from public, anon;
grant execute on function private.shares_online_status(uuid) to authenticated, service_role;

-- Also resolve the caller once per statement instead of once per row, as
-- 20261217180200 did for the room policies.
do $$
begin
  if exists (select 1 from pg_catalog.pg_policies
             where schemaname = 'public' and tablename = 'user_presence' and policyname = 'visible_presence') then
    alter policy visible_presence on public.user_presence
      using (user_id = (select auth.uid()) or private.shares_online_status(user_id));
  end if;
  if exists (select 1 from pg_catalog.pg_policies
             where schemaname = 'public' and tablename = 'account_age_confirmations'
               and policyname = 'age confirmation own read') then
    alter policy "age confirmation own read" on public.account_age_confirmations
      using (user_id = (select auth.uid()));
  end if;
end;
$$;

-- 4. Abandoned game tables
-- The sweep that closes inactive tables and returns entry tickets only ran
-- when somebody happened to use matchmaking. The worker meant to call it is
-- not on any schedule, so run it from the database every minute like the
-- presence sweep.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and to_regprocedure('private.game_hub_sweep()') is not null then
    perform cron.schedule('snugglee-game-tables', '* * * * *', 'select private.game_hub_sweep();');
  end if;
end;
$$;

commit;
