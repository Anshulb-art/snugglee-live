@echo off
setlocal
cd /d "%~dp0"
set "EAS_NO_VCS=1"
set "EAS_PROJECT_ROOT=%CD%"
if not exist package.json (
  echo Missing package.json. Extract the complete ZIP into a new folder.
  pause
  exit /b 1
)
call node scripts\print-build-summary.cjs
if errorlevel 1 goto failed
echo This standalone phone APK supports 32-bit and 64-bit ARM Android phones.
echo This submits a build to your existing Expo account. Install its APK when finished.
echo If you already have an Expo project, retain its project ID and signing key.
call npm ci
if errorlevel 1 goto failed
call npx --yes eas-cli@24.4.0 whoami
if errorlevel 1 (
  call npx --yes eas-cli@24.4.0 login
  if errorlevel 1 goto failed
)
call npx --yes eas-cli@24.4.0 build --platform android --profile friends --wait --non-interactive --json > friends-build.json
if errorlevel 1 goto failed
call node scripts\download-friends-apk.cjs friends-build.json
if errorlevel 1 goto downloadfailed
echo Install the APK in the FRIENDS-APK folder, then tap Snugglee on your phone.
echo Do not start Metro or scan a development QR code for this standalone build.
pause
exit /b 0
:failed
echo Build did not complete. Read READ-ME-FIRST.md and copy the exact error for help.
echo If EAS printed a projectId instruction, use the exact ID in EXPO_PUBLIC_EAS_PROJECT_ID.
pause
exit /b 1

:downloadfailed
echo Build completed, but APK download or validation failed.
echo Keep friends-build.json. Run DOWNLOAD-FRIENDS-APK.cmd to retry without another build.
pause
exit /b 1
