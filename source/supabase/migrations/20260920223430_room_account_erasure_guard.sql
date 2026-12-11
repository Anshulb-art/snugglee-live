begin;
-- Cascaded membership deletion happens after its profile disappears. Do not
-- recreate profile-owned audio jobs/notices during erasure; live-user behavior
-- and all normal moderation/leave notifications remain unchanged.
create or replace function private.queue_room_audio() returns trigger language plpgsql security definer set search_path='' as $$
declare r uuid;u uuid;begin
 if tg_table_name='live_restrictions' then
  u:=new.target_user_id;
  if new.scope in('GLOBAL_CHAT','ROOM_CHAT') then return new;end if;
  if new.room_id is null then
   insert into private.room_audio_jobs(room_id,user_id,actor_id) select m.room_id,u,auth.uid() from public.room_members m where m.user_id=u
   on conflict(room_id,user_id) do update set version=private.room_audio_jobs.version+1,actor_id=auth.uid(),updated_at=now();
   update private.room_audio_jobs set version=version+1,actor_id=auth.uid(),updated_at=now() where user_id=u;
   return new;
  end if;r:=new.room_id;
 else
  r:=coalesce(new.room_id,old.room_id);u:=coalesce(new.user_id,old.user_id);
  if tg_op='UPDATE' and new.seat_number is not distinct from old.seat_number and new.mic_muted=old.mic_muted and new.room_role=old.room_role then return new;end if;
 end if;
 if not exists(select 1 from public.profiles where id=u) then return coalesce(new,old);end if;
 if exists(select 1 from public.rooms where id=r) then insert into private.room_audio_jobs(room_id,user_id,actor_id) values(r,u,auth.uid()) on conflict(room_id,user_id)do update set version=private.room_audio_jobs.version+1,actor_id=auth.uid(),updated_at=now();end if;
 return coalesce(new,old);end;$$;
create or replace function private.record_room_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare k text;n text;r uuid;u uuid;begin
 r:=coalesce(new.room_id,old.room_id);u:=coalesce(new.user_id,old.user_id);
 if tg_op='INSERT' then k:='joined';elsif tg_op='DELETE' then k:='left';
 elsif (old.room_role in('cohost','moderator')) is distinct from (new.room_role in('cohost','moderator')) then k:=case when new.room_role in('cohost','moderator') then 'admin_added' else 'admin_removed' end;
 elsif old.seat_number is distinct from new.seat_number then k:=case when new.seat_number is null then 'left_mic' when old.seat_number is null then 'joined_mic' else 'seat_moved' end;
 else return coalesce(new,old);end if;
 if not exists(select 1 from public.profiles where id=u) then return coalesce(new,old);end if;
 if not exists(select 1 from public.rooms where id=r) then return coalesce(new,old);end if;
 select display_name into n from public.profiles where id=u;
 insert into private.room_notices(room_id,user_id,kind,display_name)values(r,u,k,coalesce(n,'Member'));
 delete from private.room_notices where room_id=r and id in(select id from private.room_notices where room_id=r order by created_at desc,id desc offset 100);
 return coalesce(new,old);end;$$;
commit;
