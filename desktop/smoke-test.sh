#!/bin/sh
# Starts the AppImage and checks that it serves the UI and that WebKit comes up.
# Needs a display (in CI: xvfb-run -a), curl and pgrep. Usage: smoke-test.sh <file.AppImage>
set -u

tmp=$(mktemp -d)
log="$tmp/log"
APPIMAGE_EXTRACT_AND_RUN=1 XDG_CONFIG_HOME="$tmp" timeout -k 5 60 "$1" > "$log" 2>&1 &
pid=$!

finish() { # exit code, message
  kill "$pid" 2>/dev/null
  wait "$pid" 2>/dev/null
  [ "$1" -eq 0 ] || cat "$log"
  rm -rf "$tmp"
  echo "$2"
  exit "$1"
}

url=
for _ in $(seq 30); do
  url=$(grep -o 'http://127.0.0.1:[0-9]*' "$log" | head -n 1)
  [ -n "$url" ] && break
  sleep 1
done
[ -n "$url" ] || finish 1 "FAIL: the server did not start"
curl -fsS -o /dev/null "$url/" || finish 1 "FAIL: the UI is not served"

for _ in $(seq 15); do
  pgrep -f WebKitWebProcess > /dev/null && break
  sleep 1
done
pgrep -f WebKitWebProcess > /dev/null || finish 1 "FAIL: WebKit did not start"
sleep 3
kill -0 "$pid" 2>/dev/null || finish 1 "FAIL: the app exited on its own"

finish 0 "OK: the app starts, serves the UI and runs WebKit"
