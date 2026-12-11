-- READ ONLY: paste this into Supabase SQL Editor. No JavaScript belongs here.
-- Recorded events during the last 30 days; these are not lifetime totals.

-- Per-account counts and latest timestamps.
SELECT *
FROM private.user_login_activity_summary
ORDER BY last_sign_in_at DESC NULLS LAST;

-- Detailed retained sign-in records, with confirmed sign-out time when available.
-- A NULL signed_out_at means "not recorded", not "currently online".
SELECT
    p.public_id, p.display_name, u.email,
    l.logged_at AS signed_in_at, l.signed_out_at, l.sign_out_scope,
    l.ip_address, l.ip_source, l.platform, l.manufacturer, l.brand,
    l.model_name, l.model_id, l.os_name, l.os_version,
    l.app_version, l.app_build, l.device_type, l.user_agent
FROM public.user_logins AS l
JOIN auth.users AS u ON u.id = l.user_id
LEFT JOIN public.profiles AS p ON p.id = l.user_id
WHERE l.logged_at >= now() - interval '30 days'
ORDER BY l.logged_at DESC;

-- One global all-device sign-out is one action, even if it ends several sessions.
SELECT p.public_id, p.display_name, u.email, e.signed_out_at, e.scope, e.ended_sessions
FROM private.user_sign_out_events AS e
JOIN auth.users AS u ON u.id = e.user_id
LEFT JOIN public.profiles AS p ON p.id = e.user_id
WHERE e.signed_out_at >= now() - interval '30 days'
ORDER BY e.signed_out_at DESC;
