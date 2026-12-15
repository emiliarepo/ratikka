# The east portal and Kulosaari tracks

Pass the eight-stop directions as the fourth argument of `createMetrosilta(root, paths.metrosilta, true, directions)`. Both directions need `underpass` and `bridge` intervals. Omit the directions for the seven-stop game. The existing `terrainCut` callback serves both portals.

The two axes run outward from the last bridge section. The shared rail profile keeps the 1.52 m gauge, conductor and sleepers. A skew slab follows the bend to the line through the two mapped tunnel ends. The lining uses constant-brightness lamps. The host controls the M300 saloon lights.

The cut keeps the 1 m terrain on tiles `13_-10` and `14_-10`. The shader clips the bank inside the walls below +8.27 m under the crossing. It opens the rest of the 175 m trench to the sky. The original ground samples and walking mask stay intact. The roof and wall heights are estimates. Skirts extend into the ground beyond the cut. Only ballast, rails, sleepers and their supports continue through the station site. Each tail span has two end supports and a clear centre.

## Reproduce the local checks

Use a private northern city copy with the eight-stop pack at `web/city/metro.rc`. The installed pack controls the optional test. Check for skips.

```sh
npm run build
node --test tests/kulosaari-rail.test.mjs tests/metrosilta.test.mjs tests/ilma.test.mjs
.venv/bin/python qa/kulosaari_rail.py
```

The triangle test probes both railheads every 0.5 m from 30 m before the seam to the tail. It checks vertical error below 3 mm and at least 4.26 m overhead at the axis and 1.7 m to either side. It also checks the road above the portal against nearby packed heights and the opening below the tail bridge.

The headless fixture supplies the directions at the bridge module boundary on the street stage. It moves the M300 at 12 m/s for one second before each view. Compare the 15 and 60 Hz pairs under `.local/captures/kulosaari-rail`. Distances increase eastward from the common mouth. The two line 12 controls use 300 m in travel order. Camera positions must match. The live street scene can change between captures.

These checks exclude the integrated timetable, station equipment, transfer and moving doors. A tree obscures part of the westbound roof view 25 m west of the portal. The cab looks under its branches.

On the local eight-stop build, all 62 pairs matched camera positions on Chromium with Metal. The largest mean absolute RGB difference was 0.2563 on a 0 to 255 scale in that westbound roof view. The road crossing remained visible above the portal. Both cab views showed continuous rails through the opening.
