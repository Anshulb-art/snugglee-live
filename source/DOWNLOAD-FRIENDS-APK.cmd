@echo off
cd /d "%~dp0"
call node scripts\download-friends-apk.cjs friends-build.json
pause
