-- Milestone 2.5: configurable premium Home/Discover hero banners.
-- Uses the existing dynamic_banners model so campaigns can be changed server-side
-- without shipping a new mobile build.

insert into public.dynamic_banners
  (title, subtitle, image_url, action_type, action_value, priority, starts_at, ends_at, active)
select v.title, v.subtitle, null, 'screen', v.action_value, v.priority, now(), null, true
from (values
  ('7 days of welcome rewards', 'Log in daily to collect coins, crystals and premium cosmetics.', 'CrystalCenter', 600),
  ('Recharge & unlock premium perks', 'Top up coins and get ready for gifts, cosmetics and special events.', 'Wallet', 500),
  ('Stand out with Snugglee VIP', 'Exclusive identity effects, room perks and premium profile cosmetics.', 'VIP', 400),
  ('Enter the Aristocracy', 'Royal status, prestige effects and an identity people notice in every room.', 'Aristocracy', 300),
  ('Your room. Your community.', 'Create a room, choose your theme and start hosting in seconds.', 'CreateRoom', 200),
  ('Global party events', 'Join featured rooms, seasonal campaigns and community competitions.', 'Events', 100)
) as v(title, subtitle, action_value, priority)
where not exists (
  select 1 from public.dynamic_banners b where b.title = v.title
);
