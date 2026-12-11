@echo off
setlocal
cd /d "%~dp0"
echo Snugglee 3.9.0 - expand the game engine to 24 games
echo Install the base OPEN-GAMING-UPDATE.cmd SQL first if the game engine is not installed.
echo This command only copies SQL and opens your editor. It does NOT execute the upgrade.
echo The copied migration enables Coins and Crystals entry at the configured prices.
echo Fresh defaults: 10 Coins or 1 Crystal per player. Read START-GAMING-3.9.0.md.
if not exist supabase\migrations\20260918170527_expanded_game_catalog.sql goto failed
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; Get-Content -LiteralPath 'supabase\migrations\20260918170527_expanded_game_catalog.sql' -Raw | Set-Clipboard"
if errorlevel 1 goto failed
start "" "https://supabase.com/dashboard/project/fzpokiuqrnqqlrgryfat/sql/new"
echo Paste into a NEW query, review, and run ONCE. Wait for success.
echo Then run UPDATE-GAMING-SERVER.cmd and BUILD-FRIENDS-APK.cmd.
pause
exit /b 0
:failed
echo Could not copy SQL. Open the migration manually. No server changes were made by this command.
pause
exit /b 1
