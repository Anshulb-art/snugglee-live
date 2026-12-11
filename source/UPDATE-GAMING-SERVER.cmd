@echo off
setlocal
cd /d "%~dp0"
echo Snugglee 3.9.4 - update only the gaming server functions
echo Apply the existing backend updates, base gaming SQL and catalogue gaming SQL before this step.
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
for %%F in (game-hub game-voice-token presence-worker) do (
  echo Deploying %%F...
  call "%SNUGGLEE_SUPABASE%" functions deploy %%F --project-ref fzpokiuqrnqqlrgryfat
  if errorlevel 1 goto failed
)
echo Gaming functions updated. Existing secrets are reused. Build the updated APK next.
pause
exit /b 0
:failed
echo Server update stopped. Copy the exact error above. No APK is built by this command.
pause
exit /b 1
