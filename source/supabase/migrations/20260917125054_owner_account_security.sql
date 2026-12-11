-- Owner-only account security. Uses existing records; no hidden location collection.
begin;
alter function private.account_support(text,jsonb) rename to account_support_before_owner_security;
revoke all on function private.account_support_before_owner_security(text,jsonb) from public,anon,authenticated;
create function private.account_support(p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if p_action='detail' and not exists(select 1 from public.profiles where id=auth.uid() and role='owner') then
  raise exception 'Owner access required';
 end if;
 return private.account_support_before_owner_security(p_action,p_payload);
end;$$;
revoke all on function private.account_support(text,jsonb) from public,anon;
grant execute on function private.account_support(text,jsonb) to authenticated;

create function private.owner_account_security(p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); target uuid; result jsonb; reason text; term text; page integer; used integer;
begin
 perform 1 from public.profiles where id=u and role='owner' for share;
 if not found then raise exception 'Owner access required';end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>2048 then raise exception 'Invalid request';end if;
 reason:=btrim(coalesce(p_payload->>'reason',''));
 if length(reason) not between 10 and 500 then raise exception 'Add a security or support reason (10–500 characters)';end if;
 insert into private.request_limits(user_id,action,window_start,count) values(u,'owner_security',date_trunc('minute',now()),1)
 on conflict(user_id,action) do update set count=case when private.request_limits.window_start=date_trunc('minute',now()) then private.request_limits.count+1 else 1 end,window_start=date_trunc('minute',now()) returning count into used;
 if used>30 then raise exception 'Too many requests. Try again in a minute.';end if;
 if p_action='list' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('reason','search','page')) then raise exception 'Unsupported fields';end if;
  term:=btrim(coalesce(p_payload->>'search',''));page:=coalesce((p_payload->>'page')::integer,0);
  if length(term)>80 or page not between 0 and 100000 then raise exception 'Invalid search';end if;
  select coalesce(jsonb_agg(x),'[]'::jsonb) into result from (select id,public_id,display_name,username,role from public.profiles where term='' or public_id::text=term or lower(username)=lower(term) order by public_id limit 25 offset page*25)x;
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'owner_security_list','accounts',u::text,jsonb_build_object('reason',reason,'page',page));
  return result;
 elsif p_action='detail' then
  if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('reason','userId')) then raise exception 'Unsupported fields';end if;
  target:=(p_payload->>'userId')::uuid;
  result:=private.account_support('detail',jsonb_build_object('userId',target,'reason',reason));
  -- Fixed allowlist. Never return session IDs, tokens, credentials or raw Auth metadata.
  result:=result||jsonb_build_object(
   'sessions',coalesce((select jsonb_agg(x) from (select created_at,updated_at,host(ip) as ip_address,left(user_agent,300) as user_agent from auth.sessions where user_id=target and coalesce(updated_at,created_at)>=now()-interval '30 days' order by created_at desc limit 20)x),'[]'::jsonb),
   'devices',coalesce((select jsonb_agg(x) from (select left(device_hash,16) as fingerprint,created_at,last_seen_at from private.device_accounts where user_id=target order by last_seen_at desc limit 20)x),'[]'::jsonb),
   'profile_country',(select country_code from public.profiles where id=target),
   'ip_location',null,'location_status','Not available: no IP geolocation source configured');
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'owner_security_view','profile',target::text,jsonb_build_object('reason',reason));
  return result;
 end if;
 raise exception 'Unsupported action';
end;$$;
revoke all on function private.owner_account_security(text,jsonb) from public,anon;
grant execute on function private.owner_account_security(text,jsonb) to authenticated;
create function public.owner_account_security(p_action text,p_payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select private.owner_account_security(p_action,p_payload)$$;
revoke all on function public.owner_account_security(text,jsonb) from public,anon;
grant execute on function public.owner_account_security(text,jsonb) to authenticated;

-- Defence in depth even when an existing privileged RPC writes these tables.
create function private.guard_owner_account_mutation() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); old_target uuid; new_target uuid;
begin
 if actor is not null and not exists(select 1 from public.profiles where id=actor and role='owner') then
  if TG_OP<>'INSERT' then old_target:=(to_jsonb(old)->>TG_ARGV[0])::uuid;end if;
  if TG_OP<>'DELETE' then new_target:=(to_jsonb(new)->>TG_ARGV[0])::uuid;end if;
  if exists(select 1 from public.profiles where id in (old_target,new_target) and role='owner') then
   raise exception 'Only the owner can change the owner account';
  end if;
 end if;
 if TG_OP='DELETE' then return old;end if;return new;
end;$$;
revoke all on function private.guard_owner_account_mutation() from public,anon,authenticated;
create trigger owner_account_guard before update or delete on public.profiles for each row execute function private.guard_owner_account_mutation('id');
create trigger owner_control_guard before insert or update or delete on public.account_controls for each row execute function private.guard_owner_account_mutation('user_id');
create trigger owner_ban_guard before insert or update or delete on public.room_bans for each row execute function private.guard_owner_account_mutation('user_id');
create trigger owner_mute_guard before insert or update or delete on private.room_mutes for each row execute function private.guard_owner_account_mutation('user_id');
create trigger owner_membership_guard before update or delete on public.room_members for each row execute function private.guard_owner_account_mutation('user_id');
create trigger owner_verification_guard before update or delete on public.verification_requests for each row execute function private.guard_owner_account_mutation('user_id');
create trigger owner_support_guard before update or delete on public.support_tickets for each row execute function private.guard_owner_account_mutation('user_id');
commit;
