#!/usr/bin/env bash
# JobZone scraper loop launcher — built 2026-12-18.
# - flock ensures exactly ONE loop instance ever (no more double-loops)
# - auto-restarts agent.py if it crashes (60s backoff)
# - started by cron @reboot after machine reboots
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
LOCK="$DIR/loop.lock"
LOG="$DIR/loop.log"
exec 9>"$LOCK"
if ! flock -n 9; then
  echo "$(date -Is) another loop holds the lock — exiting" >> "$LOG"
  exit 0
fi
echo "$(date -Is) loop starting (lock acquired)" >> "$LOG"
while true; do
  python3 "$DIR/agent.py" --loop 6 >> "$LOG" 2>&1
  code=$?
  echo "$(date -Is) loop exited code $code — restarting in 60s" >> "$LOG"
  sleep 60
done
