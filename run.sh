#!/usr/bin/env bash
# PhishGuard launcher for Mac/Linux:  bash run.sh
cd "$(dirname "$0")"
PY=$(command -v python3.12 || command -v python3.11 || command -v python3)
if [ ! -d .venv ]; then
  "$PY" -m venv .venv && ./.venv/bin/python -m pip install -r requirements.txt || exit 1
fi
[ -f .env ] || cp .env.example .env
echo "Open http://localhost:8000"
./.venv/bin/python server.py
