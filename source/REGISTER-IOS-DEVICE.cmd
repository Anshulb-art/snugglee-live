@echo off
setlocal
cd /d "%~dp0"
set "EAS_NO_VCS=1"
call npx --yes eas-cli@24.4.0 device:create
set "BUILD_RESULT=%ERRORLEVEL%"
echo After registration, run BUILD-IOS-FRIENDS.cmd and include this device in the signing profile.
pause
exit /b %BUILD_RESULT%
