-- Add the cover field omitted from the bundled starter schema. Idempotent.
-- Existing profile RLS and column privileges are preserved.
alter table public.profiles add column if not exists cover_url text;
notify pgrst, 'reload schema';
