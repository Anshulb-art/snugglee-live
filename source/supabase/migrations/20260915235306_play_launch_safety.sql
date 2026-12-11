alter table public.user_reports drop constraint user_reports_category_check;
alter table public.user_reports add constraint user_reports_category_check check(category in ('harassment','hate','sexual','spam','impersonation','privacy','scam','other','child_safety'));
-- Personal safety does not grant authority to moderate platform staff.
drop policy if exists protected_staff_blocks on public.user_blocks;
drop policy if exists protected_staff_reports on public.user_reports;
create or replace function private.release_action(p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();role_name text;result jsonb;content_user uuid;content_room uuid;content_body text;content_id uuid;
begin
 select role::text into role_name from public.profiles where id=u for share;
 if p_action='admin_action' and p_payload->>'action' in ('payout_approve','payout_reject','payout_paid') and role_name<>'owner' then raise exception 'Only the owner can authorize payouts';end if;
 if p_action='report' then
  if p_payload->>'category' not in ('harassment','hate','sexual','spam','impersonation','privacy','scam','other','child_safety') or p_payload->>'category' is null then raise exception 'Choose a report category';end if;
  if nullif(p_payload->>'momentId','') is not null and nullif(p_payload->>'messageId','') is not null then raise exception 'Choose one content item';end if;
  if nullif(p_payload->>'momentId','') is not null then
   content_id:=(p_payload->>'momentId')::uuid;
   select user_id,body into content_user,content_body from public.moments where id=content_id and (visibility='public' or user_id=u);
   if content_user is null then raise exception 'Content is unavailable';end if;
   p_payload:=p_payload||jsonb_build_object('userId',content_user,'note','[Moment '||content_id||'] '||left(coalesce(p_payload->>'note',''),650)||E'\nContent: '||left(coalesce(content_body,''),250));
  elsif nullif(p_payload->>'messageId','') is not null then
   content_id:=(p_payload->>'messageId')::uuid;
   select m.user_id,m.room_id,m.body into content_user,content_room,content_body from public.room_messages m where m.id=content_id and exists(select 1 from public.room_members rm where rm.room_id=m.room_id and rm.user_id=u);
   if content_user is null then raise exception 'Content is unavailable';end if;
   p_payload:=p_payload||jsonb_build_object('userId',content_user,'roomId',content_room,'note','[Room message '||content_id||'] '||left(coalesce(p_payload->>'note',''),650)||E'\nContent: '||left(coalesce(content_body,''),250));
  end if;
 end if;
 result:=private.release_action_before_staff_3814(p_action,p_payload);
 if p_action='admin_overview' and role_name<>'owner' then result:=result-'payouts';end if;
 return result;
end;$$;
revoke all on function private.release_action(text,jsonb) from public,anon;
grant execute on function private.release_action(text,jsonb) to authenticated;

-- Versioned acknowledgement, scoped to the signed-in account, not device storage.
create table if not exists public.policy_acceptances (
 user_id uuid not null references public.profiles(id) on delete cascade,
 policy_version text not null,
 accepted_at timestamptz not null default now(),
 adult_declared boolean not null check(adult_declared),
 primary key(user_id,policy_version)
);
alter table public.policy_acceptances enable row level security;
revoke all on public.policy_acceptances from anon,authenticated;
grant select on public.policy_acceptances to authenticated;
create policy own_policy_acceptance on public.policy_acceptances for select to authenticated using(user_id=(select auth.uid()));
create function public.accept_launch_policies(p_version text,p_adult boolean,p_accepted boolean) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();
begin
 if p_version is distinct from '2026-09-15.2' or p_adult is distinct from true or p_accepted is distinct from true then raise exception 'Accept the current terms and confirm adult eligibility';end if;
 insert into public.policy_acceptances(user_id,policy_version,adult_declared) values(u,p_version,true) on conflict do nothing;
end;$$;
revoke all on function public.accept_launch_policies(text,boolean,boolean) from public,anon;
grant execute on function public.accept_launch_policies(text,boolean,boolean) to authenticated;
