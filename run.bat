@echo off
REM PhishGuard one-click launcher for Windows. Double-click this file.
cd /d "%~dp0"

if not exist ".venv312\Scripts\python.exe" (
  echo Creating virtual environment...
  py -3.12 -m venv .venv312 2>nul || py -3.13 -m venv .venv312 2>nul || py -3.11 -m venv .venv312 2>nul || python -m venv .venv312
  if errorlevel 1 (
    echo Could not create a virtual environment. Install Python 3.11 or 3.12 from python.org and try again.
    pause & exit /b 1
  )
  echo Installing requirements - this takes a few minutes the first time...
  ".venv312\Scripts\python.exe" -m pip install --upgrade pip
  ".venv312\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 ( echo Install failed. & pause & exit /b 1 )
)
if not exist ".env" copy ".env.example" ".env" >nul

start "" http://localhost:8000
".venv312\Scripts\python.exe" server.py
pause
