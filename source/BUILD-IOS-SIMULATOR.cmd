@echo off
setlocal
cd /d "%~dp0"
call node scripts\build-ios.cjs simulator
set "BUILD_RESULT=%ERRORLEVEL%"
pause
exit /b %BUILD_RESULT%
