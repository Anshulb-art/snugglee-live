begin;

-- Retain direct-message rows for push delivery, but do not count them again
-- as Snugglee Team/system unread items.
create or replace function private.unread_summary() returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active(); direct_count bigint; system_count bigint; bag_count bigint; seen timestamptz;
begin
 select coalesce(bag_seen_at,'epoch'::timestamptz) into seen from private.user_notification_state where user_id=u;
 if seen is null then seen:='epoch'::timestamptz;end if;
 select count(*) into direct_count from public.direct_messages d join public.conversation_members m on m.conversation_id=d.conversation_id and m.user_id=u where d.sender_id<>u and d.deleted_at is null and d.created_at>coalesce(m.last_read_at,m.joined_at);
 select count(*) into system_count from public.notifications where user_id=u and read_at is null and type<>'direct_message';
 select (select count(*) from public.user_cosmetics where user_id=u and acquired_at>seen)+(select count(*) from public.user_badges where user_id=u and acquired_at>seen) into bag_count;
 return jsonb_build_object('directUnread',direct_count,'systemUnread',system_count,'messageUnread',direct_count+system_count,'bagUnread',bag_count);
end;$$;
revoke all on function private.unread_summary() from public,anon;
grant execute on function private.unread_summary() to authenticated;

commit;
