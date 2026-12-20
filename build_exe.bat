@echo off
setlocal
pushd "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build_exe.ps1"
set "BUILD_EXIT=%ERRORLEVEL%"
popd
echo.
if not "%BUILD_EXIT%"=="0" echo Build failed. See the message and build-logs above.
if /I not "%~1"=="--no-pause" pause
exit /b %BUILD_EXIT%
