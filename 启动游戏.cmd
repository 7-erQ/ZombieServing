@echo off
setlocal
cd /d "%~dp0" || exit /b 1

set "HOST=127.0.0.1"
set "PORT=5173"
set "URL=http://%HOST%:%PORT%/"
curl.exe -q -fs --noproxy "*" --max-time 1 "%URL%package.json" | findstr.exe /l /c:"ashen-road" >nul
if not errorlevel 1 (
    start "" "%URL%"
    exit /b 0
)

call npm.cmd run dev -- --host %HOST% --port %PORT% --open
if errorlevel 1 pause
