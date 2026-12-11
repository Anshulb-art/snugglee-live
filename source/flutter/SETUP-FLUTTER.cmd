@echo off
cd /d "%~dp0"
where flutter >nul 2>nul
if errorlevel 1 (
 echo Install the current stable Flutter SDK and Android Studio first. See README.md.
 pause
 exit /b 1
)
if not exist android\app\build.gradle.kts (
 call flutter create --platforms=android --org=com.snugglee --project-name=snugglee_flutter --no-pub .
 if errorlevel 1 goto failed
)
node tool\configure-android.cjs
if errorlevel 1 goto failed
call flutter pub get
if errorlevel 1 goto failed
call flutter analyze
if errorlevel 1 goto failed
call flutter test
if errorlevel 1 goto failed
echo Flutter checks passed. This migration still requires the feature parity and phone checks in MIGRATION.md.
pause
exit /b 0
:failed
echo Setup or verification failed. Copy the full error. Do not replace the installed Snugglee app.
pause
exit /b 1
