@echo off
cd /d "%~dp0"
node tool\release-check.cjs
if errorlevel 1 goto failed
call flutter analyze
if errorlevel 1 goto failed
call flutter test
if errorlevel 1 goto failed
call flutter build appbundle --release --obfuscate --split-debug-info=private-symbols --dart-define-from-file=config/public.json
if errorlevel 1 goto failed
echo Built app bundle. Keep private-symbols for crash diagnosis; never distribute it to users.
pause
exit /b 0
:failed
echo Release not completed. Read MIGRATION.md and the error above.
pause
exit /b 1
