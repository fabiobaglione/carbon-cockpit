#!/bin/sh
# Builds release/CarbonCockpit-x86_64.AppImage. Needs Linux x86_64 with bun, gcc, nm, zstd and curl.
set -eu

ELECTROBUN=2.0.8
APPIMAGETOOL_URL=https://github.com/AppImage/appimagetool/releases/download/1.9.1/appimagetool-x86_64.AppImage
APPIMAGETOOL_SHA256=ed4ce84f0d9caff66f50bcca6ff6f35aae54ce8135408b3fa33abfc3cb384eb0
RUNTIME_URL=https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64
RUNTIME_SHA256=2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d

[ "$(uname -sm)" = "Linux x86_64" ] || { echo "Only Linux x86_64 is supported" >&2; exit 1; }
for tool in bun gcc nm zstd curl sha256sum; do
  command -v "$tool" >/dev/null || { echo "Missing: $tool" >&2; exit 1; }
done

root=$(cd "$(dirname "$0")/.." && pwd)
out="$root/release"
cache="$out/.cache"
# Inside the repo, so the server's solid-js imports resolve from the repo's node_modules.
work="$out/.build"

fetch() { # url sha256 dest
  if ! echo "$2  $3" | sha256sum -c --status 2>/dev/null; then
    curl -fsSL -o "$3" "$1"
    echo "$2  $3" | sha256sum -c --status || { echo "Checksum mismatch: $1" >&2; exit 1; }
  fi
}
mkdir -p "$cache"
fetch "$APPIMAGETOOL_URL" "$APPIMAGETOOL_SHA256" "$cache/appimagetool"
fetch "$RUNTIME_URL" "$RUNTIME_SHA256" "$cache/runtime-x86_64"
chmod +x "$cache/appimagetool"

cd "$root"
pnpm build

rm -rf "$work"
mkdir -p "$work/src/bun" "$work/app-dist" "$work/stable" "$work/AppDir/usr/lib"
cp -r dist/client dist/server "$work/app-dist/"
cp desktop/main.ts "$work/src/bun/index.ts"
cp desktop/electrobun.config.ts desktop/icon.png "$work/"
APP_VERSION=$(bun -e 'console.log(require("./package.json").version)')
export APP_VERSION

cd "$work"
echo '{"name":"carbon-cockpit-desktop","private":true,"type":"module"}' > package.json
bun add --exact "electrobun@$ELECTROBUN"
./node_modules/.bin/electrobun build --env=stable
tar --zstd -xf artifacts/stable-linux-x64-CarbonCockpit.tar.zst -C stable
cp -r stable/CarbonCockpit AppDir/usr/app
# Electrobun looks up Resources/appIcon.png (the window icon) relative to its working directory, bin/.
ln -s ../Resources AppDir/usr/app/bin/Resources

# Electrobun links against appindicator even without a tray. The app has none, so a stub is enough.
nm -D --undefined-only AppDir/usr/app/bin/libNativeWrapper.so \
  | awk '{print $NF}' | sed 's/@.*//' | grep '^app_indicator' | sort -u \
  | sed -E 's/.*/void *&(void) { return 0; }/' > stub.c
gcc -shared -fPIC -Wl,-soname,libayatana-appindicator3.so.1 stub.c \
  -o AppDir/usr/lib/libayatana-appindicator3.so.1

install -m 755 "$root/desktop/AppRun" AppDir/AppRun
cp "$root/desktop/carbon-cockpit.desktop" AppDir/
cp "$root/desktop/icon.png" AppDir/carbon-cockpit.png

ARCH=x86_64 "$cache/appimagetool" --appimage-extract-and-run --no-appstream \
  --runtime-file "$cache/runtime-x86_64" AppDir "$out/CarbonCockpit-x86_64.AppImage"

echo "Built $out/CarbonCockpit-x86_64.AppImage"
