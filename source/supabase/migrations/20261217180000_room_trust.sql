begin;

-- Keep the existing room_messages insert API and live_room RPC. The original
-- RLS, live_room_chat_guard, room hierarchy, bans and moderation still apply.
-- These windows use existing rows, with no device identifiers or new logs.
create index room_trust_message_recent on public.room_messages(user_id, created_at desc);
create index room_trust_invite_recent on public.room_mic_invites(room_id, user_id, created_at desc);
create index room_trust_invite_pair on public.room_mic_invites(user_id, invited_by)
  where status = 'pending';

create function private.room_trust_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  )
$$;

-- Serialize a new block with sending an invitation or a targeted reply.
-- Use a canonical pair so either direction takes the same transaction lock.
create function private.room_trust_lock_pair(a uuid, b uuid) returns void
language sql set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(least(a,b)::text || greatest(a,b)::text,8173))
$$;

-- Comparison only. Preserve the submitted message and the original script,
-- including the joiners used in Indic text and emoji.
create function private.room_trust_text(value text) returns text
language sql immutable strict set search_path = '' as $$
  select lower(btrim(regexp_replace(
    translate(value, U&'\00A0\200B\2060\FEFF', ' '), '[[:space:]]+', ' ', 'g'
  )))
$$;

create function private.room_trust_chat() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  sender uuid := auth.uid();
  recipient uuid;
  compare_text text;
  recent integer;
  burst integer;
  repeated integer;
begin
  -- Trusted migrations and server maintenance do not carry a user session.
  -- Unauthenticated clients still have no INSERT policy.
  if sender is null then return new; end if;
  if new.user_id is distinct from sender then
    raise exception 'Send messages only as your own account.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.room_members m join public.rooms r on r.id = m.room_id
    where m.room_id = new.room_id and m.user_id = sender and r.is_live
      and m.last_seen_at > now() - interval '90 seconds'
  ) or private.live_restricted(sender,'ROOM_ACCESS',new.room_id)
    or exists (
      select 1 from public.room_bans where room_id = new.room_id and user_id = sender
      and (expires_at is null or expires_at > now())
    ) then
    raise exception 'Join this live room first.' using errcode = '42501';
  end if;
  if new.body is null or char_length(new.body) > 1000 then
    raise exception 'Enter a message of up to 1000 characters.';
  end if;
  compare_text := private.room_trust_text(new.body);
  if compare_text = '' then raise exception 'Enter a message.'; end if;

  -- One budget per sender, including room changes, reconnects and multi-row
  -- requests. Read after taking the lock, and never trust the client's time.
  perform pg_advisory_xact_lock(hashtextextended(sender::text,8174));
  if new.reply_to is not null then
    select m.user_id into recipient from public.room_messages m
      where m.id = new.reply_to and m.room_id = new.room_id;
    if recipient is null then raise exception 'This reply is unavailable.'; end if;
    perform private.room_trust_lock_pair(sender,recipient);
    if private.room_trust_blocked(sender,recipient) then
      raise exception 'This reply is unavailable.' using errcode = '42501';
    end if;
  end if;
  new.created_at := clock_timestamp();
  select count(*),
    count(*) filter (where m.created_at > new.created_at - interval '10 seconds'),
    count(*) filter (where m.created_at > new.created_at - interval '20 seconds'
                     and private.room_trust_text(m.body) = compare_text)
    into recent, burst, repeated
  from (
    select body, created_at from public.room_messages
    where user_id = sender and created_at > new.created_at - interval '1 minute'
      and created_at <= new.created_at
    order by created_at desc limit 35
  ) m;
  if recent >= 35 or burst >= 8 then
    raise exception 'Please slow down and try again in a moment.';
  end if;
  if repeated >= 2 then
    raise exception 'Please wait before sending the same message again.';
  end if;
  return new;
end;
$$;

create function private.room_trust_mic() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  stamp timestamptz;
  declined boolean;
  attempts integer;
begin
  if tg_op = 'UPDATE' then
    -- live_room holds the invitation row lock when accepting. Never acquire
    -- the pair lock here in reverse order to the block cancellation trigger.
    if new.status = 'accepted' and old.status = 'pending'
      and private.room_trust_blocked(new.invited_by,new.user_id) then
      raise exception 'Microphone invitation unavailable.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.status <> 'pending' then return new; end if;

  -- live_room already serializes seat selection per room. Limit senders
  -- across rooms too. A cancellation still counts as a delivered prompt.
  perform pg_advisory_xact_lock(hashtextextended(new.invited_by::text,8175));
  perform private.room_trust_lock_pair(new.invited_by,new.user_id);
  stamp := clock_timestamp();
  if private.room_trust_blocked(new.invited_by,new.user_id) then
    raise exception 'Microphone invitation unavailable.' using errcode = '42501';
  end if;
  select bool_or(status = 'declined'),
         count(*) filter (where created_at > stamp - interval '2 minutes')
    into declined, attempts
    from public.room_mic_invites
    where room_id = new.room_id and user_id = new.user_id
      and created_at > stamp - interval '10 minutes';
  -- A second attempt permits correcting a seat. A decline makes that listener
  -- unavailable to all inviters here for 10 minutes from the original send.
  -- Listener-initiated mic requests and moderation remain independent.
  if declined or attempts >= 2 then
    raise exception 'Microphone invitation unavailable.' using errcode = '42501';
  end if;
  if (select count(*) from public.room_mic_invites
      where invited_by = new.invited_by and created_at > stamp - interval '1 minute') >= 10 then
    raise exception 'Please slow down and try inviting again in a minute.';
  end if;
  return new;
end;
$$;

create function private.room_trust_cancel_on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.room_trust_lock_pair(new.blocker_id,new.blocked_id);
  update public.room_mic_invites set status = 'cancelled'
    where status = 'pending' and expires_at > now()
      and ((invited_by = new.blocker_id and user_id = new.blocked_id)
        or (invited_by = new.blocked_id and user_id = new.blocker_id));
  return new;
end;
$$;

revoke all on function private.room_trust_blocked(uuid,uuid),
  private.room_trust_lock_pair(uuid,uuid), private.room_trust_text(text),
  private.room_trust_chat(), private.room_trust_mic(), private.room_trust_cancel_on_block()
  from public, anon, authenticated;

create trigger room_trust_chat before insert on public.room_messages
  for each row execute function private.room_trust_chat();
create trigger room_trust_mic before insert or update of status on public.room_mic_invites
  for each row execute function private.room_trust_mic();
create trigger room_trust_block after insert or update of blocker_id,blocked_id on public.user_blocks
  for each row execute function private.room_trust_cancel_on_block();

-- Release seats held by active invitations predating this safeguard.
update public.room_mic_invites set status = 'cancelled'
  where status = 'pending' and expires_at > now()
    and private.room_trust_blocked(invited_by,user_id);

commit;
