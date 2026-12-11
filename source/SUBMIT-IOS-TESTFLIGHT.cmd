@echo off
setlocal
cd /d "%~dp0"
call node scripts\submit-ios-testflight.cjs
set "BUILD_RESULT=%ERRORLEVEL%"
pause
exit /b %BUILD_RESULT%
