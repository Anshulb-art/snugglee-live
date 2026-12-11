@echo off
echo Snugglee 3.8.4 - developer server only
echo This is only for a client built with BUILD-DEVELOPMENT.cmd.
echo The standalone app from BUILD-ANDROID.cmd opens without this server.
echo Read FIX-EXPOCRYPTO.md and READ-ME-FIRST.md for instructions.
cd /d "%~dp0"
if not exist package.json (
  echo Missing package.json. Extract the complete ZIP into a new folder.
  pause
  exit /b 1
)
call npm ci
if errorlevel 1 (
  echo Installation failed. Copy the error above for troubleshooting.
  pause
  exit /b 1
)
call npx expo start --dev-client --lan --port 8090 -c
pause
