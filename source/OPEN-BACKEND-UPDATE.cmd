@echo off
setlocal
cd /d "%~dp0"
echo Snugglee 3.8.20 - prepare the social, profile and analytics server update
echo This copies the upgrade SQL and opens YOUR existing project's SQL editor.
echo It does not run SQL automatically. Keep a database backup first.
if not exist supabase\migrations\20260918120000_social_presence_profile_and_analytics.sql goto failed
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; Get-Content -LiteralPath 'supabase\migrations\20260918120000_social_presence_profile_and_analytics.sql' -Raw | Set-Clipboard"
if errorlevel 1 goto failed
start "" "https://supabase.com/dashboard/project/fzpokiuqrnqqlrgryfat/sql/new"
echo Sign in if required, paste the copied SQL into New query, review it and click Run.
echo Wait for the query to finish successfully.
echo Then run UPDATE-SERVER.cmd, followed by BUILD-FRIENDS-APK.cmd.
pause
exit /b 0
:failed
echo Unable to copy the SQL. Open supabase\migrations\20260918120000_social_presence_profile_and_analytics.sql manually.
pause
exit /b 1
