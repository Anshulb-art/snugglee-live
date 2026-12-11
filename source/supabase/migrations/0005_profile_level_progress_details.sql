drop view if exists public.profile_levels;
create view public.profile_levels
with (security_invoker = true)
as
select
  lp.user_id,
  lp.user_points,
  public.level_for_points('user'::public.level_track, lp.user_points) as user_level,
  coalesce((select lt.required_points from public.level_thresholds lt where lt.track='user' and lt.level=least(public.level_for_points('user'::public.level_track, lp.user_points)+1,100)), lp.user_points) as user_next_points,
  lp.host_points,
  public.level_for_points('host'::public.level_track, lp.host_points) as host_level,
  coalesce((select lt.required_points from public.level_thresholds lt where lt.track='host' and lt.level=least(public.level_for_points('host'::public.level_track, lp.host_points)+1,100)), lp.host_points) as host_next_points,
  lp.gifter_points,
  public.level_for_points('gifter'::public.level_track, lp.gifter_points) as gifter_level,
  coalesce((select lt.required_points from public.level_thresholds lt where lt.track='gifter' and lt.level=least(public.level_for_points('gifter'::public.level_track, lp.gifter_points)+1,100)), lp.gifter_points) as gifter_next_points
from public.level_progress lp;
grant select on public.profile_levels to authenticated;
