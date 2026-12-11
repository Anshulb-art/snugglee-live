-- Owner-managed staff positions and room security. All clients are untrusted.
begin;
create table private.super_admin_slots (
 slot smallint primary key check(slot in (1,2)),
 user_id uuid unique references public.profiles(id) on delete set null,
 assigned_by uuid references public.profiles(id), updated_at timestamptz not null default now()
);
insert into private.super_admin_slots(slot) values(1),(2);
alter table private.super_admin_slots enable row level security;
revoke all on private.super_admin_slots from public,anon,authenticated;
-- Preserve any existing super admin; do not create accounts or give anyone a password.
with existing as(select id,row_number() over(order by public_id) n from public.profiles where role='super_admin')
update private.super_admin_slots s set user_id=e.id from existing e where s.slot=e.n;
alter table public.profiles drop constraint profiles_role_public_id_check;
alter table public.profiles add constraint profiles_role_public_id_check check(
 (role='owner' and public_id=1000 and unlimited_system_spend)
 or (role in ('user','super_admin') and (public_id=1001 or public_id>=10501) and not unlimited_system_spend)
 or (role in ('admin','moderator','official') and public_id between 1002 and 9999 and not unlimited_system_spend));

create or replace function public.protect_profile_system_fields() returns trigger language plpgsql set search_path='' as $$
declare owner_rpc boolean:=current_user in ('postgres','supabase_admin','service_role') and exists(select 1 from public.profiles where id=auth.uid() and role='owner');
begin
 if auth.role()='authenticated' then
  if new.public_id is distinct from old.public_id or new.unlimited_system_spend is distinct from old.unlimited_system_spend
  or (new.role is distinct from old.role and not(owner_rpc and old.role in ('user','super_admin') and new.role in ('user','super_admin')))
  or (new.verified is distinct from old.verified and not(current_user in ('postgres','supabase_admin','service_role') and private.is_privileged_admin()))
  then raise exception 'Protected profile fields cannot be changed by the client';end if;
 end if;
 new.updated_at:=now();return new;
end;$$;
create or replace function private.protect_profile_sensitive_fields() returns trigger language plpgsql set search_path='' as $$
begin
 if coalesce(auth.role(),'')<>'service_role' then
  new.public_id:=old.public_id;new.unlimited_system_spend:=old.unlimited_system_spend;
  if not(current_user in ('postgres','supabase_admin','service_role') and exists(select 1 from public.profiles where id=auth.uid() and role='owner') and old.role in ('user','super_admin') and new.role in ('user','super_admin')) then new.role:=old.role;end if;
  if not(current_user in ('postgres','supabase_admin','service_role') and private.is_privileged_admin()) then new.verified:=old.verified;end if;
 end if;return new;
end;$$;
create function private.limit_super_admins() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.role='super_admin' then
  perform pg_advisory_xact_lock(3814,2);
  if (select count(*) from public.profiles where role='super_admin' and id<>new.id)>=2 then raise exception 'Only two super-admin positions are available';end if;
 end if;return new;
end;$$;
revoke all on function private.limit_super_admins() from public,anon,authenticated;
create trigger limit_super_admins before insert or update of role on public.profiles for each row execute function private.limit_super_admins();

create function private.platform_staff(p_action text,p_slot integer default null,p_user uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); previous uuid;result jsonb;
begin
 perform pg_advisory_xact_lock(3814,2);
 perform 1 from public.profiles where id=u and role='owner' for share;
 if not found then raise exception 'Only the owner can assign or remove super admins';end if;
 if p_action not in ('list','assign','revoke') or p_action is null then raise exception 'Invalid staff action';end if;
 if p_action<>'list' then
  if p_slot is null or p_slot not in (1,2) then raise exception 'Choose super-admin position 1 or 2';end if;
  select user_id into previous from private.super_admin_slots where slot=p_slot for update;
  if p_action='assign' then
   if p_user is null or p_user=u then raise exception 'Choose an existing regular account';end if;
   perform 1 from public.profiles where id=p_user and role='user' for update;
   if not found then raise exception 'Choose an existing regular account';end if;
   if exists(select 1 from public.account_controls where user_id=p_user and status<>'active') then raise exception 'Restore account access before assigning staff';end if;
  end if;
  if previous is not null then update public.profiles set role='user' where id=previous and role='super_admin';delete from private.room_staff_visibility where user_id=previous;end if;
  update private.super_admin_slots set user_id=case when p_action='assign' then p_user else null end,assigned_by=u,updated_at=now() where slot=p_slot;
  if p_action='assign' then
   update public.profiles set role='super_admin' where id=p_user;
   delete from public.room_bans where user_id=p_user;
   delete from private.room_mutes where user_id=p_user;
   update public.room_members set mic_muted=true where user_id=p_user;
  end if;
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'super_admin_'||p_action,'user',coalesce(p_user,previous)::text,jsonb_build_object('slot',p_slot,'previousUser',previous));
 end if;
 select jsonb_agg(jsonb_build_object('slot',s.slot,'userId',s.user_id,'displayName',p.display_name,'publicId',p.public_id) order by s.slot) into result from private.super_admin_slots s left join public.profiles p on p.id=s.user_id;
 return result;
end;$$;
revoke all on function private.platform_staff(text,integer,uuid) from public,anon;
grant execute on function private.platform_staff(text,integer,uuid) to authenticated;
create function public.platform_staff(p_action text,p_slot integer default null,p_user uuid default null) returns jsonb language sql security invoker set search_path='' as $$select private.platform_staff(p_action,p_slot,p_user);$$;
revoke all on function public.platform_staff(text,integer,uuid) from public,anon;
grant execute on function public.platform_staff(text,integer,uuid) to authenticated;

-- Guard old clients and direct API calls, including financial actions.
alter function private.release_action(text,jsonb) rename to release_action_before_staff_3814;
revoke all on function private.release_action_before_staff_3814(text,jsonb) from public,anon,authenticated;
create function private.release_action(p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();role_name text;result jsonb;
begin
 select role::text into role_name from public.profiles where id=u for share;
 if p_action='admin_action' and p_payload->>'action' in ('payout_approve','payout_reject','payout_paid') and role_name<>'owner' then raise exception 'Only the owner can authorize payouts';end if;
 if p_action in ('block','report') and exists(select 1 from public.profiles where id=nullif(p_payload->>'userId','')::uuid and role in ('owner','super_admin')) then raise exception 'Protected platform account';end if;
 result:=private.release_action_before_staff_3814(p_action,p_payload);
 if p_action='admin_overview' and role_name<>'owner' then result:=result-'payouts';end if;
 return result;
end;$$;
revoke all on function private.release_action(text,jsonb) from public,anon;
grant execute on function private.release_action(text,jsonb) to authenticated;
create or replace function public.release_action(p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.release_action(p_action,p_payload);$$;

-- Remove permissive legacy mutation policies: one checked permission governs room-wide settings.
drop policy if exists "room live settings manager insert" on public.room_live_settings;
drop policy if exists "room live settings manager update" on public.room_live_settings;
revoke insert,update,delete on public.room_seat_states from authenticated,anon;
create or replace function private.can_control_room_audio(p_room uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(private.room_member_rank(p_room,auth.uid())>=3,false)
 and exists(select 1 from public.rooms r where r.id=p_room and (r.created_by=auth.uid() or private.room_member_rank(p_room,auth.uid())>private.room_member_rank(p_room,r.created_by)))
 and exists(select 1 from public.room_members where room_id=p_room and user_id=auth.uid() and last_seen_at>now()-interval '90 seconds');
$$;
-- Keep room ownership and privileged creators protected even from old update paths.
create policy protected_room_changes on public.rooms as restrictive for update to authenticated
 using(private.can_control_room_audio(id)) with check(private.can_control_room_audio(id));
revoke delete on public.rooms from authenticated,anon;
create function private.protect_room_owner() returns trigger language plpgsql set search_path='' as $$
begin
 if auth.role()='authenticated' and new.created_by is distinct from old.created_by then raise exception 'Room ownership cannot be changed';end if;
 return new;
end;$$;
revoke all on function private.protect_room_owner() from public,anon,authenticated;
create trigger protect_room_owner before update on public.rooms for each row execute function private.protect_room_owner();
alter table public.rooms add column if not exists cover_url text;
create function private.edit_room(p_room uuid,p_name text,p_photo text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();
begin
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,388));
 perform 1 from public.profiles where id=u for share;
 if not private.can_control_room_audio(p_room) then raise exception 'Only the host or higher platform staff can edit this room';end if;
 if length(trim(p_name)) not between 2 and 60 then raise exception 'Room name must contain 2–60 characters';end if;
 if p_photo is not null and (length(p_photo)>2048 or p_photo not like 'https://%/storage/v1/object/public/room-backgrounds/'||u::text||'/'||p_room::text||'/%') then raise exception 'Upload a room photo from this account';end if;
 update public.rooms set name=trim(p_name),cover_url=coalesce(p_photo,cover_url),updated_at=now() where id=p_room and is_live;
 if not found then raise exception 'Room has ended';end if;
 insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'edit_room','room',p_room::text,jsonb_build_object('name',trim(p_name)));
 return jsonb_build_object('ok',true);
end;$$;
revoke all on function private.edit_room(uuid,text,text) from public,anon;
grant execute on function private.edit_room(uuid,text,text) to authenticated;
create function public.edit_room(p_room uuid,p_name text,p_photo text default null) returns jsonb language sql security invoker set search_path='' as $$select private.edit_room(p_room,p_name,p_photo);$$;
revoke all on function public.edit_room(uuid,text,text) from public,anon;
grant execute on function public.edit_room(uuid,text,text) to authenticated;

create or replace function private.room_voice_state(p_room uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); m public.room_members%rowtype; forced boolean; deadline timestamptz; gate boolean;
begin
 select * into m from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds';
 if not found or not exists(select 1 from public.rooms where id=p_room and is_live) then raise exception 'Join a live room before using voice';end if;
 if exists(select 1 from public.room_bans where room_id=p_room and user_id=u and (expires_at is null or expires_at>now())) then raise exception 'Room access is blocked';end if;
 select expires_at into deadline from private.room_mutes where room_id=p_room and user_id=u and (expires_at is null or expires_at>now());forced:=found;
 gate:=private.room_staff_hidden(p_room,u) or forced or (coalesce((select mute_all from public.room_live_settings where room_id=p_room),false) and not exists(select 1 from public.rooms where id=p_room and created_by=u) and coalesce(private.room_member_rank(p_room,u),0)<90)
  or (coalesce((select muted_by_host from public.room_seat_states where room_id=p_room and seat_number=m.seat_number),false) and coalesce(private.room_member_rank(p_room,u),0)<90);
 return jsonb_build_object('roomRole',m.room_role,'micMuted',m.mic_muted or gate,'moderationMuted',forced,'moderationMutedUntil',deadline,
 'canPublish',m.seat_number is not null and m.room_role in('host','cohost','moderator','speaker') and not gate);
end;$$;

create or replace function private.room_game_action(p_room uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); g public.room_game_sessions%rowtype; v_state jsonb; players jsonb;
 idx integer; n integer; turn_idx integer; round_no integer; qid integer; correct integer; cell integer;
 mark text; board jsonb; winner text; host boolean; line integer[]; answer_score integer; question_order jsonb;
begin
 if p_room is null or p_payload is null or octet_length(p_payload::text)>4096 then raise exception 'Invalid game request';end if;
 if not exists(select 1 from public.rooms r where r.id=p_room and r.is_live and r.games_enabled and (r.created_by=u or exists(select 1 from public.room_members m where m.room_id=r.id and m.user_id=u and m.last_seen_at>now()-interval '90 seconds'))) then raise exception 'Join a live room with games enabled';end if;
 host:=coalesce(private.room_member_rank(p_room,u),0)>=2 and exists(select 1 from public.rooms r where r.id=p_room and (r.created_by=u or private.room_member_rank(p_room,r.created_by)<90 or private.room_member_rank(p_room,u)>private.room_member_rank(p_room,r.created_by)));
 if p_action<>'get' and private.room_staff_hidden(p_room,u) then raise exception 'Become visible before playing';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,44));
 select * into g from public.room_game_sessions where room_id=p_room order by updated_at desc limit 1 for update;
 if p_action='get' then return case when g.id is null then 'null'::jsonb else to_jsonb(g) end;end if;
 if p_action='create' then
  if not host then raise exception 'The host starts room games';end if;
  if g.id is not null and g.status<>'finished' then return to_jsonb(g);end if;
  insert into public.room_game_sessions(room_id,game_key,created_by,state)
  values(p_room,p_payload->>'game',u,jsonb_build_object('players',jsonb_build_array(jsonb_build_object('id',u,'name',(select display_name from public.profiles where id=u))),'scores','{}'::jsonb,'turn',0,'round',1))
  returning * into g;return to_jsonb(g);
 end if;
 if g.id is null or g.status='finished' then raise exception 'The host can start a new game';end if;
 if p_payload->>'sessionId' is distinct from g.id::text then raise exception 'Game changed. Refresh and try again.';end if;
 if p_action not in ('join','leave') and (p_payload->>'version')::bigint is distinct from g.version then raise exception 'Game updated. Try again.';end if;
 v_state:=g.state;players:=v_state->'players';n:=jsonb_array_length(players);
 select ord::integer-1 into idx from jsonb_array_elements(players) with ordinality x(value,ord) where value->>'id'=u::text;
 if p_action='join' then
  if g.status<>'lobby' then raise exception 'Wait for the next round';end if;
  if idx is not null then return to_jsonb(g);end if;
  if n>=(case when g.game_key='tictactoe' then 2 else 12 end) then raise exception 'Game is full';end if;
  v_state:=jsonb_set(v_state,'{players}',players||jsonb_build_array(jsonb_build_object('id',u,'name',(select display_name from public.profiles where id=u))));
 elsif p_action='leave' then
  if idx is null then return to_jsonb(g);end if;
  if g.status='lobby' then v_state:=jsonb_set(v_state,'{players}',players-idx);
  else g.status:='finished';v_state:=v_state||'{"result":"A player left. Start a new game."}'::jsonb;end if;
 elsif p_action='end' then
  if not host then raise exception 'Host access required';end if;g.status:='finished';v_state:=v_state||'{"result":"Game ended by the host"}'::jsonb;
 elsif p_action='start' then
  if not host or g.status<>'lobby' then raise exception 'Only the host can start the lobby';end if;
  if n<2 then raise exception 'At least two players must join';end if;
  g.status:='running';
  if g.game_key='quiz' then
   select jsonb_agg(id) into question_order from (select id from private.quiz_questions order by random() limit 5)q;
   v_state:=private.game_question(v_state||jsonb_build_object('questionOrder',question_order),1);
  elsif g.game_key='tictactoe' then v_state:=v_state||'{"board":["","","","","","","","",""],"turn":0,"deadline":null}'::jsonb;
  else v_state:=v_state||'{"prompt":"Choose Truth or Dare. You can always skip.","turn":0}'::jsonb;end if;
 elsif idx is null then raise exception 'Join the game before playing';
 elsif g.status<>'running' then raise exception 'The game has not started';
 elsif g.game_key='tictactoe' and p_action='move' then
  turn_idx:=(v_state->>'turn')::integer;cell:=(p_payload->>'cell')::integer;board:=v_state->'board';
  if idx<>turn_idx then raise exception 'It is not your turn';end if;
  if cell is null or cell<0 or cell>8 or board->>cell<>'' then raise exception 'Choose an empty square';end if;
  mark:=case when idx=0 then 'X' else 'O' end;board:=jsonb_set(board,array[cell::text],to_jsonb(mark));
  foreach line slice 1 in array array[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]] loop
   if board->>line[1]=mark and board->>line[2]=mark and board->>line[3]=mark then winner:=mark;end if;
  end loop;
  v_state:=v_state||jsonb_build_object('board',board,'turn',1-turn_idx);
  if winner is not null then g.status:='finished';v_state:=v_state||jsonb_build_object('result',(players->idx->>'name')||' wins!');elsif not board @> '[""]'::jsonb then g.status:='finished';v_state:=v_state||'{"result":"Draw!"}'::jsonb;end if;
 elsif g.game_key='truth' and p_action in ('truth','dare','skip','done') then
  if idx<>(v_state->>'turn')::integer then raise exception 'It is not your turn';end if;
  if p_action in ('skip','done') then v_state:=v_state||jsonb_build_object('turn',(idx+1)%n,'prompt','Choose Truth or Dare. You can always skip.');
  elsif p_action='truth' then v_state:=v_state||jsonb_build_object('prompt',(array['What hobby would you love to try?','What is your happiest childhood memory?','What song always improves your mood?','What is a small goal you achieved recently?','Where would you like to travel?'])[1+floor(random()*5)::integer]);
  else v_state:=v_state||jsonb_build_object('prompt',(array['Do your best movie narrator voice.','Describe yourself using three funny words.','Hum a tune for the room to guess.','Give someone in the room a kind compliment.','Tell a story using only five words.'])[1+floor(random()*5)::integer]);end if;
 elsif g.game_key='quiz' and p_action in ('answer','next') then
  round_no:=(v_state->>'round')::integer;qid:=(v_state->>'questionId')::integer;
  if p_action='answer' then
   if (v_state->'answered') @> to_jsonb(array[u::text]) then raise exception 'You already answered';end if;
   if now()>(v_state->>'deadline')::timestamptz then raise exception 'Time is up';end if;
   correct:=(p_payload->>'answer')::integer;if correct is null or correct not between 0 and 3 then raise exception 'Choose an answer';end if;
   select case when answer=correct then 1 else 0 end into answer_score from private.quiz_questions where id=qid;
   v_state:=jsonb_set(v_state,'{scores}',(v_state->'scores')||jsonb_build_object(u::text,coalesce((v_state->'scores'->>u::text)::integer,0)+answer_score));
   v_state:=jsonb_set(v_state,'{answered}',(v_state->'answered')||to_jsonb(array[u::text]));
  elsif not host or now()<(v_state->>'deadline')::timestamptz then raise exception 'The host can advance after time is up';end if;
  if jsonb_array_length(v_state->'answered')=n or p_action='next' then
   if round_no>=5 then g.status:='finished';v_state:=v_state||'{"result":"Quiz complete! Final scores below."}'::jsonb;
   else v_state:=private.game_question(v_state,round_no+1);end if;
  end if;
 else raise exception 'Invalid game action';end if;
 update public.room_game_sessions set state=v_state,status=g.status,version=version+1,updated_at=now() where id=g.id returning * into g;
 return to_jsonb(g);
end;$$;

create table private.room_staff_visibility (
 room_id uuid not null references public.rooms(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 invisible boolean not null default false,updated_at timestamptz not null default now(),primary key(room_id,user_id)
);
alter table private.room_staff_visibility enable row level security;
revoke all on private.room_staff_visibility from public,anon,authenticated;
create function private.room_staff_hidden(p_room uuid,p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.room_staff_visibility v join public.profiles p on p.id=v.user_id where v.room_id=p_room and v.user_id=p_user and v.invisible and p.role in ('owner','super_admin'));
$$;
revoke all on function private.room_staff_hidden(uuid,uuid) from public,anon;
grant execute on function private.room_staff_hidden(uuid,uuid) to authenticated;
create policy invisible_staff_presence on public.room_members as restrictive for select to authenticated using(user_id=auth.uid() or not private.room_staff_hidden(room_id,user_id));
create policy invisible_staff_chat on public.room_messages as restrictive for insert to authenticated with check(not private.room_staff_hidden(room_id,auth.uid()));
create policy protected_staff_blocks on public.user_blocks as restrictive for insert to authenticated with check(not exists(select 1 from public.profiles where id=blocked_id and role in ('owner','super_admin')));
create policy protected_staff_reports on public.user_reports as restrictive for insert to authenticated with check(not exists(select 1 from public.profiles where id=reported_user_id and role in ('owner','super_admin')));

create function private.room_visibility(p_room uuid,p_invisible boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();
begin
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,388));
 perform 1 from public.profiles where id=u and role in ('owner','super_admin') for share;
 if not found then raise exception 'Invisible mode is reserved for owner and super admins';end if;
 if p_invisible is not null then
  if not exists(select 1 from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds') then raise exception 'Join the room first';end if;
  if p_invisible and exists(select 1 from public.rooms where id=p_room and created_by=u) then raise exception 'The room host must stay visible while hosting';end if;
  insert into private.room_staff_visibility(room_id,user_id,invisible) values(p_room,u,p_invisible) on conflict(room_id,user_id) do update set invisible=excluded.invisible,updated_at=now();
  if p_invisible then
   update public.room_members set seat_number=null,mic_muted=true,room_role='listener' where room_id=p_room and user_id=u;
   update public.room_mic_requests set status='cancelled',decided_at=now(),decided_by=u where room_id=p_room and user_id=u and status='pending';
   delete from private.room_notices where room_id=p_room and user_id=u;
  end if;
  insert into public.audit_logs(actor_id,action,target_type,target_id,metadata) values(u,'room_visibility','room',p_room::text,jsonb_build_object('invisible',p_invisible));
 end if;
 return jsonb_build_object('invisible',private.room_staff_hidden(p_room,u));
end;$$;
revoke all on function private.room_visibility(uuid,boolean) from public,anon;
grant execute on function private.room_visibility(uuid,boolean) to authenticated;
create function public.room_visibility(p_room uuid,p_invisible boolean default null) returns jsonb language sql security invoker set search_path='' as $$select private.room_visibility(p_room,p_invisible);$$;
revoke all on function public.room_visibility(uuid,boolean) from public,anon;
grant execute on function public.room_visibility(uuid,boolean) to authenticated;

alter function private.room_social(uuid,text,jsonb) rename to room_social_before_staff_3814;
revoke all on function private.room_social_before_staff_3814(uuid,text,jsonb) from public,anon,authenticated;
create function private.room_social(p_room uuid,p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();result jsonb;
begin
 if private.room_staff_hidden(p_room,u) and p_action not in ('snapshot','get') then raise exception 'Become visible before interacting';end if;
 result:=private.room_social_before_staff_3814(p_room,p_action,p_payload);
 if result ? 'notices' then result:=jsonb_set(result,'{notices}',coalesce((select jsonb_agg(n) from jsonb_array_elements(result->'notices') n where not private.room_staff_hidden(p_room,(n->>'user_id')::uuid)),'[]'::jsonb));end if;
 if result ? 'identities' then
 result:=jsonb_set(result,'{identities}',coalesce((select jsonb_agg(i||jsonb_build_object(
 'level',public.level_for_points('user'::public.level_track,coalesce(lp.user_points,0)),
 'badges',coalesce((select jsonb_agg(b.name order by b.name) from public.user_badges ub join public.badge_catalog b on b.id=ub.badge_id where ub.user_id=(i->>'user_id')::uuid and ub.equipped and b.active),'[]'::jsonb)))
 from jsonb_array_elements(result->'identities') i left join public.level_progress lp on lp.user_id=(i->>'user_id')::uuid
 where not private.room_staff_hidden(p_room,(i->>'user_id')::uuid)),'[]'::jsonb));end if;
 return result;
end;$$;
revoke all on function private.room_social(uuid,text,jsonb) from public,anon;
grant execute on function private.room_social(uuid,text,jsonb) to authenticated;
create or replace function public.room_social(p_room uuid,p_action text default 'snapshot',p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.room_social(p_room,p_action,p_payload);$$;

-- Presence cannot be made visible by assigning a hidden listener to a mic.
create function private.enforce_hidden_listener() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if private.room_staff_hidden(new.room_id,new.user_id) then new.seat_number:=null;new.room_role:='listener';new.mic_muted:=true;end if;
 return new;
end;$$;
revoke all on function private.enforce_hidden_listener() from public,anon,authenticated;
create trigger enforce_hidden_listener before insert or update on public.room_members for each row execute function private.enforce_hidden_listener();

alter function private.room_mic_action(uuid,text,jsonb) rename to room_mic_action_before_staff_3814;
revoke all on function private.room_mic_action_before_staff_3814(uuid,text,jsonb) from public,anon,authenticated;
create function private.room_mic_action(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_action='request' and private.room_staff_hidden(p_room,auth.uid()) then raise exception 'Become visible before requesting a mic';end if;
 return private.room_mic_action_before_staff_3814(p_room,p_action,p_payload);
end;$$;
revoke all on function private.room_mic_action(uuid,text,jsonb) from public,anon;
grant execute on function private.room_mic_action(uuid,text,jsonb) to authenticated;
create or replace function public.room_mic_action(p_room uuid,p_action text,p_payload jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select private.room_mic_action(p_room,p_action,p_payload);$$;

-- Invisible listeners cannot expose their presence through outgoing room events.
create policy invisible_staff_reactions on public.room_reactions as restrictive for insert to authenticated with check(not private.room_staff_hidden(room_id,auth.uid()));
create function private.prevent_hidden_gift() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.room_id is not null and private.room_staff_hidden(new.room_id,new.sender_id) then raise exception 'Become visible before sending a room gift';end if;
 return new;
end;$$;
revoke all on function private.prevent_hidden_gift() from public,anon,authenticated;
create trigger prevent_hidden_gift before insert on public.gift_receipts for each row execute function private.prevent_hidden_gift();
notify pgrst,'reload schema';
commit;
