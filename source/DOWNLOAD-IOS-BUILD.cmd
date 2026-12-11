@echo off
setlocal
cd /d "%~dp0"
if "%~1"=="" (
  echo Usage: DOWNLOAD-IOS-BUILD.cmd ios-friends-build.json
  echo Or pass ios-simulator-build.json or ios-testflight-build.json.
  pause
  exit /b 1
)
call node scripts\download-ios-build.cjs "%~1"
set "BUILD_RESULT=%ERRORLEVEL%"
pause
exit /b %BUILD_RESULT%
