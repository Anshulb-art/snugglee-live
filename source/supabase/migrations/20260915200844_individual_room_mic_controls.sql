-- Snugglee 3.8.11: atomic per-seat controls with the same host/admin hierarchy.
begin;
create function private.room_seat_control(p_room uuid,p_action text,p_seat integer default null,p_target uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); r public.rooms%rowtype; t public.room_members%rowtype; n integer;
begin
 if p_action is null or p_action not in('mute','unmute','lock','unlock','lock_empty','unlock_empty') then raise exception 'Unsupported seat action';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_room::text,388));
 select * into r from public.rooms where id=p_room and is_live for share;
 if not found then raise exception 'Room has ended';end if;
 if not exists(select 1 from public.room_members where room_id=p_room and user_id=u and last_seen_at>now()-interval '90 seconds') then raise exception 'Join the room before managing microphones';end if;
 if coalesce(private.room_member_rank(p_room,u),0)<2 then raise exception 'Only a host or room admin can manage microphones';end if;
 if p_action in('lock_empty','unlock_empty') then
  if p_seat is not null or p_target is not null then raise exception 'Do not select a member for empty-seat controls';end if;
  -- Never touch an occupied seat, including a disconnected member awaiting presence cleanup.
  for n in select s from generate_series(2,r.seat_count) s where not exists(select 1 from public.room_members where room_id=p_room and seat_number=s) loop
   insert into public.room_seat_states(room_id,seat_number,locked,muted_by_host,updated_at)
   values(p_room,n,p_action='lock_empty',p_action='lock_empty',now())
   on conflict(room_id,seat_number) do update set locked=excluded.locked,muted_by_host=excluded.muted_by_host,updated_at=excluded.updated_at;
  end loop;
  return jsonb_build_object('ok',true);
 end if;
 if p_seat is null or p_seat<1 or p_seat>r.seat_count then raise exception 'Invalid mic seat';end if;
 select * into t from public.room_members where room_id=p_room and seat_number=p_seat for update;
 if t.user_id is distinct from p_target then raise exception 'The person on this mic changed. Refresh and try again';end if;
 if t.user_id is not null then
  if t.last_seen_at<=now()-interval '90 seconds' then raise exception 'This member has left the room';end if;
  perform private.assert_room_target(p_room,t.user_id);
 end if;
 if p_action in('lock','unlock') then
  if p_seat=1 or t.user_id=r.created_by then raise exception 'The host mic cannot be locked';end if;
  insert into public.room_seat_states(room_id,seat_number,locked,muted_by_host,updated_at)
  values(p_room,p_seat,p_action='lock',p_action='lock',now())
  on conflict(room_id,seat_number) do update set locked=excluded.locked,muted_by_host=excluded.muted_by_host,updated_at=excluded.updated_at;
  if p_action='lock' and t.user_id is not null then
   update public.room_members set mic_muted=true where room_id=p_room and user_id=t.user_id;
  end if;
 else
  if t.user_id is null then raise exception 'This mic seat is empty';end if;
  if p_action='unmute' then
   if exists(select 1 from public.room_seat_states where room_id=p_room and seat_number=p_seat and locked) then raise exception 'Unlock this mic first';end if;
   if exists(select 1 from public.room_live_settings where room_id=p_room and mute_all) then raise exception 'The host must turn off Mute all first';end if;
   update public.room_seat_states set muted_by_host=false,updated_at=now() where room_id=p_room and seat_number=p_seat;
  end if;
  perform private.moderate_room_member_impl(p_room,t.user_id,p_action,null,null);
  -- Releasing a restriction must never start another person's device capture.
 end if;
 return jsonb_build_object('ok',true);
end;$$;
revoke all on function private.room_seat_control(uuid,text,integer,uuid) from public,anon;
grant execute on function private.room_seat_control(uuid,text,integer,uuid) to authenticated;
create function public.room_seat_control(p_room uuid,p_action text,p_seat integer default null,p_target uuid default null)
returns jsonb language sql security invoker set search_path='' as $$select private.room_seat_control(p_room,p_action,p_seat,p_target);$$;
revoke all on function public.room_seat_control(uuid,text,integer,uuid) from public,anon;
grant execute on function public.room_seat_control(uuid,text,integer,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
