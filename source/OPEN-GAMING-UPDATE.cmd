@echo off
setlocal
cd /d "%~dp0"
echo Snugglee - install the base multiplayer game engine
echo Back up the database first. This is an incremental upgrade, not a fresh database installer.
echo This command only copies SQL and opens your SQL editor. It does NOT execute the upgrade.
if not exist supabase\migrations\20260918161603_multiplayer_game_hub.sql goto failed
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; Get-Content -LiteralPath 'supabase\migrations\20260918161603_multiplayer_game_hub.sql' -Raw | Set-Clipboard"
if errorlevel 1 goto failed
start "" "https://supabase.com/dashboard/project/fzpokiuqrnqqlrgryfat/sql/new"
echo Paste into a NEW query, review, and run ONCE. Wait for success.
echo For version 3.9.0, next run OPEN-GAMING-CATALOG-UPDATE.cmd and apply that SQL.
echo Then run UPDATE-GAMING-SERVER.cmd and BUILD-FRIENDS-APK.cmd.
echo This base migration leaves paid entry disabled. The catalogue migration enables it.
pause
exit /b 0
:failed
echo Could not copy SQL. Open the migration manually. No server changes were made by this command.
pause
exit /b 1
