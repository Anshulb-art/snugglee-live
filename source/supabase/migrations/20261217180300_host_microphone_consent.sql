-- A host owns seat 1 immediately. A seat is permission to speak, not consent
-- to start recording. Apply this only to new visits, never to an active call.
create or replace function private.start_host_microphone_muted()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.mic_muted := true;
  return new;
end;
$$;
revoke all on function private.start_host_microphone_muted() from public, anon, authenticated;

drop trigger if exists start_host_microphone_muted on public.room_members;
create trigger start_host_microphone_muted
before insert on public.room_members
for each row when (new.room_role = 'host' and new.mic_muted is not true)
execute function private.start_host_microphone_muted();
