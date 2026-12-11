-- Snugglee Milestone 2.3 - enforce room lock/private-room access at the database boundary.

drop policy if exists "join room as self" on public.room_members;
drop policy if exists "join unlocked room as self" on public.room_members;

create policy "join unlocked room as self"
on public.room_members
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and (
    private.is_privileged_admin()
    or exists (
      select 1
      from public.rooms r
      where r.id = room_members.room_id
        and r.created_by = (select auth.uid())
    )
    or exists (
      select 1
      from public.rooms r
      left join public.room_live_settings s on s.room_id = r.id
      where r.id = room_members.room_id
        and r.is_private = false
        and coalesce(s.is_locked, false) = false
    )
  )
);
