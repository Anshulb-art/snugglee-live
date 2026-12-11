-- Incremental authentication history: session sign-ins and confirmed global sign-outs.
-- This migration follows login_activity_device_recording. Earlier sign-outs cannot
-- be reconstructed from a deleted Auth session. Counts cover recorded activity only.
begin;
alter table public.user_logins
 add column if not exists signed_out_at timestamptz,
 add column if not exists sign_out_scope text;
alter table public.user_logins add constraint user_logins_sign_out_scope_check
 check (sign_out_scope is null or sign_out_scope='global');

create table private.user_sign_out_events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 initiating_session_id uuid not null,
 signed_out_at timestamptz not null default now(),
 scope text not null default 'global' check (scope='global'),
 ended_sessions integer not null check (ended_sessions between 1 and 1000),
 unique(user_id,initiating_session_id)
);
create index user_sign_out_events_user_time_idx on private.user_sign_out_events(user_id,signed_out_at desc);
create index user_sign_out_events_retention_idx on private.user_sign_out_events(signed_out_at);
alter table private.user_sign_out_events enable row level security;
revoke all on private.user_sign_out_events from public,anon,authenticated;
grant select,insert,update,delete on private.user_sign_out_events to service_role;


commit;
