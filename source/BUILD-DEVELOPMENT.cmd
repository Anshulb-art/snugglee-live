@echo off
setlocal
cd /d "%~dp0"
set "EAS_NO_VCS=1"
set "EAS_PROJECT_ROOT=%CD%"
echo Developer client only. This build needs Metro to run the project.
echo For an app that opens on its own, use BUILD-ANDROID.cmd instead.
if not exist package.json goto failed
call npm ci
if errorlevel 1 goto failed
call npx --yes eas-cli@24.4.0 whoami
if errorlevel 1 (
  call npx --yes eas-cli@24.4.0 login
  if errorlevel 1 goto failed
)
call npx --yes eas-cli@24.4.0 build --platform android --profile development
if errorlevel 1 goto failed
echo Install the completed APK, start START-SNUGGLEE.cmd, then scan its current QR code.
pause
exit /b 0
:failed
echo Development build did not complete. Copy the exact error for help.
pause
exit /b 1
