-- Apply after the launch-candidate and room-access migrations.
begin;
alter table public.scheduled_events add column version integer not null default 1;
revoke insert,update,delete on public.scheduled_events from authenticated,anon;
revoke insert,delete on public.event_reminders from authenticated,anon;
create index scheduled_events_due on public.scheduled_events(starts_at) where status='scheduled';
create table private.event_reminder_deliveries (
 event_id uuid references public.scheduled_events(id) on delete cascade,
 user_id uuid references public.profiles(id) on delete cascade,
 event_version integer not null, delivered_at timestamptz not null default now(),
 primary key(event_id,user_id,event_version)
);
alter table private.event_reminder_deliveries enable row level security;
create function private.event_action(p_action text,p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); e public.scheduled_events%rowtype; item uuid; linked_room uuid; starts timestamptz; ends timestamptz; n integer;
begin
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>4096 then raise exception 'Invalid event request';end if;
 item:=(p_payload->>'id')::uuid;
 if item is null then raise exception 'Missing event ID';end if;
 perform pg_advisory_xact_lock(hashtextextended(item::text,59));
 select * into e from public.scheduled_events where id=item for update;
 if p_action='remind' then
  if e.id is null then raise exception 'Event unavailable';end if;
  if not coalesce((p_payload->>'enabled')::boolean,false) then delete from public.event_reminders where event_id=item and user_id=u;return '{"enabled":false}'::jsonb;end if;
  if e.status<>'scheduled' or e.starts_at<now() then raise exception 'This event is no longer accepting reminders';end if;
  if exists(select 1 from public.user_blocks where (blocker_id=e.host_id and blocked_id=u) or (blocker_id=u and blocked_id=e.host_id)) then raise exception 'Event unavailable';end if;
  if (select count(*) from public.event_reminders where user_id=u)>=200 then raise exception 'Reminder limit reached. Remove an old reminder first.';end if;
  insert into public.event_reminders(event_id,user_id) values(item,u) on conflict do nothing;
  return '{"enabled":true}'::jsonb;
 end if;
 if p_action not in ('save','cancel') then raise exception 'Unknown event action';end if;
 if e.id is not null and e.host_id<>u then raise exception 'Only the event host can edit it';end if;
 if p_action='save' and e.id is not null and coalesce((p_payload->>'version')::int,0)=0 then return to_jsonb(e);end if; -- idempotent create retry
 if e.id is not null and e.version is distinct from (p_payload->>'version')::int then raise exception 'Event changed. Reload before editing.';end if;
 if e.id is not null and e.status<>'scheduled' then raise exception 'Only scheduled events can be changed';end if;
 insert into private.request_limits(user_id,action,window_start,count) values(u,'event_edit',date_trunc('minute',now()),1)
 on conflict(user_id,action) do update set count=case when private.request_limits.window_start=date_trunc('minute',now()) then private.request_limits.count+1 else 1 end,window_start=date_trunc('minute',now()) returning count into n;
 if n>5 then raise exception 'Please wait before editing more events';end if;
 if p_action='cancel' then
  if e.id is null then raise exception 'Event unavailable';end if;
  update public.scheduled_events set status='cancelled',updated_at=now(),version=version+1 where id=item returning * into e;
 else
  starts:=(p_payload->>'startsAt')::timestamptz;ends:=(p_payload->>'endsAt')::timestamptz;
  if starts is null or starts<now()+interval '5 minutes' or starts>now()+interval '180 days' then raise exception 'Choose a start time from 5 minutes to 180 days ahead';end if;
  if ends is null or ends<=starts or ends>starts+interval '24 hours' then raise exception 'The end must be after the start and within 24 hours';end if;
  linked_room:=nullif(p_payload->>'roomId','')::uuid;
  if linked_room is not null and not exists(select 1 from public.rooms where id=linked_room and created_by=u) then raise exception 'Choose one of your own rooms';end if;
  if coalesce(length(trim(p_payload->>'title')),0) not between 1 and 80 then raise exception 'Enter an event title (1–80 characters)';end if;
  if coalesce(p_payload->>'language','en') not in ('en','hi','ar','de','id') then raise exception 'Choose a supported event language';end if;
  if e.id is null then
   if (select count(*) from public.scheduled_events where host_id=u and status='scheduled' and starts_at>now())>=30 then raise exception 'Maximum of 30 upcoming events per host';end if;
   insert into public.scheduled_events(id,host_id,room_id,title,description,starts_at,ends_at,language_code,category)
   values(item,u,linked_room,trim(p_payload->>'title'),left(trim(p_payload->>'description'),500),starts,ends,coalesce(p_payload->>'language','en'),'Social') returning * into e;
   return to_jsonb(e);
  end if;
  update public.scheduled_events set room_id=linked_room,title=trim(p_payload->>'title'),description=left(trim(p_payload->>'description'),500),starts_at=starts,ends_at=ends,language_code=coalesce(p_payload->>'language','en'),version=version+1,updated_at=now() where id=item returning * into e;
 end if;
 insert into public.notifications(user_id,type,title,body,data)
 select r.user_id,'event_update',case when e.status='cancelled' then 'Event cancelled' else 'Event updated' end,e.title,jsonb_build_object('eventId',e.id,'startsAt',e.starts_at)
 from public.event_reminders r where r.event_id=e.id and r.user_id<>u;
 return to_jsonb(e);
end;$$;
revoke all on function private.event_action(text,jsonb) from public,anon;
grant execute on function private.event_action(text,jsonb) to authenticated;
create function public.event_action(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.event_action(p_action,p_payload);$$;
revoke all on function public.event_action(text,jsonb) from public,anon;
grant execute on function public.event_action(text,jsonb) to authenticated;
create function public.deliver_event_reminders() returns jsonb language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 with candidates as (
  select e.id,r.user_id,e.version from public.scheduled_events e join public.event_reminders r on r.event_id=e.id
  where e.status='scheduled' and e.starts_at between now()-interval '5 minutes' and now()+interval '15 minutes'
  and not exists(select 1 from private.event_reminder_deliveries d where d.event_id=e.id and d.user_id=r.user_id and d.event_version=e.version)
  and not exists(select 1 from public.account_controls a where a.user_id=r.user_id and a.status<>'active')
  and not exists(select 1 from public.user_blocks b where (b.blocker_id=e.host_id and b.blocked_id=r.user_id) or (b.blocker_id=r.user_id and b.blocked_id=e.host_id))
  order by e.starts_at,r.created_at limit 100
 ), delivered as (
  insert into private.event_reminder_deliveries(event_id,user_id,event_version) select id,user_id,version from candidates on conflict do nothing returning event_id,user_id
 )
 insert into public.notifications(user_id,type,title,body,data)
 select d.user_id,'event_reminder','Your event starts soon',e.title,jsonb_build_object('eventId',e.id,'startsAt',e.starts_at,'roomId',e.room_id)
 from delivered d join public.scheduled_events e on e.id=d.event_id;
 get diagnostics n=row_count;
 update public.scheduled_events set status='ended',updated_at=now() where status in ('scheduled','live') and coalesce(ends_at,starts_at+interval '2 hours')<now();
 return jsonb_build_object('notificationsCreated',n);
end;$$;
revoke all on function public.deliver_event_reminders() from public,anon,authenticated;
grant execute on function public.deliver_event_reminders() to service_role;
commit;
