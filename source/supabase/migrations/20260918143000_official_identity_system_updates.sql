-- Official identities and server-owned Snugglee Team notifications.
begin;

create or replace function private.public_id_system_message() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.public_id is distinct from old.public_id then
    perform private.snugglee_message(
      new.id,
      'id_changed',
      'Your Snugglee ID has changed',
      'Congratulations! Your Snugglee ID has been changed from '||old.public_id||' to '||new.public_id||'.',
      jsonb_build_object('oldPublicId',old.public_id,'newPublicId',new.public_id)
    );
  end if;
  return new;
end;$$;
revoke all on function private.public_id_system_message() from public,anon,authenticated;
drop trigger if exists profile_public_id_system_message on public.profiles;
create trigger profile_public_id_system_message
after update of public_id on public.profiles
for each row execute function private.public_id_system_message();

create table if not exists private.global_event_announcements(
  event_id uuid primary key references public.scheduled_events(id) on delete cascade,
  announced_at timestamptz not null default now()
);
alter table private.global_event_announcements enable row level security;
revoke all on private.global_event_announcements from public,anon,authenticated;

create or replace function private.global_event_system_message() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.promoted and new.status='scheduled'
     and (tg_op='INSERT' or old.promoted is distinct from true)
     and not exists(select 1 from private.global_event_announcements where event_id=new.id) then
    insert into private.global_event_announcements(event_id) values(new.id);
    insert into public.notifications(user_id,type,title,body,data)
    select p.id,'global_event','New Snugglee event: '||new.title,
      coalesce(nullif(new.description,''),'A new official event is coming. Tap to see the details.'),
      jsonb_build_object('eventId',new.id,'startsAt',new.starts_at,'roomId',new.room_id)
    from public.profiles p
    where not exists(select 1 from public.account_controls a where a.user_id=p.id and a.status<>'active');
  end if;
  return new;
end;$$;
revoke all on function private.global_event_system_message() from public,anon,authenticated;
drop trigger if exists global_event_system_message on public.scheduled_events;
create trigger global_event_system_message
after insert or update of promoted on public.scheduled_events
for each row execute function private.global_event_system_message();

-- These fields remain client-protected. Temporarily suspend only the server guard
-- while this trusted migration awards the two named official accounts.
alter table public.profiles disable trigger protect_profile_sensitive_fields;
update public.profiles
set verified=true
where public_id in (1000,1001) and role in ('owner','super_admin');
alter table public.profiles enable trigger protect_profile_sensitive_fields;

insert into public.user_badges(user_id,badge_id,source,equipped)
select p.id,b.id,'official_identity',true
from public.profiles p
join public.badge_catalog b on b.sku='snugglee_verified'
where p.public_id in (1000,1001) and p.role in ('owner','super_admin')
on conflict(user_id,badge_id) do update set equipped=true;

select private.snugglee_message(
  p.id,
  'official_identity',
  'Congratulations on becoming Super Admin',
  'Congratulations, Sia! You have been appointed Super Admin. Your Official tag and blue verification badge are ready. Open My Bag to unlock and equip your rewards.',
  jsonb_build_object('role','super_admin','badge','snugglee_verified')
)
from public.profiles p
where p.public_id=1001 and p.role='super_admin';

select private.snugglee_message(
  p.id,
  'official_identity',
  'Your Owner identity is verified',
  'Your Snugglee Owner account now has the Official tag and blue verification badge. Open My Bag to view and equip your reward.',
  jsonb_build_object('role','owner','badge','snugglee_verified')
)
from public.profiles p
where p.public_id=1000 and p.role='owner';

commit;
