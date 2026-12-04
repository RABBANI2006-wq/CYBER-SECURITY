#!/usr/bin/env bash
# One-time setup (Mac/Linux):  bash setup.sh
set -e
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Install Node.js LTS from https://nodejs.org first"; exit 1; }
PY=$(command -v python3.12 || command -v python3.11 || command -v python3)
( cd ai-service && "$PY" -m venv .venv && ./.venv/bin/python -m pip install -r requirements.txt && { [ -f .env ] || cp .env.example .env; } )
( cd backend && npm install && { [ -f .env ] || cp .env.example .env; } )
( cd frontend && npm install )
echo "Setup finished. Run: bash start.sh"
