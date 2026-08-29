@echo off
REM ============================================================
REM  The Pink Loom - Build Windows Desktop App (.exe installer)
REM  Run this on a Windows PC with Node.js 22.5+ installed.
REM  Just double-click this file, or run:  build-windows.bat
REM ============================================================

echo.
echo ==== The Pink Loom - Desktop App Builder ====
echo.

echo [1/4] Installing root (Electron) dependencies...
call npm install || goto :error

echo.
echo [2/4] Installing server dependencies...
call npm install --prefix server || goto :error

echo.
echo [3/4] Installing client dependencies and building the UI...
call npm install --prefix client || goto :error
call npm run build-client || goto :error

echo.
echo [4/4] Packaging the Windows installer...
call npx electron-builder --win || goto :error

echo.
echo ============================================================
echo  DONE!  Your installer is in the  dist-app  folder:
echo     dist-app\The Pink Loom Setup 1.0.0.exe
echo  Double-click it to install the app.
echo ============================================================
echo.
pause
exit /b 0

:error
echo.
echo *** Build failed. Make sure Node.js 22.5 or newer is installed.
echo *** Check the messages above for details.
echo.
pause
exit /b 1
