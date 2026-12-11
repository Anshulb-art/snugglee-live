@echo off
setlocal
cd /d "%~dp0"
echo Snugglee 3.8.15 - Google Play release bundle
echo Preserve the existing Expo project and Android signing key.
echo Requires production EAS public variables: SUPABASE URL, publishable key, AGORA APP ID.
echo This creates a signed AAB; it does not submit or publish to Google Play.
set EAS_NO_VCS=1
set EAS_PROJECT_ROOT=%CD%
call npm ci
if errorlevel 1 goto failed
call npm run typecheck
if errorlevel 1 goto failed
call npx eas-cli@24.4.0 whoami
if errorlevel 1 goto login
goto build
:login
call npx eas-cli@24.4.0 login
if errorlevel 1 goto failed
:build
call npx eas-cli@24.4.0 build --platform android --profile production --wait
if errorlevel 1 goto failed
echo Download the .aab from the completed Expo build page.
echo Upload to Play Console internal testing first. Read docs/PLAY-LAUNCH-3.8.15.md.
pause
exit /b 0
:failed
echo Build did not finish. Read the error above before retrying.
pause
exit /b 1
