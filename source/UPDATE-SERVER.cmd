@echo off
setlocal
cd /d "%~dp0"
echo Snugglee 3.9.2 - update the existing Snugglee server functions
echo Read START-LIVE-ROOM-3.9.2.md and apply all missing migrations first.
echo Configure Agora customer credentials, co-host authentication and ROOM_AUDIO_WORKER_SECRET.
echo Project: fzpokiuqrnqqlrgryfat
set "SNUGGLEE_CLI_DIR=%TEMP%\snugglee-supabase-cli-2.117.0"
set "SNUGGLEE_NPM_CACHE=%TEMP%\snugglee-npm-cache"
set "npm_config_cache=%SNUGGLEE_NPM_CACHE%"
if not exist "%SNUGGLEE_CLI_DIR%" mkdir "%SNUGGLEE_CLI_DIR%"
if not exist "%SNUGGLEE_CLI_DIR%\package.json" (
  >"%SNUGGLEE_CLI_DIR%\package.json" echo {"private":true}
)
if not exist "%SNUGGLEE_CLI_DIR%\node_modules\.bin\supabase.cmd" (
  echo Installing the Supabase CLI once in a stable tools folder...
  call npm install --prefix "%SNUGGLEE_CLI_DIR%" --no-audit --no-fund supabase@2.117.0
  if errorlevel 1 goto failed
)
set "SNUGGLEE_SUPABASE=%SNUGGLEE_CLI_DIR%\node_modules\.bin\supabase.cmd"
call "%SNUGGLEE_SUPABASE%" projects list >nul 2>&1
if errorlevel 1 (
  call "%SNUGGLEE_SUPABASE%" login
  if errorlevel 1 goto failed
)
call npm ci --prefix supabase/functions --ignore-scripts
if errorlevel 1 goto failed
for %%F in (apply-room-moderation agora-token room-mic-control equip-style send-room-gift redeem-crystal-item billing-status billing-webhook push-worker moderation-worker translate-message assist-message delete-account presence-worker event-reminders game-hub) do (
  echo Deploying %%F...
  call "%SNUGGLEE_SUPABASE%" functions deploy %%F --project-ref fzpokiuqrnqqlrgryfat
  if errorlevel 1 goto failed
)
echo Server functions updated. Keep existing secrets. Tagalog needs TRANSLATION_API_URL and optionally TRANSLATION_API_KEY.
pause
exit /b 0
:failed
echo Server update stopped. Copy the exact error above. No APK is built by this command.
pause
exit /b 1
