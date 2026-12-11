begin;
create or replace function public.protect_profile_system_fields() returns trigger language plpgsql set search_path='' as $$
declare owner_rpc boolean:=current_user in ('postgres','supabase_admin','service_role') and exists(select 1 from public.profiles where id=auth.uid() and role='owner');
declare identity_rpc boolean:=current_user in ('postgres','supabase_admin','service_role') and current_setting('snugglee.owner_identity_rpc',true)='on';
begin
 if auth.role()='authenticated' then
  if (new.public_id is distinct from old.public_id and not identity_rpc) or new.unlimited_system_spend is distinct from old.unlimited_system_spend
  or (new.role is distinct from old.role and not(identity_rpc or (owner_rpc and old.role in ('user','super_admin') and new.role in ('user','super_admin'))))
  or (new.verified is distinct from old.verified and not(identity_rpc or (current_user in ('postgres','supabase_admin','service_role') and private.is_privileged_admin())))
  then raise exception 'Protected profile fields cannot be changed by the client';end if;
 end if;
 new.updated_at:=now();return new;
end;$$;
create or replace function private.protect_profile_sensitive_fields() returns trigger language plpgsql set search_path='' as $$
declare identity_rpc boolean:=current_user in ('postgres','supabase_admin','service_role') and current_setting('snugglee.owner_identity_rpc',true)='on';
begin
 if coalesce(auth.role(),'')<>'service_role' and not identity_rpc then
  new.public_id:=old.public_id;new.unlimited_system_spend:=old.unlimited_system_spend;
  if not(current_user in ('postgres','supabase_admin','service_role') and exists(select 1 from public.profiles where id=auth.uid() and role='owner') and old.role in ('user','super_admin') and new.role in ('user','super_admin')) then new.role:=old.role;end if;
  if not(current_user in ('postgres','supabase_admin','service_role') and private.is_privileged_admin()) then new.verified:=old.verified;end if;
 end if;return new;
end;$$;

create table if not exists private.owner_identity_changes(
 request_id uuid primary key,owner_id uuid not null references public.profiles(id),user_id uuid not null references public.profiles(id),
 action text not null,old_public_id bigint,new_public_id bigint,reason text not null,created_at timestamptz not null default now()
);
alter table private.owner_identity_changes enable row level security;
revoke all on private.owner_identity_changes from public,anon,authenticated;
create or replace function private.public_id_system_message() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.public_id is distinct from old.public_id and current_setting('snugglee.owner_identity_rpc',true) is distinct from 'on' then
  perform private.snugglee_message(new.id,'id_changed','Your Snugglee ID has changed','Congratulations! Your Snugglee ID has been changed from '||old.public_id||' to '||new.public_id||'.',jsonb_build_object('oldPublicId',old.public_id,'newPublicId',new.public_id));
 end if;return new;
end;$$;
create or replace function private.role_system_message() returns trigger language plpgsql security definer set search_path='' as $$
declare role_label text;
begin
 if new.role is distinct from old.role and current_setting('snugglee.owner_identity_rpc',true) is distinct from 'on' then
  role_label:=initcap(replace(new.role::text,'_',' '));perform private.snugglee_message(new.id,'role_changed','Your Snugglee role changed','Congratulations! You have been appointed '||role_label||'. This is your role now.',jsonb_build_object('role',new.role));
 end if;return new;
end;$$;
create or replace function private.owner_identity(p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();target uuid;req uuid;wanted bigint;why text;p public.profiles%rowtype;next_id bigint;badge uuid;result jsonb;
begin
 if not exists(select 1 from public.profiles where id=u and role='owner') then raise exception 'Owner access required';end if;
 if p_action not in('set_id','make_official','remove_official') then raise exception 'Unsupported identity action';end if;
 target:=nullif(p_payload->>'userId','')::uuid;req:=nullif(p_payload->>'requestId','')::uuid;wanted:=nullif(p_payload->>'publicId','')::bigint;why:=btrim(p_payload->>'reason');
 if target is null or req is null or why is null or length(why) not between 3 and 500 then raise exception 'Choose an account and reason';end if;
 perform pg_advisory_xact_lock(hashtextextended(req::text,61620));
 select to_jsonb(c) into result from private.owner_identity_changes c where request_id=req;if result is not null then return result;end if;
 select * into p from public.profiles where id=target for update;if not found then raise exception 'Account unavailable';end if;
 if p.role='owner' then raise exception 'Owner identity cannot be changed here';end if;
 perform set_config('snugglee.owner_identity_rpc','on',true);
 if p_action='set_id' then
  if wanted is null or wanted=1000 or (wanted between 1002 and 10500) or wanted>999999999 then raise exception 'Regular and Super Admin IDs must be 1001 or 10501–999999999';end if;
  if exists(select 1 from public.profiles where public_id=wanted and id<>target) then raise exception 'That ID is already in use';end if;
  if p.role not in('user','super_admin') then raise exception 'Remove Official status before assigning a regular ID';end if;
  update public.profiles set public_id=wanted where id=target;
 elsif p_action='make_official' then
  if wanted is null or wanted not between 1002 and 9999 then raise exception 'Official ID must be between 1002 and 9999';end if;
  if exists(select 1 from public.profiles where public_id=wanted and id<>target) then raise exception 'That Official ID is already in use';end if;
  update public.profiles set role='official',public_id=wanted,verified=true where id=target;
  select id into badge from public.badge_catalog where sku='snugglee_verified' and active;
  insert into public.user_badges(user_id,badge_id,source,equipped) values(target,badge,'owner_official',true) on conflict(user_id,badge_id) do update set equipped=true;
 else
  if p.role<>'official' then raise exception 'This account is not Official';end if;
  next_id:=nextval('private.member_public_id_seq');
  while exists(select 1 from public.profiles where public_id=next_id) loop next_id:=nextval('private.member_public_id_seq');end loop;
  wanted:=next_id;update public.profiles set role='user',public_id=wanted,verified=false where id=target;
  delete from public.user_badges ub using public.badge_catalog b where ub.user_id=target and ub.badge_id=b.id and b.sku='snugglee_verified';
 end if;
 insert into private.owner_identity_changes(request_id,owner_id,user_id,action,old_public_id,new_public_id,reason)
 values(req,u,target,p_action,p.public_id,wanted,why) returning to_jsonb(owner_identity_changes) into result;
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'owner_identity_'||p_action,'user',target::text,result);
 if p_action='set_id' then perform private.snugglee_message(target,'id_changed','Your Snugglee ID has changed','Congratulations! Your ID number has been changed from '||p.public_id||' to '||wanted||'. '||why,jsonb_build_object('oldPublicId',p.public_id,'newPublicId',wanted));
 elsif p_action='make_official' then perform private.snugglee_message(target,'official_identity','Congratulations! You are now Official','The Snugglee Owner appointed you as an Official account. Your Official tag and verified badge are equipped. '||why,jsonb_build_object('publicId',wanted,'role','official'));
 else perform private.snugglee_message(target,'official_identity','Your Official appointment ended','Your account is now a regular member with ID '||wanted||'. '||why,jsonb_build_object('publicId',wanted,'role','user'));end if;
 return result;
end;$$;
revoke all on function private.owner_identity(text,jsonb) from public,anon;grant execute on function private.owner_identity(text,jsonb) to authenticated;
create or replace function public.owner_identity(p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.owner_identity(p_action,p_payload);$$;
revoke all on function public.owner_identity(text,jsonb) from public,anon;grant execute on function public.owner_identity(text,jsonb) to authenticated;
commit;
