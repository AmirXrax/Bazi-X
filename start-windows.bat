@echo off
cd /d "%~dp0"
echo Installing project dependencies...
npm install
if errorlevel 1 (
  echo Dependency installation failed.
  pause
  exit /b 1
)
echo Starting X GAME at http://localhost:3000
npm start
pause
