@echo off
REM fix-windows-build.bat
REM Elevate, enable Developer Mode, clear electron-builder cache, install deps, and run Windows build

:: Check for admin privileges; relaunch elevated if not
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Requesting administrative privileges...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)

echo Running with administrative privileges.

:: Enable Developer Mode (allows creating symlinks without elevation on newer Windows)
echo Enabling Developer Mode (may require reboot to fully apply)...
reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock" /t REG_DWORD /f /v AllowDevelopmentWithoutDevLicense /d 1 >nul 2>&1
if %errorlevel% equ 0 (echo Developer Mode enabled.) else (echo Failed to set Developer Mode registry key.)

:: Remove electron-builder winCodeSign cache to force fresh extraction
set "CACHE=%LOCALAPPDATA%\electron-builder\Cache\winCodeSign"
if exist "%CACHE%" (
  echo Removing electron-builder cache: "%CACHE%"
  rd /s /q "%CACHE%"
) else (
  echo No electron-builder winCodeSign cache at "%CACHE%"
)

:: Move to repository root (script location)
cd /d "%~dp0"

echo Installing root dependencies (this may take a while)...
npm install

echo Installing server and client dependencies...
npm install --prefix server
npm install --prefix client

echo Building client and packaging app...
npm run build-client

:: Ensure 7za (7zip) is available (used by electron-builder). Try project-local path first.
set "LOCAL_7ZA=%~dp0node_modules\7zip-bin\win\x64\7za.exe"
if exist "%LOCAL_7ZA%" (
  echo Found local 7za: "%LOCAL_7ZA%"
  set "PATH=%~dp0node_modules\7zip-bin\win\x64;%PATH%"
) else (
  echo Local 7za not found. Attempting to install 7zip-bin locally...
  npm install 7zip-bin --prefix "%~dp0" || (
    echo Failed to install 7zip-bin. Please install 7-Zip (add to PATH) and re-run this script.
    pause
    exit /b 1
  )
)

:: Check for makensis (required for NSIS target)
where makensis >nul 2>&1
if %errorlevel% neq 0 (
  echo makensis (NSIS) not found in PATH.
  echo Please install NSIS (https://nsis.sourceforge.io/Download) or add makensis.exe to PATH.
  echo electron-builder can also auto-download NSIS, but manual install avoids spawn issues.
  pause
  echo Attempting to install NSIS via Chocolatey if available...
  where choco >nul 2>&1
  if %errorlevel% equ 0 (
    echo Chocolatey detected, installing NSIS...
    choco install nsis -y || echo Chocolatey install failed. Please install NSIS manually.
  ) else (
    echo Chocolatey not found. Please install NSIS (https://nsis.sourceforge.io/Download) or add makensis.exe to PATH.
  )

  echo Checking and unblocking local 7za if needed...
  powershell -NoProfile -Command "if (Test-Path -Path \"%LOCAL_7ZA%\") { Unblock-File -Path \"%LOCAL_7ZA%\"; Write-Output 'Unblocked 7za'; } else { Write-Output 'Local 7za not present to unblock'; }"
  echo Press any key to continue...
  pause
)

REM Use the project's dist script which runs electron-builder --win
echo Running electron build and saving logs to build-log.txt ...
npm run dist > "%~dp0build-log.txt" 2>&1
echo Build finished. Log saved to "%~dp0build-log.txt"
notepad "%~dp0build-log.txt"

echo Build script finished.
pause
