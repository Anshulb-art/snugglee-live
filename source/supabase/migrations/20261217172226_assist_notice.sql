begin;
-- Older app builds still save their own version. No existing row is
-- promoted to acceptance of the new notice or to permission for Assist.
create or replace function public.accept_launch_policies(p_version text,p_adult boolean,p_accepted boolean)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=private.assert_active();
begin
 if p_version is null or p_version not in ('2026-09-15.2','2026-10-09.1','2026-10-09.2','2026-12-17.1')
  or p_adult is distinct from true or p_accepted is distinct from true then
  raise exception 'Accept the current terms and confirm adult eligibility';end if;
 insert into public.policy_acceptances(user_id,policy_version,adult_declared)
 values(u,p_version,true) on conflict do nothing;
end;$$;

-- Only amend the two recognized sections in a known active privacy
-- notice. Leave custom wording, inactive records and other documents alone.
do $notice$
declare
  doc record;
  content_json jsonb;
  sections jsonb;
  old_safety constant jsonb := jsonb_build_array('Safety and optional automated features',
    'Reports, reported content, blocks, moderation actions and account restrictions are processed to investigate abuse and protect people. Authorized reviewers may examine information relevant to a report. Where the automated moderation service is enabled, queued text content is sent to OpenAI to help flag potentially unsafe content for review. Where message assistance is enabled and you request it, up to eight recent text messages in the selected conversation and your draft are sent to OpenAI to generate a reply, rewrite or summary; the generated text is not sent to another user automatically. Where translation is enabled and you request it, the selected message is sent to DeepL. These features may be unavailable in a release until their providers are configured. The request is made to the relevant provider only when the feature is active. We do not send live room audio to these text assistance or translation features. You may contact support to contest a restriction or request human review.');
  old_recipients constant jsonb := jsonb_build_array('Who receives information',
    'Information is shared with the users and room participants you choose to interact with and with providers needed for the functions described above: Google for sign-in; Supabase for authentication, database and file storage; Agora for live voice; Expo and the device notification services for enabled push notifications; and, when active, RevenueCat and app stores for purchases, OpenAI for moderation or requested text assistance, and DeepL for requested translation. The website is hosted through OpenAI Sites and Cloudflare, which process web requests and infrastructure logs. Support email is handled through Google Workspace. We may disclose relevant information where required by law, to respond to a valid legal request, or to protect users and investigate serious abuse. We limit such disclosures to what is necessary. We do not sell personal data or provide Google account data to advertising networks.');
begin
  for doc in select id, title, content from public.legal_documents
    where active and document_type='privacy'
      and version in ('2026-09-15.1','2026-09-15.2','2026-10-09.1','2026-10-09.2')
    order by effective_at desc, version desc limit 1 for update
  loop
    begin
      content_json := doc.content::jsonb;
    exception when invalid_text_representation then
      continue;
    end;
    if jsonb_typeof(content_json->'sections') is distinct from 'array' then continue; end if;
    select jsonb_agg(case
      when item = old_safety then jsonb_build_array(item->>0,
        'Reports, reported content, blocks, moderation actions and account restrictions are processed to investigate abuse and protect people. Authorized reviewers may examine information relevant to a report. Where the automated moderation service is enabled, queued text content is sent to OpenAI to help flag potentially unsafe content for review. Assist has optional online features. Its on-device tools do not send your text to an AI provider. For an online reply or rewrite, Snugglee sends Google your chosen tone and any notes or draft you provide, up to 1,500 characters. To include chat excerpts in a reply or get an online summary, both adults in the direct chat must first review and approve the same selection of up to 12 recent text messages, with up to 400 characters from each. Previewing or approving the selection does not send it to Google. Each approval lasts up to 10 minutes. While both approvals are valid, either person can request that Assist send those excerpts to Google for that reply or summary. Changes to the selection require fresh approvals. You can withdraw permission to prevent future requests. Withdrawal cannot recall text already shared. Snugglee records the account and conversation identifiers, a digital fingerprint of the selection and the permission expiry to check approvals. Assist excludes photos, videos and voice notes from these requests. Text you share may contain personal details. Generated suggestions are never sent to the other person automatically. Where translation is enabled and you request it, the selected message is sent to DeepL. These features may be unavailable in a release until their providers are configured. The request is made to the relevant provider only when the feature is active. We do not send live room audio to these text assistance or translation features. You may contact support to contest a restriction or request human review.')
      when item = old_recipients then jsonb_build_array(item->>0,
        'We share information with the users and room participants you choose to interact with. Google provides sign-in, Supabase provides authentication, database and file storage, and Agora provides live voice. Expo and device notification services handle enabled push notifications. When these features are active, RevenueCat and the app stores handle purchases, OpenAI helps with moderation, Google processes the text you choose to share with online Assist, and DeepL processes messages you select for translation. The website is hosted through OpenAI Sites and Cloudflare, which process web requests and infrastructure logs. Support email is handled through Google Workspace. We may disclose relevant information where required by law, to respond to a valid legal request, or to protect users and investigate serious abuse. We limit such disclosures to what is necessary. We do not sell personal data or provide Google account data to advertising networks.')
      else item end order by ord)
    into sections from jsonb_array_elements(content_json->'sections') with ordinality as entries(item,ord)
    having count(*) filter (where item = old_safety) = 1
       and count(*) filter (where item = old_recipients) = 1;
    if sections is not null then
      -- Prior legal_acceptances refer to document IDs. Preserve their exact
      -- historical wording and issue a new ID without copying any approvals.
      insert into public.legal_documents(document_type,version,title,content,effective_at,active)
      values('privacy','2026-12-17.1',doc.title,jsonb_set(content_json,'{sections}',sections)::text,now(),true)
      on conflict(document_type,version) do nothing;
      if found then
        update public.legal_documents set active=false where id=doc.id;
      end if;
    end if;
  end loop;
end
$notice$;
commit;
