create table if not exists public.room_mic_requests (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  preferred_seat smallint,
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  decided_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (preferred_seat is null or preferred_seat between 1 and 20)
);
create unique index if not exists room_mic_requests_one_pending_idx on public.room_mic_requests(room_id,user_id) where status='pending';
create index if not exists room_mic_requests_room_status_idx on public.room_mic_requests(room_id,status,created_at desc);
alter table public.room_mic_requests enable row level security;
create policy "mic requests readable" on public.room_mic_requests for select to authenticated using (
  user_id=(select auth.uid())
  or exists(select 1 from public.rooms r where r.id=room_mic_requests.room_id and r.created_by=(select auth.uid()))
  or exists(select 1 from public.room_members rm where rm.room_id=room_mic_requests.room_id and rm.user_id=(select auth.uid()) and rm.room_role in ('host','cohost','moderator'))
  or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('owner','super_admin','admin','moderator'))
);
