# Ura • ordinary embedded rails

Local experiment for the six-direction city of 14 December 2026. The owner asked for readable street rail sections and a convincing joint with the paving on every new route. Keep the existing gauge and contacts, preserve pointwork and bridges, and check close views and moving cabs in both directions at 15 and 60 Hz. No change has been merged or published.

## Finish and limits

[The rail profile](../src/ura/index.ts) retains the original eight strips per rail. The two inside running faces are 1,000 mm apart. The polished band varies across the 49 mm crown. Dark flangeways, a rubbed check lip, warmer oxidised shoulders and a recessed seal meet the paving inside the existing 199 mm footprint. Rain darkens the shoulder and increases crown gloss. Winter leaves patchy pale edges with a clear running band. All lighting still goes through the scene’s Phong light, shadow and fog pipeline.

The existing colour attribute carries transverse millimetres, chainage and a face tag on ordinary track. The texture follows the rail through block cuts. A pixel footprint averages narrow bands and damps highlights at distance. Every chord touching a compiled bridge range retains its original RGB and lighting. The [track host](../src/view/track.ts) still decides where to draw each pair, including shared cuts and mobile streaming. No changes to the compiler, ground, road paint, street materials, side rails, switch geometry, wires or vehicles. No extra sources, external artwork or downloads.

The seal shades the existing rail edges only. There is no projected shadow or stain beyond them. At a low grazing angle tiny slivers of pavement or bright crosswalk paint can still show between the original strips, whose heights differ by 1–3 mm. At the Kaivokatu and Hakaniemi switches the flatter original branch finish meets the worn main rail abruptly. Distant crowns in the dusk cab lose contrast. The finish is an approximation of worn steel and does not mirror buildings or the tram.

## Run locally

Use an already compiled city with all six directions and a separately built baseline web tree. Run the same cameras against each tree. Keep the images and JSON outside source control.

```sh
npm run build
npm run typecheck
node_modules/.bin/tsc --ignoreConfig --strict --skipLibCheck --target es2023 --module nodenext --outDir .local/ura-test tests/ura.test.ts
node .local/ura-test/tests/ura.test.js
node --test tests/{mesh,diamonds,crossings,saattue}.test.mjs
RATIKKA_POINTWORK_CITY=web/city .venv/bin/python -m pytest -q -s tests/test_pointwork.py

out=.local/captures/ura
.venv/bin/python qa/ura.py --web "$BASELINE_WEB" --output "$out/before"
.venv/bin/python qa/ura.py --output "$out/after"
.venv/bin/python qa/ura.py --compare "$out/before" --output "$out/after"
.venv/bin/python qa/ura.py --web "$BASELINE_WEB" --output "$out/mobile-before" --motion --mobile --depth
.venv/bin/python qa/ura.py --output "$out/mobile-after" --motion --mobile --depth
.venv/bin/python qa/ura.py --compare "$out/mobile-before" --output "$out/mobile-after" --motion
```

[Camera cases](../qa/ura.py) use the city, sky, street decoration, track and X54 from the WebGL client. Desktop uses 1280 × 800 at preset 1. The mobile path uses 960 × 600, preset 0, rail streaming and shadows disabled. The fixture isolates the track layer from traffic, postprocessing, reflection passes and precipitation particles. The walking eye is 1.64 m above rail grade. The underbody inspection is 19 cm above rail grade beside the X54. Cab sequences travel at 8 m/s with the real driver eye. Each 200 ms sweep samples four or thirteen frames, including both endpoints.

## Local measurements

Chromium 160 on ANGLE Metal, Apple M1 Max. The build, strict check, profile regression, 16 selected Node tests and seven pointwork tests passed.

- All 165 resident desktop blocks had matching position, normal and index bytes across the two builds. Each held the same part of a total 928,288 triangles and 72,406,464 bytes of rail attributes and indices. The packed test found 98 bonded ends with worst horizontal error 0.0982 mm and vertical error 0.0464 mm. Minimum sampled clearance to 1 m and 2 m terrain was 16.94 and 17.12 mm respectively.
- Eleven matched desktop views and 187 matched preset 0 frames had equal scene draw counts, triangles and rail buffer sizes. Preset 0 ranged from 87 to 244 scene calls and 3,120,000 to 7,275,840 resident rail bytes. The material adds one 128 × 128 R8 texture with 21,845 texel bytes including mipmaps, three filtered reads per shaded rail fragment and arithmetic for profile coverage. No added draw, mesh, vertex attribute or production render target. The test-only depth pass is excluded from draw counts. Frame samples do not establish GPU time or physical phone reliability.
- A separate WebGL pass rendered the full scene into single-sample depth, packed it into RGB at 24 bits and compared SHA-256 digests. All 153 baseline and candidate pairs matched over the four switch walks, crossing walk, three cabs and underbody view. All 36 shared timestamps also matched across rates. This rules out a new depth difference in those samples. It cannot rule out every existing overlap or colour change.
- The Kruunuvuorensilta bridge control was pixel-identical. Fixed probes on both crowns and grooves agreed between 15 Hz and 60 Hz at matching timestamps. At Polariksenkatu on foot the desktop median crown fell from 201 to 185.5 and the groove from 9 to 7 on the 0–255 luma scale. The marked crossing stays visible to the rail edges.
- Probes follow fixed world positions every 8 cm for 1.92 m, centred at the actual packed toes on w44949455, w1122867283, w1194422854 and w1208085032. Cab probes are 27 m from the initial tram centre. Across the three cab views the count of adjacent sample changes above 24 luma levels went from 48 to 38 at 15 Hz and from 158 to 91 at 60 Hz. A nearest-pixel sample also sees motion across bevels and narrow grooves. Some cases worsened individually, including 27 to 28 at 15 Hz in the sunny Kaisaniemi cab and zero to two at 60 Hz on foot at Kaivokatu. No claim of zero shimmer.
