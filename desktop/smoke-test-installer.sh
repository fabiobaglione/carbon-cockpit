#!/bin/sh
# Installs what build-installer.sh made, starts it and checks that it serves the UI. For CI
# runners only: it leaves the app installed and running. Needs curl.
set -eu

assets=$(cd "$(dirname "$0")/../release/assets" && pwd)
tmp=$(mktemp -d)
log="$tmp/log"

case "$(uname -s)" in
  Darwin)
    hdiutil attach -nobrowse -quiet -mountpoint "$tmp/dmg" "$assets"/*.dmg
    cp -R "$tmp"/dmg/*.app "$tmp/app.app"
    hdiutil detach -quiet "$tmp/dmg"
    "$tmp/app.app/Contents/MacOS/launcher" > "$log" 2>&1 &
    ports() { lsof -nP -iTCP@127.0.0.1 -sTCP:LISTEN | sed -n 's/.*127\.0\.0\.1:\([0-9]*\) (LISTEN).*/\1/p'; }
    ;;
  MINGW* | MSYS* | CYGWIN*)
    mkdir "$tmp/setup"
    # Git Bash has no unzip; the tar that ships with Windows reads zip files.
    "$SYSTEMROOT/System32/tar.exe" -xf "$(cygpath -w "$assets"/*-Setup.zip)" -C "$(cygpath -w "$tmp/setup")"
    # The setup installs the app, without starting it, and may stay open: wait for its message.
    (cd "$tmp/setup" && ./*.exe < /dev/null > "$log" 2>&1) &
    for _ in $(seq 90); do
      grep -q "Installation completed" "$log" && break
      sleep 2
    done
    grep -q "Installation completed" "$log" || { echo "FAIL: not installed" >&2; cat "$log" >&2; exit 1; }
    app="$(cygpath -u "$LOCALAPPDATA")/dev.carboncockpit.app/stable/app"
    launcher=$(find "$app" -name launcher.exe | head -n 1)
    [ -n "$launcher" ] || { echo "FAIL: no launcher.exe in $app" >&2; ls -R "$app" >&2; exit 1; }
    "$launcher" >> "$log" 2>&1 &
    ports() { netstat -ano | awk '$2 ~ /^127\.0\.0\.1:/ && $4 == "LISTENING" { sub(/.*:/, "", $2); print $2 }'; }
    ;;
  *) echo "Only macOS and Windows are supported" >&2; exit 1 ;;
esac

for _ in $(seq 90); do
  for port in $(ports); do
    if curl -fsS -m 2 "http://127.0.0.1:$port/" 2>/dev/null | grep -q "Carbon Cockpit"; then
      echo "OK: the installed app serves the UI on port $port"
      exit 0
    fi
  done
  sleep 2
done
echo "FAIL: the installed app does not serve the UI" >&2
cat "$log" >&2
ls -R "$tmp" 2>/dev/null | head -50 >&2
exit 1
