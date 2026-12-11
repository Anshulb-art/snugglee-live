-- Recipient consent is required even for direct REST writes. Does not change existing relationships.
begin;
create or replace function private.guard_friendship_consent()
returns trigger language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); target uuid; requesting boolean:=false;
begin
 -- Administrative imports remain possible; untrusted clients cannot set JWT claims.
 if auth.role()='service_role' or (u is null and session_user in ('postgres','supabase_admin') and coalesce(auth.role(),'')='') then return new; end if;
 u:=private.assert_active();
 if u is null or u not in (new.user_a,new.user_b) then raise exception 'Friendship action unavailable' using errcode='42501'; end if;
 target:=case when new.user_a=u then new.user_b else new.user_a end;
 if tg_op='INSERT' then
  if new.status<>'pending' or new.requested_by<>u then raise exception 'Send a request before connecting' using errcode='42501'; end if;
  new.created_at:=now();new.responded_at:=null;requesting:=true;
 else
  if new.user_a<>old.user_a or new.user_b<>old.user_b then raise exception 'Friendship participants cannot change' using errcode='42501'; end if;
  new.created_at:=old.created_at;
  if new.status=old.status and new.requested_by=old.requested_by then new.responded_at:=old.responded_at;return new;end if;
  if old.status='pending' and new.status in ('accepted','declined') then
   if old.requested_by=u or new.requested_by<>old.requested_by then raise exception 'Only the recipient can respond' using errcode='42501'; end if;
   new.responded_at:=now();
  elsif new.status='removed' and old.status in ('pending','accepted') then
   if new.requested_by<>old.requested_by or (old.status='pending' and old.requested_by<>u) then raise exception 'Invalid friendship cancellation' using errcode='42501';end if;
   new.responded_at:=now();
  elsif old.status in ('removed','declined') and new.status='pending' and new.requested_by=u then
   requesting:=true;new.responded_at:=null;
  else raise exception 'Invalid friendship transition' using errcode='42501';
  end if;
 end if;
 if requesting or new.status='accepted' then
  if exists(select 1 from public.user_blocks where (blocker_id=u and blocked_id=target) or (blocker_id=target and blocked_id=u)) then raise exception 'Friendship action unavailable' using errcode='42501';end if;
 end if;
 if requesting and exists(select 1 from public.user_preferences where user_id=target and not allow_friend_requests) then raise exception 'Friend requests unavailable' using errcode='42501';end if;
 return new;
end;$$;
revoke all on function private.guard_friendship_consent() from public,anon,authenticated;
drop trigger if exists friendship_consent_guard on public.friendships;
create trigger friendship_consent_guard before insert or update on public.friendships for each row execute function private.guard_friendship_consent();
commit;
