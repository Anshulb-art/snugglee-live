begin;
set local search_path = pg_catalog;

-- Resolve the caller once per statement. Visibility, room and expiry predicates
-- still depend on each row. ALTER preserves the original roles and policy types.
alter policy invisible_staff_presence on public.room_members
  using (user_id = (select auth.uid()) or not private.room_staff_hidden(room_id, user_id));
alter policy invisible_staff_chat on public.room_messages
  with check (not private.room_staff_hidden(room_id, (select auth.uid())));
alter policy invisible_staff_reactions on public.room_reactions
  with check (not private.room_staff_hidden(room_id, (select auth.uid())));
alter policy membership_decoration_visible on public.user_membership_decorations
  using (user_id = (select auth.uid()) or (equipped and expires_at > now()));

-- The launch migration added the same visibility predicate as a required
-- gate and an authenticated read grant. The older grant is redundant since
-- gate AND (gate OR old) = gate. Stop on schema drift, retaining both gates.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_policies required
    join pg_catalog.pg_policies allowed using (schemaname, tablename, cmd, roles, qual)
    where required.schemaname = 'public' and required.tablename = 'moments'
      and required.cmd = 'SELECT' and required.roles = array['authenticated']::name[]
      and required.policyname = 'release_moment_visibility' and required.permissive = 'RESTRICTIVE'
      and allowed.policyname = 'release_moment_friends' and allowed.permissive = 'PERMISSIVE'
      and required.qual = 'private.can_read_moment(id)'
  ) then
    raise exception 'Review the Moments visibility policies before upgrading.';
  end if;
end;
$$;
drop policy if exists "moments readable" on public.moments;

commit;
