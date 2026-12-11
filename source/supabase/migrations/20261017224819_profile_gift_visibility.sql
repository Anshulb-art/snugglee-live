begin;

-- Preferences stay owner-only. The receipt policy needs just this one public
-- visibility decision, rather than SELECT access to another user's settings.
-- Existing senders and recipients retain access to their own receipt history.
create or replace function private.can_view_public_gift_activity(p_recipient uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := auth.uid();
begin
 if viewer is null or p_recipient is null then return false; end if;
 if not exists(select 1 from public.profiles where id=viewer)
  or not exists(select 1 from public.profiles where id=p_recipient)
  or exists(select 1 from public.account_controls where user_id in(viewer,p_recipient) and status<>'active')
  or private.live_restricted(viewer,'GLOBAL_ACCOUNT')
  or private.live_restricted(p_recipient,'GLOBAL_ACCOUNT') then
  return false;
 end if;
 if exists(select 1 from public.user_blocks where
  (blocker_id=viewer and blocked_id=p_recipient)
  or (blocker_id=p_recipient and blocked_id=viewer)) then
  return false;
 end if;
 return exists(select 1 from public.user_preferences where user_id=p_recipient and show_gift_activity=true);
end;$$;
revoke all on function private.can_view_public_gift_activity(uuid) from public,anon;
grant execute on function private.can_view_public_gift_activity(uuid) to authenticated;
comment on function private.can_view_public_gift_activity(uuid) is 'Public gift opt-in for an active authenticated viewer and recipient; excludes bilateral blocks. Does not expose other preferences.';

drop policy if exists "gift receipts readable" on public.gift_receipts;
create policy "gift receipts readable" on public.gift_receipts for select to authenticated using (
 sender_id=(select auth.uid()) or recipient_id=(select auth.uid())
 or private.can_view_public_gift_activity(recipient_id)
);

commit;
