@echo off
cd /d "%~dp0"
set "EAS_NO_VCS=1"
set "SNUGGLEE_ANDROID_ARCHITECTURES=armeabi-v7a,arm64-v8a"
echo Publish a compatible Snugglee update to installed friends builds.
echo Native configuration changes require a new APK first.
call npm run typecheck
if errorlevel 1 goto failed
call node --test tests/startup-release.test.cjs
if errorlevel 1 goto failed
call npx eas-cli@24.7.0 update --channel friends --environment development --platform android --message "Snugglee tested app update"
if errorlevel 1 goto failed
echo Published. Compatible devices download automatically and apply on next launch.
pause
exit /b 0
:failed
echo Update was not confirmed. Keep the exact error for support.
pause
exit /b 1
