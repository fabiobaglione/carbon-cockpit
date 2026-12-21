#!/bin/sh
# Builds the macOS or Windows installer into release/assets with Electrobun. Run it on the target
# OS (Electrobun does not cross-compile) with bun installed; the Linux AppImage has its own script.
set -eu

ELECTROBUN=2.0.8

case "$(uname -s)" in
  Darwin) installer='macos-*.dmg' ;;
  MINGW* | MSYS* | CYGWIN*) installer='win-*-Setup.zip' ;;
  *) echo "Only macOS and Windows are supported" >&2; exit 1 ;;
esac
command -v bun >/dev/null || { echo "Missing: bun" >&2; exit 1; }

root=$(cd "$(dirname "$0")/.." && pwd)
out="$root/release"
work="$out/.build"

cd "$root"
pnpm build

rm -rf "$work"
mkdir -p "$work/src/bun" "$work/app-dist"
cp -r dist/client dist/server "$work/app-dist/"
cp desktop/main.ts "$work/src/bun/index.ts"
cp desktop/electrobun.config.ts desktop/icon.png "$work/"
APP_VERSION=$(bun -e 'console.log(require("./package.json").version)')
export APP_VERSION

cd "$work"
echo '{"name":"carbon-cockpit-desktop","private":true,"type":"module"}' > package.json
bun add --exact "electrobun@$ELECTROBUN"
./node_modules/.bin/electrobun build --env=stable

mkdir -p "$out/assets"
found=0
for f in artifacts/$installer; do
  [ -e "$f" ] || continue
  cp "$f" "$out/assets/"
  echo "Built $out/assets/$(basename "$f")"
  found=1
done
[ "$found" -eq 1 ] || { echo "No installer matching $installer in $work/artifacts" >&2; ls artifacts >&2; exit 1; }
