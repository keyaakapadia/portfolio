#!/bin/bash
# Double-click this in Finder to open Preset.
# It starts Preset on this computer and opens it in your browser.
# Keep the Terminal window open while you use Preset; close it to stop Preset.

cd "$(dirname "$0")" || exit 1
PORT="${PORT:-5178}"
URL="http://localhost:$PORT"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

pause() { echo; read -r -p "Press Return to close this window." _; }

# already running (another window, or the Claude preview)? just open it
if curl -s -o /dev/null --max-time 2 "$URL/api/me"; then
  echo "Preset is already running."
  open "$URL"
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Preset needs Node.js, and it isn't installed."
  echo "Get it from https://nodejs.org (the LTS version), then double-click this again."
  pause; exit 1
fi

if [ ! -d node_modules ]; then
  echo "First time: installing Preset's fonts and on-device detector (once, about a minute)…"
  npm install || { echo "The install didn't finish."; pause; exit 1; }
fi

# open the browser as soon as Preset answers
( for _ in $(seq 1 40); do
    if curl -s -o /dev/null --max-time 1 "$URL/api/me"; then open "$URL"; exit 0; fi
    sleep 0.25
  done ) &

echo "Preset is running at $URL"
echo "Leave this window open while you use it. Close it, or press Control-C, to stop Preset."
echo
node server.js || pause
