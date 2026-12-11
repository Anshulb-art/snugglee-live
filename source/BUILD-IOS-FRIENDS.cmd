@echo off
setlocal
cd /d "%~dp0"
call node scripts\build-ios.cjs friends
set "BUILD_RESULT=%ERRORLEVEL%"
pause
exit /b %BUILD_RESULT%
