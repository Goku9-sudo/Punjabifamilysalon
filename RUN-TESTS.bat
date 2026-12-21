@echo off
title Punjabi Family Salon — Verification Test Runner
cd /d "%~dp0"
set PATH=C:\Users\Owner\.gemini\antigravity\bin;%PATH%
node test/run-all-tests.js
pause
