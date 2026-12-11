begin;
-- Add the sign-out/count notice while retaining acceptance compatibility for older apps.
create or replace function public.accept_launch_policies(p_version text,p_adult boolean,p_accepted boolean)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();
begin
 if p_version is null or p_version not in ('2026-09-15.2','2026-10-09.1','2026-10-09.2')
  or p_adult is distinct from true or p_accepted is distinct from true then
  raise exception 'Accept the current terms and confirm adult eligibility';end if;
 insert into public.policy_acceptances(user_id,policy_version,adult_declared)
 values(u,p_version,true) on conflict do nothing;
end;$$;
update public.legal_documents d set content=jsonb_set(d.content::jsonb,'{sections}',
 (select jsonb_agg(case when item->>0='Technical information and permissions'
  and position('Confirmed sign-out times and counts' in item->>1)=0 then
  jsonb_build_array(item->>0,item->>1||' Confirmed sign-out times and counts of recorded sign-ins and sign-outs within the last 30 days are also available in this view. Counts describe recorded events, not lifetime totals or whether someone is currently online.')
  else item end order by position)
 from jsonb_array_elements(d.content::jsonb->'sections') with ordinality as sections(item,position)))::text,
 version='2026-10-09.2',effective_at=now()
where d.document_type='privacy' and d.active and jsonb_typeof(d.content::jsonb->'sections')='array';
commit;
