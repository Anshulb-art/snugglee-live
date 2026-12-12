begin;

-- Restricted members still need their own support, status and deletion routes.
-- Keep the existing staff/report wrapper for every other release action. The
-- legacy recovery branches retain their quotas, actor binding, confirmation,
-- protected-account checks and pending-payout checks.
create or replace function private.release_action(p_action text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  role_name text;
  result jsonb;
  content_user uuid;
  content_room uuid;
  content_body text;
  content_id uuid;
begin
  if u is null then raise exception 'Sign in to continue'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object'
     or octet_length(p_payload::text) > 32768 then
    raise exception 'Invalid request';
  end if;
  select role::text into role_name from public.profiles where id = u for share;
  if role_name is null then raise exception 'Account unavailable'; end if;

  if p_action in ('support_create', 'account_status', 'deletion_request', 'support_list') then
    if p_action = 'account_status' then
      -- Edge requestUser checks this response. Include GLOBAL_ACCOUNT bans as
      -- well as account_controls so recovery never bypasses normal API guards.
      return public.live_account_state();
    end if;
    return private.release_action_before_staff_3814(p_action, p_payload);
  end if;

  perform private.assert_active();
  if p_action = 'admin_action'
     and p_payload->>'action' in ('payout_approve', 'payout_reject', 'payout_paid')
     and role_name <> 'owner' then
    raise exception 'Only the owner can authorize payouts';
  end if;
  if p_action = 'report' then
    if p_payload->>'category' not in ('harassment', 'hate', 'sexual', 'spam', 'impersonation', 'privacy', 'scam', 'other', 'child_safety')
       or p_payload->>'category' is null then
      raise exception 'Choose a report category';
    end if;
    if nullif(p_payload->>'momentId', '') is not null
       and nullif(p_payload->>'messageId', '') is not null then
      raise exception 'Choose one content item';
    end if;
    if nullif(p_payload->>'momentId', '') is not null then
      content_id := (p_payload->>'momentId')::uuid;
      select user_id, body into content_user, content_body from public.moments
      where id = content_id and (visibility = 'public' or user_id = u);
      if content_user is null then raise exception 'Content is unavailable'; end if;
      p_payload := p_payload || jsonb_build_object(
        'userId', content_user,
        'note', '[Moment ' || content_id || '] ' || left(coalesce(p_payload->>'note', ''), 650)
          || E'\nContent: ' || left(coalesce(content_body, ''), 250));
    elsif nullif(p_payload->>'messageId', '') is not null then
      content_id := (p_payload->>'messageId')::uuid;
      select m.user_id, m.room_id, m.body into content_user, content_room, content_body
      from public.room_messages m where m.id = content_id
        and exists(select 1 from public.room_members rm where rm.room_id = m.room_id and rm.user_id = u);
      if content_user is null then raise exception 'Content is unavailable'; end if;
      p_payload := p_payload || jsonb_build_object(
        'userId', content_user, 'roomId', content_room,
        'note', '[Room message ' || content_id || '] ' || left(coalesce(p_payload->>'note', ''), 650)
          || E'\nContent: ' || left(coalesce(content_body, ''), 250));
    end if;
  end if;
  result := private.release_action_before_staff_3814(p_action, p_payload);
  if p_action = 'admin_overview' and role_name <> 'owner' then result := result - 'payouts'; end if;
  return result;
end;
$$;
revoke all on function private.release_action(text, jsonb) from public, anon;
grant execute on function private.release_action(text, jsonb) to authenticated;

commit;
