-- Age confirmation. Step 2 of 2: apply ONLY after the app version with the age screen is
-- live for everyone. Older app versions cannot finish profile setup once this is applied.
create or replace function public.require_age_before_onboarding() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.onboarding_completed and not old.onboarding_completed and not new.age_confirmed
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Confirm your age before completing your profile';
  end if;
  return new;
end $$;
drop trigger if exists require_age_before_onboarding on public.profiles;
create trigger require_age_before_onboarding before update of onboarding_completed on public.profiles
  for each row execute function public.require_age_before_onboarding();
