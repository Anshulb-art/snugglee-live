-- Private DM uploads use <sender UUID>/<conversation UUID>/<random filename>.
-- The bucket and its 50 MiB MIME allow-list come from 0010_messaging_host_controls.
begin;

-- Untrusted presentation metadata only. The native player uses the loaded
-- audio's duration for playback. Existing attachments remain valid.
alter table public.direct_messages
  add column voice_duration_ms integer,
  add column voice_peaks text,
  add constraint dm_voice_preview check (
    (voice_duration_ms is null and voice_peaks is null) or
    (message_type='audio' and voice_duration_ms is not null
      and voice_duration_ms between 1000 and 120000
      and (voice_peaks is null or voice_peaks ~ '^[0-9a-f]{24}$'))
  );

-- Keep the existing self-update policy for read receipts and mute settings.
-- Membership itself can only change through the trusted conversation flow.
revoke update on public.conversation_members from public, anon, authenticated;
grant update(last_read_at, muted) on public.conversation_members to authenticated;

create index direct_messages_active_media on public.direct_messages using hash(media_url)
  where media_url is not null and deleted_at is null;

-- Restrict existing insert permissions even when an older installation has
-- another upload policy. Use a text comparison so malformed paths fail closed.
create policy dm_upload_to_own_chat on storage.objects as restrictive
for insert to authenticated with check (
  bucket_id <> 'message-media' or (
    split_part(name,'/',1) = (select auth.uid())::text
    and name ~ '^[^/]+/[^/]+/[^/]+$'
    and exists (
      select 1 from public.conversation_members m
      where m.user_id=(select auth.uid()) and m.conversation_id::text=split_part(storage.objects.name,'/',2)
        and private.dm_pair_allowed(m.conversation_id)
    )
  )
);

-- Keep this lookup in a separate invoker statement. The reciprocal
-- storage SELECT policy reads direct_messages and must not be inlined into
-- the direct_messages INSERT policy. Every lookup still runs under user RLS.
create function private.dm_uploaded_object(p_path text) returns boolean
language plpgsql stable security invoker set search_path='' as $$
begin
  return split_part(p_path,'/',1)=auth.uid()::text and exists(
    select 1 from storage.objects o where o.bucket_id='message-media' and o.name=p_path
  );
end;
$$;
revoke all on function private.dm_uploaded_object(text) from public,anon;
grant execute on function private.dm_uploaded_object(text) to authenticated;

-- A user may only attach an object that was successfully uploaded in this
-- exact conversation. Text, system and gift messages cannot grant media access.
create policy dm_own_uploaded_attachment on public.direct_messages as restrictive
for insert to authenticated with check (
  case when message_type in ('image','video','audio') then
    media_url is not null and media_url ~ '^[^/]+/[^/]+/[^/]+$'
    and split_part(media_url,'/',1)=(select auth.uid())::text
    and split_part(media_url,'/',2)=conversation_id::text
    and coalesce(media_size_bytes,0) between 1 and 52428800
    and split_part(coalesce(media_mime_type,''),'/',1)=message_type
    and media_mime_type in ('image/jpeg','image/png','image/webp','video/mp4','video/quicktime',
                            'audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/ogg')
    and private.dm_uploaded_object(media_url)
  else media_url is null end
);

-- Issuing a signed URL needs SELECT. A recipient must belong to the exact
-- conversation in the path with an undeleted matching attachment. The owner
-- may also inspect an unposted object to support failed-send cleanup.
create policy dm_private_attachment_read on storage.objects as restrictive
for select to authenticated using (
  bucket_id <> 'message-media'
  or split_part(name,'/',1)=(select auth.uid())::text
  or exists (
    select 1 from public.direct_messages dm
    where dm.media_url=storage.objects.name and dm.deleted_at is null
      and dm.message_type in ('image','video','audio')
      and dm.conversation_id::text=split_part(storage.objects.name,'/',2)
      and dm.sender_id::text=split_part(storage.objects.name,'/',1)
      and private.is_conversation_member(dm.conversation_id)
      and private.dm_pair_allowed(dm.conversation_id)
  )
);

-- Some installs predate the original upload rules. Install the narrowly
-- scoped permissions alongside the restrictions, leaving other buckets alone.
drop policy if exists "message media upload own folder" on storage.objects;
drop policy if exists "message media read conversation" on storage.objects;
drop policy if exists "message media delete own folder" on storage.objects;
create policy "message media upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id='message-media' and split_part(name,'/',1)=(select auth.uid())::text);
create policy "message media read conversation" on storage.objects for select to authenticated
  using (
    bucket_id='message-media' and (
      split_part(name,'/',1)=(select auth.uid())::text or exists (
        select 1 from public.conversation_members m
        where m.user_id=(select auth.uid()) and m.conversation_id::text=split_part(storage.objects.name,'/',2)
      )
    )
  );
create policy "message media delete own folder" on storage.objects for delete to authenticated
  using (bucket_id='message-media' and split_part(name,'/',1)=(select auth.uid())::text);
commit;
