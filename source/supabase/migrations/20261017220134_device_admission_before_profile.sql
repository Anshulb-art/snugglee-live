-- Prepare device admission before app-profile/public-ID allocation.
-- Keep the rollout switch OFF until the client with the reordered gates is installed.
begin;

create table private.member_registration_policy (
 singleton boolean primary key default true check (singleton),
 defer_profiles boolean not null default false
);
alter table private.member_registration_policy enable row level security;
revoke all on private.member_registration_policy from public,anon,authenticated;
insert into private.member_registration_policy(singleton,defer_profiles) values(true,false);

create function private.provision_device_member(p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
declare member_id bigint; member_name text;
begin
 -- Internal only. Neither auth metadata nor callers select IDs, roles or balances.
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,3813));
 if exists(select 1 from public.profiles where id=p_user) then return; end if;
 select coalesce(nullif(btrim(raw_user_meta_data->>'display_name'),''),
                 nullif(btrim(raw_user_meta_data->>'full_name'),''),'Snugglee User')
 into member_name from auth.users where id=p_user;
 if not found then raise exception 'Sign in to continue'; end if;
 loop
  member_id:=nextval('private.member_public_id_seq');
  insert into public.profiles(id,public_id,role,display_name,username)
  values(p_user,member_id,'user',left(member_name,40),'snugglee'||member_id::text)
  on conflict do nothing;
  exit when found;
  if exists(select 1 from public.profiles where id=p_user) then return; end if;
 end loop;
 insert into public.user_private(user_id) values(p_user);
 insert into public.user_preferences(user_id) values(p_user);
 insert into public.wallets(user_id) values(p_user);
 insert into public.level_progress(user_id) values(p_user);
end;$$;
revoke all on function private.provision_device_member(uuid) from public,anon,authenticated;

create or replace function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not coalesce((select defer_profiles from private.member_registration_policy where singleton),false) then
  perform private.provision_device_member(new.id);
 end if;
 return new;
end;$$;
revoke all on function public.handle_new_auth_user() from public,anon,authenticated;

create or replace function private.register_device_account(p_device_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); n integer; has_profile boolean;
begin
 if u is null or not exists(select 1 from auth.users where id=u) then raise exception 'Sign in to continue'; end if;
 if p_device_hash is null or length(p_device_hash)<>64 or p_device_hash!~'^[a-f0-9]{64}$' then
  raise exception 'Unable to identify this device. Update the app and try again.';
 end if;
 -- Match the existing lock order: device first, account second.
 perform pg_advisory_xact_lock(hashtextextended(p_device_hash,3812));
 perform pg_advisory_xact_lock(hashtextextended(u::text,3813));
 has_profile:=exists(select 1 from public.profiles where id=u);
 if has_profile then perform private.assert_active(); end if;
 select count(*) into n from private.device_accounts where device_hash=p_device_hash;
 if exists(select 1 from private.device_accounts where device_hash=p_device_hash and user_id=u) then
  update private.device_accounts set last_seen_at=now() where device_hash=p_device_hash and user_id=u;
  return jsonb_build_object('allowed',true,'count',n,'limit',3);
 end if;
 -- Reject BEFORE provisioning and before touching the public-ID sequence.
 if n>=3 then return jsonb_build_object('allowed',false,'count',n,'limit',3,'code','device_account_limit'); end if;
 if (select count(*) from private.device_accounts where user_id=u)>=20 then
  raise exception 'Contact support to add another device.';
 end if;
 if not has_profile then perform private.provision_device_member(u); end if;
 insert into private.device_accounts(device_hash,user_id) values(p_device_hash,u);
 return jsonb_build_object('allowed',true,'count',n+1,'limit',3);
end;$$;
revoke all on function private.register_device_account(text) from public,anon;
grant execute on function private.register_device_account(text) to authenticated;

-- The existing public SECURITY INVOKER wrapper and its grants are unchanged.
commit;
