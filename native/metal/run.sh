#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
out=${RATIKKA_FIXTURES:-"$PWD/.local/compare"}
engine=${GODOT:-godot}
if [ -z "${GODOT:-}" ] && [ -x /Applications/Godot.app/Contents/MacOS/Godot ]; then
  engine=/Applications/Godot.app/Contents/MacOS/Godot
fi
mkdir -p "$out/project"
cp native/metal/*.gd native/metal/*.gdshader native/metal/*.tscn native/metal/project.godot "$out/edges.gdshaderinc" "$out/project/"
if [ "$#" = 0 ]; then set -- zoo rain sunset side; fi
frames=${FRAMES:-360}
for view do
  test -s "$out/$view/scene.json"
  for pass in ${PASSES:-warm}; do
    case "$pass" in
      cold) cache=--clear-shader-cache ;;
      warm) cache= ;;
      *) exit 2 ;;
    esac
    log="$out/$view/$pass.log"
    "$engine" --path "$out/project" \
      --position -25000,-25000 --single-window --disable-vsync --max-fps 0 \
      --quit-after "$((frames+90))" $cache -- "$out/$view" "$frames" "$pass" > "$log" 2>&1
    head -25 "$log"
    grep -q '^CAPTURED' "$log"
    if grep -q 'ERROR:' "$log"; then exit 1; fi
  done
done
