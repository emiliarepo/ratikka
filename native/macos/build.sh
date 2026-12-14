#!/bin/bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
web=${1:-"$root/web"}
out=${2:-"$root/build"}
[[ -f "$web/index.html" && ! -L "$web" ]] || { echo "Expected a web directory with index.html" >&2; exit 1; }
web=$(cd "$web" && pwd -P)
if [[ "$web" == "$root/web" ]]; then npm --prefix "$root" run build; fi
mkdir -p "$out"
out=$(cd "$out" && pwd -P)
case "$out/" in "$web/"*) echo "Output inside web source" >&2; exit 1 ;; esac
if [[ -e "$out/RATIKKA.app" && ! -f "$out/RATIKKA.app/Contents/MacOS/RATIKKA" ]]; then
    echo "Refusing to replace unrelated output" >&2
    exit 1
fi
stage=$(mktemp -d "$out/.ratikka.XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
contents="$stage/RATIKKA.app/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources/web"
cp "$here/Info.plist" "$contents/"
rsync -r --exclude='city/landmarks' --exclude='vendor/examples' --exclude='.*' --exclude=node_modules --exclude=__pycache__ --exclude='*.map' --exclude='*.log' --exclude=cache/ "$web/" "$contents/Resources/web/"
test -f "$contents/Resources/web/index.html"
export MACOSX_DEPLOYMENT_TARGET=14.0
xcrun swiftc -O "$here/main.swift" -o "$contents/MacOS/RATIKKA"
mkdir "$stage/Tram.iconset"
xcrun swift "$here/Icon.swift" "$stage/Tram.iconset"
iconutil -c icns "$stage/Tram.iconset" -o "$contents/Resources/Tram.icns"
codesign --force --sign - "$stage/RATIKKA.app"
if [[ -e "$out/RATIKKA.app" ]]; then
    mv "$out/RATIKKA.app" "$stage/previous.app"
fi
if ! mv "$stage/RATIKKA.app" "$out/"; then
    if [[ -d "$stage/previous.app" ]]; then
        mv "$stage/previous.app" "$out/RATIKKA.app"
    fi
    exit 1
fi
echo "$out/RATIKKA.app"
