@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto missing
node -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)"
if errorlevel 1 goto missing
if not exist "node_modules\vite\bin\vite.js" (
  echo Installing project dependencies. Internet access is required on first launch.
  call npm ci
  if errorlevel 1 goto failed
)
echo Opening JobPilot at http://127.0.0.1:5173
echo Keep this window open. Press Ctrl+C to stop.
call npm start -- --open
if errorlevel 1 goto failed
exit /b 0
:missing
echo Please install Node.js 24 or newer, then double-click start.cmd again.
pause
exit /b 1
:failed
echo Startup failed. Check the message above. Another JobPilot window may already be running.
pause
exit /b 1
