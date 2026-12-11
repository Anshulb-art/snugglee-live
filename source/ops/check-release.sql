-- Read-only post-deployment inspection. Safe to run before deployment: missing items show false/null.
select current_setting('transaction_read_only') as connection_read_only,
 to_regprocedure('public.release_action(text,jsonb)') is not null as release_api,
 to_regprocedure('public.room_session(uuid,text,jsonb)') is not null as room_admission_api,
 to_regprocedure('public.sweep_room_presence()') is not null as presence_worker_rpc,
 to_regprocedure('public.event_action(text,jsonb)') is not null as event_editor_api,
 to_regprocedure('public.deliver_event_reminders()') is not null as event_reminder_rpc,
 to_regprocedure('public.account_support(text,jsonb)') is not null as account_support_api,
 to_regprocedure('public.sweep_support_diagnostics()') is not null as diagnostics_cleanup_rpc,
 to_regclass('public.payout_policy') is not null as payout_policy,
 to_regclass('public.payout_quotes') is not null as payout_quotes,
 to_regprocedure('public.room_social(uuid,text,jsonb)') is not null as room_hearts_and_gifts,
 to_regprocedure('public.claim_membership_cosmetic(text,uuid)') is not null as membership_rewards;
select n.nspname as schema_name,c.relname as table_name,c.relrowsecurity as rls_enabled
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','private') and c.relname in ('room_visits','room_access','room_invitations','payout_policy','payout_quotes','event_reminder_deliveries','support_diagnostics');
select p.proname,has_function_privilege('anon',p.oid,'EXECUTE') as anon_can_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as signed_in_can_execute
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='public' and p.proname in ('room_session','sweep_room_presence','event_action','deliver_event_reminders','account_support','sweep_support_diagnostics'))
 or (n.nspname='private' and p.proname='release_action_v370');
-- Expected: anonymous false on all rows; authenticated true only for room_session, event_action and account_support.

select exists(select 1 from information_schema.columns where table_schema='public' and table_name='gift_catalog' and column_name='crystal_price') as crystal_gifts_ready, to_regclass('private.member_public_id_seq') is not null as new_member_ids_ready;
