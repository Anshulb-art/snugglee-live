const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const stages=[
 ['20260914123515_launch_candidate.sql',"to_regclass('public.release_settings') is not null","to_regprocedure('public.send_live_gift(uuid,uuid,uuid,integer,uuid)') is not null"],
 ['20260914195626_room_access_presence_quotes.sql',"to_regclass('private.room_access') is not null","to_regprocedure('public.room_session(uuid,text,jsonb)') is not null"],
 ['20260914201115_event_editor_reminders.sql',"exists(select 1 from information_schema.columns where table_schema='public' and table_name='scheduled_events' and column_name='version')","to_regprocedure('public.deliver_event_reminders()') is not null"],
 ['20260914213519_account_support_privacy.sql',"to_regclass('public.support_diagnostics') is not null","to_regprocedure('public.sweep_support_diagnostics()') is not null"],
 ['20260914230040_gifts_memberships_room_hearts.sql',"to_regclass('public.membership_cosmetics') is not null","to_regprocedure('public.room_social(uuid,text,jsonb)') is not null"],
 ['20260914234547_crystal_catalog_signup_ids.sql',"exists(select 1 from information_schema.columns where table_schema='public' and table_name='gift_catalog' and column_name='crystal_price')","to_regclass('private.member_public_id_seq') is not null"],
 ['20260915154941_room_profile_moderation.sql',"to_regclass('private.room_mutes') is not null","to_regprocedure('public.room_mic_action(uuid,text,jsonb)') is not null"],
 ['20260915161114_membership_collection.sql',"to_regclass('public.membership_decorations') is not null","to_regprocedure('public.equip_member_style(text,uuid,boolean)') is not null"],
];
let sql=`-- Snugglee 3.8.9: reviewed incremental upgrade for the existing Snugglee database.\n-- Run in the Supabase SQL editor as the project administrator after taking a backup.\n-- This file is not a fresh-database installer. Existing gift prices are retained.\n-- All eight stages run in ONE transaction. Already present stages are skipped.\n-- Partial stages stop the upgrade. Edge Functions still need their separate deployment.\nbegin;\nselect pg_advisory_xact_lock(hashtextextended('snugglee-release-upgrade',384));\ndo $snugglee_preflight$ begin\n if to_regclass('public.gift_catalog') is null or to_regclass('public.vip_tiers') is null or to_regclass('public.aristocracy_tiers') is null then raise exception 'This is not the existing Snugglee database. Stop and check the selected project.';end if;\nend;$snugglee_preflight$;\n`;
for(const [i,[file,a,b]] of stages.entries()){
 const source=fs.readFileSync(path.join(root,'supabase/migrations',file),'utf8');
 const start=source.indexOf('\nbegin;'),end=source.lastIndexOf('\ncommit;');
 if(start<0||end<start||source.slice(end).trim()!=='commit;')throw Error('Unexpected transaction envelope: '+file);
 const body=source.slice(start+8,end);
 sql+=`\n-- ${file}\ndo $snugglee_stage_${i}$ declare first_present boolean:=(${a}); last_present boolean:=(${b}); begin\n if first_present<>last_present then raise exception 'Incomplete earlier upgrade: ${file}. No changes committed. Review the database before proceeding.';\n elsif not first_present then execute $snugglee_sql_${i}$\n${body}\n$snugglee_sql_${i}$;\n end if;\nend;$snugglee_stage_${i}$;\n`;
}
sql+=`\ncommit;\nselect 'Snugglee 3.8.9 database ready' as result,\n (select count(*) from public.gift_catalog where active) as active_gifts,\n (select count(*) from public.membership_cosmetics) as membership_rewards,\n to_regprocedure('public.room_social(uuid,text,jsonb)') is not null as room_hearts_ready;\n`;
fs.writeFileSync(path.join(root,'UPDATE-BACKEND-3.8.9.sql'),sql);console.log('Prepared UPDATE-BACKEND-3.8.9.sql');
