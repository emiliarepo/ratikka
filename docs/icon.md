# RATIKKA icon

The three-quarter view puts the pearl cab against a Baltic evening sky. The amber roof stripe, sun and rail carry the colour across the image. No text or route number ties it to a particular service. The bridge and reflected skyline are poster details, not a literal view from one point on the network.

The cab in `native/desktop/Icon.swift` is drawn in three-quarter perspective. The roof falls slightly to the right while the skirt rises, and the far lamp cluster is smaller. Keep the windshield pillars upright and align the lamp band with the side windows at the near corner. At 32 physical pixels and below the cables and skyline disappear, the side windows merge and the running lights grow. The separate `web/identity/tram.svg` uses more of the square so it stays legible in a browser tab.

## Reproduce the proof on macOS

From the repository root, use a fresh scratch directory.

```sh
mkdir -p .local/icon
out=$(mktemp -d .local/icon/proof.XXXXXX)
mkdir "$out/Tram.iconset"
MACOSX_DEPLOYMENT_TARGET=14.0 xcrun swift native/desktop/Icon.swift "$out/Tram.iconset"
iconutil -c icns "$out/Tram.iconset" -o "$out/Tram.icns"
iconutil -c iconset "$out/Tram.icns" -o "$out/Check.iconset"
```

Inspect the extracted PNGs at one image pixel per screen pixel. For the browser proof, load the SVG as an image at widths of 16, 32 and 128 CSS pixels with device scale factor 1.

All ten representations round-tripped through iconutil. On the test Mac the 1× 16 and 32 pixel representations retained their alpha but differed in edge colour after extraction. At 16 pixels the collector and rail are fine strokes and the bridge is omitted. The browser proof checks image rendering, not the operating system’s icon cache.
