@echo off
title Punjabi Family Salon — Queue Management System
cd /d "%~dp0"

echo ========================================================
echo   PUNJABI FAMILY SALON — WALK-IN QUEUE SYSTEM
echo   Frisco, Texas
echo ========================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  if exist "C:\Users\Owner\.gemini\antigravity\bin\node.exe" (
    set PATH=C:\Users\Owner\.gemini\antigravity\bin;%PATH%
  ) else (
    echo [ERROR] Node.js was not detected!
    echo Please download and install Node.js from https://nodejs.org
    echo Once installed, double-click this file again.
    echo.
    pause
    exit /b 1
  )
)

echo 1. Opening Salon Portal in your default browser...
start "" "http://localhost:3000"

echo 2. Starting Punjabi Family Salon local server on port 3000...
echo    (Keep this window open or minimized while using the system)
echo.
node server.js
pause
