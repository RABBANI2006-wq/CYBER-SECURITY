

@echo off
REM ===== PhishGuard one-time setup (Windows) =====
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org then run setup.bat again.
  pause & exit /b 1
)

echo.
echo === 1/3  Python AI service ===
cd ai-service
if not exist ".venv312\Scripts\python.exe" (
  py -3.12 -m venv .venv312 2>nul || py -3.13 -m venv .venv312 2>nul || py -3.11 -m venv .venv312 2>nul || python -m venv .venv312
  if errorlevel 1 ( echo Could not create the Python environment. Install Python 3.11 or 3.12. & pause & exit /b 1 )
)
".venv312\Scripts\python.exe" -m pip install --upgrade pip
".venv312\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 ( echo Python install failed. & pause & exit /b 1 )
if not exist ".env" copy ".env.example" ".env" >nul
cd ..

echo.
echo === 2/3  Express backend ===
cd backend
call npm install
if errorlevel 1 ( echo Backend npm install failed. & pause & exit /b 1 )
if not exist ".env" copy ".env.example" ".env" >nul
cd ..

echo.
echo === 3/3  React frontend ===
cd frontend
call npm install
if errorlevel 1 ( echo Frontend npm install failed. & pause & exit /b 1 )
cd ..

echo.
echo Setup finished. Now double-click start.bat
pause
