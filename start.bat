@echo off
REM ===== Start PhishGuard (opens 3 windows: AI service, API, React app) =====
cd /d "%~dp0"
start "PhishGuard - AI service (8000)" /D "%~dp0ai-service" cmd /k ".venv312\Scripts\python.exe server.py"
timeout /t 3 /nobreak >nul
start "PhishGuard - Express API (5000)" /D "%~dp0backend" cmd /k "npm start"
timeout /t 3 /nobreak >nul
start "PhishGuard - React app (5173)" /D "%~dp0frontend" cmd /k "npm run dev"
timeout /t 8 /nobreak >nul
start "" http://localhost:5173
echo.
echo PhishGuard is starting at http://localhost:5173
echo To stop it, close the three black windows.
