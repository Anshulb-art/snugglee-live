-- Snugglee Milestone 2.3 - hide SECURITY DEFINER implementations from the exposed public API and add FK indexes.

alter function public.get_or_create_direct_conversation(uuid) set schema private;
alter function private.get_or_create_direct_conversation(uuid) rename to get_or_create_direct_conversation_impl;
create or replace function public.get_or_create_direct_conversation(p_peer_id uuid)
returns uuid language sql security invoker set search_path=public,private,pg_temp as $$
  select private.get_or_create_direct_conversation_impl(p_peer_id);
$$;
revoke all on function public.get_or_create_direct_conversation(uuid) from public,anon;
grant execute on function public.get_or_create_direct_conversation(uuid) to authenticated;
revoke all on function private.get_or_create_direct_conversation_impl(uuid) from public,anon;
grant execute on function private.get_or_create_direct_conversation_impl(uuid) to authenticated;

alter function public.moderate_room_member(uuid,uuid,text,integer,text) set schema private;
alter function private.moderate_room_member(uuid,uuid,text,integer,text) rename to moderate_room_member_impl;
create or replace function public.moderate_room_member(p_room_id uuid,p_target_id uuid,p_action text,p_minutes integer default null,p_reason text default null)
returns void language sql security invoker set search_path=public,private,pg_temp as $$
  select private.moderate_room_member_impl(p_room_id,p_target_id,p_action,p_minutes,p_reason);
$$;
revoke all on function public.moderate_room_member(uuid,uuid,text,integer,text) from public,anon;
grant execute on function public.moderate_room_member(uuid,uuid,text,integer,text) to authenticated;
revoke all on function private.moderate_room_member_impl(uuid,uuid,text,integer,text) from public,anon;
grant execute on function private.moderate_room_member_impl(uuid,uuid,text,integer,text) to authenticated;

create index if not exists content_moderation_flags_user_idx on public.content_moderation_flags(user_id);
create index if not exists direct_message_reactions_user_idx on public.direct_message_reactions(user_id);
create index if not exists direct_messages_gift_idx on public.direct_messages(gift_id);
create index if not exists direct_messages_reply_idx on public.direct_messages(reply_to);
create index if not exists direct_messages_sender_idx on public.direct_messages(sender_id);
create index if not exists event_reminders_user_idx on public.event_reminders(user_id);
create index if not exists friendships_requested_by_idx on public.friendships(requested_by);
create index if not exists friendships_user_b_idx on public.friendships(user_b);
create index if not exists referrals_invitee_idx on public.referrals(invitee_id);
create index if not exists room_bans_blocked_by_idx on public.room_bans(blocked_by);
create index if not exists room_bans_user_idx on public.room_bans(user_id);
create index if not exists room_live_settings_updated_by_idx on public.room_live_settings(updated_by);
create index if not exists room_messages_reply_idx on public.room_messages(reply_to);
create index if not exists room_messages_user_idx on public.room_messages(user_id);
create index if not exists room_moderation_actions_actor_idx on public.room_moderation_actions(actor_id);
create index if not exists room_music_queue_requested_by_idx on public.room_music_queue(requested_by);
create index if not exists room_reactions_user_idx on public.room_reactions(user_id);
create index if not exists room_seat_states_reserved_for_idx on public.room_seat_states(reserved_for);
create index if not exists scheduled_events_host_idx on public.scheduled_events(host_id);
create index if not exists scheduled_events_room_idx on public.scheduled_events(room_id);
create index if not exists user_blocks_blocked_idx on public.user_blocks(blocked_id);
create index if not exists user_reports_reporter_idx on public.user_reports(reporter_id);
create index if not exists user_reports_room_idx on public.user_reports(room_id);
