-- Premium profile media storage for Snugglee.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars','avatars',true,5242880,array['image/jpeg','image/png','image/webp']),
  ('covers','covers',true,8388608,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Users can manage only files inside their own top-level folder.
drop policy if exists "avatar owner insert" on storage.objects;
create policy "avatar owner insert" on storage.objects for insert to authenticated
with check (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "avatar owner update" on storage.objects;
create policy "avatar owner update" on storage.objects for update to authenticated
using (bucket_id='avatars' and owner_id=(select auth.uid())::text)
with check (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "avatar owner delete" on storage.objects;
create policy "avatar owner delete" on storage.objects for delete to authenticated
using (bucket_id='avatars' and owner_id=(select auth.uid())::text);

drop policy if exists "cover owner insert" on storage.objects;
create policy "cover owner insert" on storage.objects for insert to authenticated
with check (bucket_id='covers' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "cover owner update" on storage.objects;
create policy "cover owner update" on storage.objects for update to authenticated
using (bucket_id='covers' and owner_id=(select auth.uid())::text)
with check (bucket_id='covers' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "cover owner delete" on storage.objects;
create policy "cover owner delete" on storage.objects for delete to authenticated
using (bucket_id='covers' and owner_id=(select auth.uid())::text);

-- Theme and identity preferences used by the premium profile UI.
alter table public.user_preferences add column if not exists profile_accent text not null default 'violet';
alter table public.user_preferences add column if not exists reduce_motion boolean not null default false;
