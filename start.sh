#!/usr/bin/env bash
# Start everything (Mac/Linux):  bash start.sh      (Ctrl+C stops all three)
cd "$(dirname "$0")"
trap 'kill 0' EXIT
( cd ai-service && ./.venv/bin/python server.py ) &
sleep 3
( cd backend && npm start ) &
sleep 3
( cd frontend && npm run dev ) &
echo "Open http://localhost:5173"
wait
