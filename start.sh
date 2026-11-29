#!/bin/sh
# Start All-in Arena and open the table in the browser (Linux / macOS).
# Uses the bundled runtime/bin/node of a release package if present, else Node.js from PATH.
cd "$(dirname "$0")" || exit 1
NODE=node
[ -x ./runtime/bin/node ] && NODE=./runtime/bin/node
if ! "$NODE" -e "fetch('http://127.0.0.1:3095/state').then(()=>process.exit(0),()=>process.exit(1))" 2>/dev/null; then
  nohup "$NODE" src/server.js >/dev/null 2>&1 &
  sleep 2
fi
URL=http://127.0.0.1:3095
if command -v open >/dev/null 2>&1; then open "$URL"
elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL" >/dev/null 2>&1
else echo "Open $URL in your browser."
fi
