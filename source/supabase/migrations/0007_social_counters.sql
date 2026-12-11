-- Keep public social counters in sync with real activity.
create or replace function public.sync_moment_counters()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then
    update public.profile_social_stats set moments_count=moments_count+1,updated_at=now() where user_id=new.user_id;
    return new;
  elsif tg_op='DELETE' then
    update public.profile_social_stats set moments_count=greatest(0,moments_count-1),updated_at=now() where user_id=old.user_id;
    return old;
  end if;
  return null;
end;$$;
revoke all on function public.sync_moment_counters() from public,anon,authenticated;
drop trigger if exists trg_moment_counters on public.moments;
create trigger trg_moment_counters after insert or delete on public.moments for each row execute function public.sync_moment_counters();

create or replace function public.sync_moment_like_count()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then update public.moments set likes_count=likes_count+1 where id=new.moment_id; return new;
  elsif tg_op='DELETE' then update public.moments set likes_count=greatest(0,likes_count-1) where id=old.moment_id; return old; end if;
  return null;
end;$$;
revoke all on function public.sync_moment_like_count() from public,anon,authenticated;
drop trigger if exists trg_moment_like_count on public.moment_likes;
create trigger trg_moment_like_count after insert or delete on public.moment_likes for each row execute function public.sync_moment_like_count();

create or replace function public.sync_moment_comment_count()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then update public.moments set comments_count=comments_count+1 where id=new.moment_id; return new;
  elsif tg_op='DELETE' then update public.moments set comments_count=greatest(0,comments_count-1) where id=old.moment_id; return old; end if;
  return null;
end;$$;
revoke all on function public.sync_moment_comment_count() from public,anon,authenticated;
drop trigger if exists trg_moment_comment_count on public.moment_comments;
create trigger trg_moment_comment_count after insert or delete on public.moment_comments for each row execute function public.sync_moment_comment_count();

create or replace function public.sync_gift_received_stats()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then
    update public.profile_social_stats set gifts_received_count=gifts_received_count+new.quantity,gift_value_received=gift_value_received+new.coin_value,updated_at=now() where user_id=new.recipient_id;
    return new;
  elsif tg_op='DELETE' then
    update public.profile_social_stats set gifts_received_count=greatest(0,gifts_received_count-old.quantity),gift_value_received=greatest(0,gift_value_received-old.coin_value),updated_at=now() where user_id=old.recipient_id;
    return old;
  end if;
  return null;
end;$$;
revoke all on function public.sync_gift_received_stats() from public,anon,authenticated;
drop trigger if exists trg_gift_received_stats on public.gift_receipts;
create trigger trg_gift_received_stats after insert or delete on public.gift_receipts for each row execute function public.sync_gift_received_stats();
