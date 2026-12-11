@echo off
cd /d "%~dp0"
if not exist config\public.json (
 echo Create config\public.json from config\public.example.json. Use publishable settings only.
 pause
 exit /b 1
)
call flutter run --dart-define-from-file=config/public.json
pause
