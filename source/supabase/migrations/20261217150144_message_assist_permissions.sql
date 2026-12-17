-- A brief, revocable agreement about an exact set of text excerpts.
-- No message contents, model outputs or provider keys are persisted here.
begin;
create table private.assist_permissions (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  fingerprint text not null,
  expires_at timestamptz not null,
  primary key (conversation_id, member_id)
);
create index assist_permissions_by_member on private.assist_permissions(member_id);
alter table private.assist_permissions enable row level security;
revoke all on private.assist_permissions from public, anon, authenticated, service_role;

-- Derive the partner, actual excerpts and expiry here. Clients can approve
-- only their own side of this conversation, never set another user's status.
create function private.assist_chat(p_conversation uuid, p_action text, p_fingerprint text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid();
  pair uuid[];
  snapshot jsonb;
  fingerprint_now text;
  mine_until timestamptz;
  both_until timestamptz;
begin
  if u is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  -- Always let a member withdraw access, including after a block or removal.
  if p_action='revoke' then
    delete from private.assist_permissions where member_id=u and conversation_id=p_conversation;
    return jsonb_build_object('approved',false,'ready',false);
  end if;
  perform private.assert_active();
  -- Wait for the caller's quota row before reading the current permissions.
  -- All subsequent access or snapshot failures roll this reservation back.
  if p_action='use' then
    begin
      perform private.reserve_provider_usage('assist');
    exception when raise_exception then
      if sqlerrm='Daily usage limit reached' then
        raise exception 'Assist limit reached' using errcode='PT429';
      end if;
      raise;
    end;
  end if;
  if p_action is null or p_action not in ('preview','approve','use')
    or not private.dm_pair_allowed(p_conversation)
    or not exists(select 1 from public.conversations where id=p_conversation and kind='direct') then
    raise exception 'Chat unavailable' using errcode = '42501';
  end if;
  select array_agg(user_id order by user_id) into pair
    from public.conversation_members where conversation_id=p_conversation;
  if cardinality(pair) is distinct from 2 or not (u=any(pair))
    or not exists(select 1 from public.friendships f where f.status='accepted' and
        ((f.user_a=pair[1] and f.user_b=pair[2]) or (f.user_b=pair[1] and f.user_a=pair[2])))
    or (select count(*) from public.account_age_confirmations a
        where a.user_id=any(pair) and a.is_adult) <> 2
    or exists(select 1 from public.account_controls c
              where c.user_id=any(pair) and c.status <> 'active') then
    raise exception 'Chat unavailable' using errcode = '42501';
  end if;

  select jsonb_agg(to_jsonb(x) order by x.created_at,x.id) into snapshot from (
    select d.id,d.sender_id,d.created_at,d.edited_at,left(btrim(d.body),400) as excerpt
      from public.direct_messages d
      where d.conversation_id=p_conversation and d.sender_id=any(pair)
        and d.deleted_at is null and d.message_type='text' and length(btrim(d.body))>0
      order by d.created_at desc,d.id desc limit 12
  ) x;
  if snapshot is null then raise exception 'No text to share'; end if;
  fingerprint_now := encode(sha256(convert_to(jsonb_build_array('gemini-v2',p_conversation,pair,snapshot)::text,'UTF8')),'hex');
  if p_action<>'preview' and p_fingerprint is distinct from fingerprint_now then
    raise exception 'Preview changed' using errcode = '42501';
  end if;
  if p_action='approve' then
    insert into private.assist_permissions(conversation_id,member_id,fingerprint,expires_at)
      values(p_conversation,u,fingerprint_now,now()+interval '10 minutes')
      on conflict (conversation_id,member_id) do update
        set fingerprint=excluded.fingerprint,expires_at=excluded.expires_at;
  end if;
  select min(expires_at) filter(where member_id=u),
    case when count(*)=2 then min(expires_at) end into mine_until,both_until
    from private.assist_permissions where conversation_id=p_conversation
      and member_id=any(pair) and fingerprint=fingerprint_now and expires_at>clock_timestamp();
  if p_action='use' and both_until is null then
    raise exception 'Permission required' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'quotaReserved',p_action='use',
    'approved',mine_until is not null,'ready',both_until is not null,
    'expiresAt',coalesce(both_until,mine_until),'fingerprint',fingerprint_now,
    'lines',(select jsonb_agg(jsonb_build_object(
      'speaker',case when (x->>'sender_id')::uuid=u then 'me' else 'them' end,
      'text',x->>'excerpt') order by pos)
      from jsonb_array_elements(snapshot) with ordinality as a(x,pos)));
end $$;
revoke all on function private.assist_chat(uuid,text,text) from public, anon, authenticated;
grant execute on function private.assist_chat(uuid,text,text) to authenticated;
create function public.assist_chat(p_conversation uuid,p_action text,p_fingerprint text default null)
returns jsonb language sql security invoker set search_path='' as $$
  select private.assist_chat(p_conversation,p_action,p_fingerprint);
$$;
revoke all on function public.assist_chat(uuid,text,text) from public, anon, authenticated;
grant execute on function public.assist_chat(uuid,text,text) to authenticated;
commit;
