-- Run on the intended Supabase project AFTER the live-room migration and Edge deployment.
-- Create Vault secrets room_audio_project_url and room_audio_worker_secret first.
-- The latter must match ROOM_AUDIO_WORKER_SECRET in Edge Function secrets.
begin;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
do $$begin
 if not exists(select 1 from vault.decrypted_secrets where name='room_audio_project_url' and decrypted_secret ~ '^https://[a-z0-9-]+\.supabase\.co$') or
 not exists(select 1 from vault.decrypted_secrets where name='room_audio_worker_secret' and length(decrypted_secret)>=32) then
 raise exception 'Configure the two room audio Vault secrets before installation';end if;
end;$$;
create or replace function private.dispatch_room_audio_jobs() returns void language plpgsql security definer set search_path='' as $$
declare endpoint text;worker_secret text;begin
 -- Avoid idle HTTP invocations; this also detects expiry without cosmetic client timers.
 if not exists(select 1 from private.room_audio_jobs j where (j.leased_until is null or j.leased_until<now()) and
 (j.version>j.applied_version or j.desired_join is distinct from (private.room_audio_desired(j.room_id,j.user_id)->>'block_join')::boolean or j.desired_publish is distinct from (private.room_audio_desired(j.room_id,j.user_id)->>'block_publish')::boolean)) then return;end if;
 select decrypted_secret into endpoint from vault.decrypted_secrets where name='room_audio_project_url';
 select decrypted_secret into worker_secret from vault.decrypted_secrets where name='room_audio_worker_secret';
 perform net.http_post(url:=endpoint||'/functions/v1/apply-room-moderation',headers:=jsonb_build_object('Content-Type','application/json','x-room-worker-secret',worker_secret),body:='{}'::jsonb,timeout_milliseconds:=100000);
end;$$;
revoke all on function private.dispatch_room_audio_jobs() from public,anon,authenticated;
select cron.schedule('snugglee-room-audio','5 seconds','select private.dispatch_room_audio_jobs();');
commit;
