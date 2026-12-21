@echo off
title Punjabi Family Salon — 1-Click Client Setup
cd /d "%~dp0"

echo ========================================================
echo   PUNJABI FAMILY SALON — CLIENT LAPTOP SETUP WIZARD
echo   Frisco, Texas
echo ========================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [!] Node.js is not installed yet.
  echo Opening the official Node.js download page...
  start "" "https://nodejs.org/en/download"
  echo.
  echo Please run the downloaded Node.js installer, complete the setup,
  echo and then run this SETUP file once more.
  echo.
  pause
  exit /b 1
)

echo [1/3] Node.js is detected!
node -v

echo.
echo [2/3] Installing application dependencies...
call npm install

echo.
echo [3/3] Creating Desktop Shortcut for Salon Staff...
powershell -Command "$s=(New-Object -COM WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Punjabi Family Salon.lnk');$s.TargetPath='%~dp0START-SALON.bat';$s.WorkingDirectory='%~dp0';$s.Description='Punjabi Family Salon Queue System';$s.Save()"

echo.
echo ========================================================
echo   SETUP COMPLETE!
echo   A shortcut "Punjabi Family Salon" is now on your Desktop.
echo   You can double-click it anytime to start the salon!
echo ========================================================
echo.
pause
