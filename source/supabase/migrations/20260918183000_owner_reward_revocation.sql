begin;

alter table private.owner_grants add column if not exists revoked_at timestamptz;
alter table private.owner_grants add column if not exists revoked_by uuid references public.profiles(id);
alter table private.owner_grants add column if not exists revoke_reason text;

create or replace function private.owner_reward_history(p_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); result jsonb;
begin
 if not exists(select 1 from public.profiles where id=u and role='owner') then raise exception 'Owner access required';end if;
 if p_user is null or not exists(select 1 from public.profiles where id=p_user) then raise exception 'Member unavailable';end if;
 select coalesce(jsonb_agg(x order by x.created_at desc),'[]'::jsonb) into result from(
  select g.request_id,g.kind,g.amount,g.track,g.reason,g.created_at,g.revoked_at,g.revoke_reason,
   case when g.kind='badge' then coalesce((select b.name from public.badge_catalog b where b.id=g.item_id),'Badge')
    when g.kind='cosmetic' then coalesce((select c.name from public.cosmetics c where c.id=g.item_id),'Cosmetic')
    when g.kind='level' then initcap(coalesce(g.track,'user'))||' level '||g.amount
    when g.kind in('vip','aristocracy') then initcap(g.kind)||' '||g.amount
    else g.amount||' '||g.kind end as label
  from private.owner_grants g where g.recipient_id=p_user order by g.created_at desc limit 50
 )x;
 return result;
end;$$;
revoke all on function private.owner_reward_history(uuid) from public,anon,authenticated;

create or replace function public.owner_reward_history(p_user uuid) returns jsonb
language sql security invoker set search_path='' as $$select private.owner_reward_history(p_user);$$;
revoke all on function public.owner_reward_history(uuid) from public,anon;
grant execute on function public.owner_reward_history(uuid) to authenticated;

create or replace function private.owner_revoke_reward(p_request uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();g private.owner_grants%rowtype;why text:=btrim(p_reason);balance bigint;points bigint;label text;
begin
 if not exists(select 1 from public.profiles where id=u and role='owner') then raise exception 'Owner access required';end if;
 if p_request is null or why is null or length(why) not between 3 and 500 then raise exception 'A revoke reason is required';end if;
 select * into g from private.owner_grants where request_id=p_request for update;
 if not found then raise exception 'Reward record unavailable';end if;
 if g.revoked_at is not null then return to_jsonb(g);end if;
 if g.kind='badge' then
  select name into label from public.badge_catalog where id=g.item_id;
  delete from public.user_badges where user_id=g.recipient_id and badge_id=g.item_id and source='owner_award';
  if not found then raise exception 'This badge is no longer owned as an Owner reward';end if;
 elsif g.kind='cosmetic' then
  select name into label from public.cosmetics where id=g.item_id;
  delete from public.user_cosmetics where user_id=g.recipient_id and cosmetic_id=g.item_id and source='owner_award';
  if not found then raise exception 'This item is no longer owned as an Owner reward';end if;
 elsif g.kind in('coins','crystals','diamonds') then
  select case g.kind when 'coins' then coins when 'crystals' then crystals else diamonds end into balance from public.wallets where user_id=g.recipient_id for update;
  if coalesce(balance,0)<g.amount then raise exception 'Reward cannot be revoked because the balance has already been spent';end if;
  if g.kind='coins' then update public.wallets set coins=coins-g.amount,updated_at=now() where user_id=g.recipient_id returning coins into balance;
  elsif g.kind='crystals' then update public.wallets set crystals=crystals-g.amount,updated_at=now() where user_id=g.recipient_id returning crystals into balance;
  else update public.wallets set diamonds=diamonds-g.amount,updated_at=now() where user_id=g.recipient_id returning diamonds into balance;end if;
  label:=g.amount||' '||g.kind;
  insert into public.wallet_ledger(user_id,currency,amount,balance_after,reason,reference_type,reference_id,metadata) values(g.recipient_id,g.kind,-g.amount,balance,why,'owner_reward_revoke',g.request_id::text,jsonb_build_object('ownerId',u));
 elsif g.kind='vip' then
  label:='VIP '||g.amount;delete from public.vip_memberships where user_id=g.recipient_id and status_source='owner_award';
  if not found then raise exception 'This VIP status is no longer an Owner reward';end if;
 elsif g.kind='aristocracy' then
  label:='Aristocracy '||g.amount;delete from public.aristocracy_status where user_id=g.recipient_id and status_source='owner_award';
  if not found then raise exception 'This Aristocracy status is no longer an Owner reward';end if;
 elsif g.kind='level' then
  select required_points into points from public.level_thresholds where track=g.track::public.level_track and level=g.amount::integer;
  if points is null then raise exception 'Level threshold unavailable';end if;
  if g.track='user' then update public.level_progress set user_points=greatest(0,user_points-points),updated_at=now() where user_id=g.recipient_id;
  elsif g.track='host' then update public.level_progress set host_points=greatest(0,host_points-points),updated_at=now() where user_id=g.recipient_id;
  else update public.level_progress set gifter_points=greatest(0,gifter_points-points),updated_at=now() where user_id=g.recipient_id;end if;
  label:=initcap(g.track)||' level '||g.amount;
 else raise exception 'Unsupported reward type';end if;
 update private.owner_grants set revoked_at=now(),revoked_by=u,revoke_reason=why where request_id=p_request returning * into g;
 perform private.snugglee_message(g.recipient_id,'owner_reward_revoked','A reward was revoked by the Owner',coalesce(label,initcap(g.kind))||' was removed from your account. Reason: '||why,jsonb_build_object('requestId',g.request_id,'kind',g.kind));
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'owner_reward_revoke','user',g.recipient_id::text,jsonb_build_object('requestId',g.request_id,'kind',g.kind,'amount',g.amount,'reason',why));
 return to_jsonb(g);
end;$$;
revoke all on function private.owner_revoke_reward(uuid,text) from public,anon,authenticated;

create or replace function public.owner_revoke_reward(p_request uuid,p_reason text) returns jsonb
language sql security invoker set search_path='' as $$select private.owner_revoke_reward(p_request,p_reason);$$;
revoke all on function public.owner_revoke_reward(uuid,text) from public,anon;
grant execute on function public.owner_revoke_reward(uuid,text) to authenticated;

commit;
