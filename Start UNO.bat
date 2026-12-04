@echo off
title UNO LAN server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Opening the download page...
  echo Install the LTS version, then double-click this file again.
  start https://nodejs.org/en/download
  pause
  exit /b 1
)
if not exist node_modules (
  echo First run: installing dependencies...
  call npm install --omit=dev
)
set UNO_OPEN=1
echo.
echo Keep this window open while playing. Close it to stop the game server.
node server.js
pause
