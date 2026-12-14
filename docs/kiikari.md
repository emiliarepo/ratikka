# Kiikari · Helsinki Central on phones

Local checks on 14 December 2026 use the 1,461-cell, ten-direction city and compare against revision `8a33e5c`. A player reported a return to the loading screen on iPhone Air when starting Ride and north of REDI. Desktop WebKit can check retained scene resources and journey continuity. The cause of the phone reload still needs a device log. See also [mobile recovery and checkpoints](memory.md).

## What stays in the scene

A coarse pointer starting at Light quality keeps the long-range station façades. It builds the covered platforms, yard, wires, displays, seven Sm5 trains, travellers and Elielinaukio bus terminal on approach. Vuorikatu and its optional Kaisa mesh follow their own visibility range. Both keep the previous drawing distances. The outer station detail becomes visible at 1,250 m and the university at 1,650 m. Preparing 48 m early and retiring 192 m beyond each edge avoids rebuilding on small reversals.

The city prepares both groups before a jump. A remote ground probe inside the yard or bus terminal can build the station before the first frame so it sees the same platforms, supports and walls as a walker. When the yard data is absent, ordinary ground still supplies the surface. Desktop and higher initial quality settings retain eager construction. The four illuminated metro sign faces share one full-resolution texture on all presets.

## Reproduce the checks

Use a prepared city. For the comparison run, put a separate, built copy of the previous web tree and the same city in `.local/base`. All instrumentation and forced garbage collection are confined to QA.

```sh
npm run build
npm run typecheck
node --test --test-concurrency=1 tests/{kiikari,yard,bussikatos,matkustajat,raide,rata}.test.mjs
.venv/bin/python qa/kiikari.py --baseline --web .local/base --out .local/before
.venv/bin/python qa/kiikari.py --out .local/after
.venv/bin/python qa/kiikari.py --engine chromium --out .local/chromium
.venv/bin/python qa/memory.py --end 4500 --out .local/menu
.venv/bin/python qa/station.py
```

[The 22-checkpoint session](../qa/kiikari.py) uses a 440 × 956 CSS touch viewport at DPR 3. It boards line 13 at Nihti with Monday noon as input, pauses and resumes through the HUD, then starts at Kalasatama/Leonkatu for the continuous run to the 4,500 m sample. Each 0.25 s frame advances the passenger simulation at 8× and yields for tile replies. It checks that the same duty remains under control.

The session then visits Pasila in a Valmet, probes the station before arrival and walks on platform 7. It saves to the title, uses Continue, rides to Koirasaaret, walks in Yliskylä and starts an inbound X54. A second cycle checks that rebuilding restores the train names and tracks, all four sign faces and the same mesh and canvas allocations. The test checks fleet membership, tile failures, graphics errors, context loss and document identity. It writes JSON and station views into the chosen output directory.

## Desktop WebKit results

Canvas sizes count distinct scene canvases at four bytes per pixel. Mesh sizes count unique backing stores for attributes, indices and instances. The WebGL counter tracks requested array and element buffer storage less explicit deletes. It cannot observe GC-only releases and excludes texture storage, driver overhead and compositor surfaces. Texture counts come from Three.js. These measurements do not establish peak process memory or frame rate.

| Sample | Canvas MiB before → after | Mesh MiB before → after | GL buffer MiB before → after | Renderer textures before → after |
| --- | ---: | ---: | ---: | ---: |
| Title | 88.2 → 38.0 | 231.1 → 216.8 | 23.63 → 23.63 | 19 → 19 |
| Nihti boarding | 116.6 → 71.8 | 253.5 → 242.1 | 27.79 → 27.79 | 31 → 31 |
| Line 13 at 4.5 km | 108.8 → 58.6 | 252.9 → 238.4 | 67.93 → 53.87 | 47 → 43 |
| First visit to platform 7 | 131.3 → 116.5 | 264.8 → 264.8 | 81.41 → 78.37 | 46 → 45 |
| Saved to title | 100.0 → 49.8 | 243.2 → 229.1 | 87.23 → 73.48 | 41 → 29 |
| Continue at platform 7 | 131.3 → 116.5 | 264.7 → 264.7 | 86.52 → 83.46 | 48 → 47 |
| Second inbound restart | 111.7 → 61.5 | 264.6 → 250.3 | 98.88 → 85.72 | 51 → 40 |

The initial savings come from images and mesh data. Three.js uploads visible geometry on demand. The 4.5 km samples were taken at 4,536 and 4,503 m, with different tile and upload histories, so the change in GL storage cannot be attributed entirely to these models. Both builds had 14 pooled vehicles on the second inbound restart.

The station and campus together used 14,962,884 mesh bytes and 13,156,352 canvas pixels at every baseline sample. On all three revised platform visits, the same meshes used 9,279,488 canvas pixels. All 64 geometries, 16 textures, 37 materials and 36 instanced meshes emitted disposal events on each exit. No tracked models or canvases remained in the scene at the distant checkpoints.

## The 17:32 replay

[The real-menu test](../qa/memory.py) uses the line shortcut when available and the full directory otherwise. A timeout now records the position, duty, road clearance, projected tram gap, clock and document identity alongside the graphics counters. It still fails the replay.

On the earlier six-direction city, the Monday line 13 service from Nihti stopped at 667.5 m between Sompasaari and Polariksenkatu. WebKit kept rendering for more than 19 simulated minutes with the doors closed, zero speed and effectively zero road clearance. No tram was ahead within 90 m. A separate 10 Hz simulation reproduced the hold. A stopped car and cyclist each independently left less than 1 mm of clearance. The document stayed live and the samples showed no GL errors or failed tiles.

On the ten-direction city, the same WebKit departure reached 4,526 m. All 22 menu and ride samples had a live document, no failed tiles, no GL errors and no context loss. Estimated canvas storage was 72.3 MiB on boarding and 58.6 MiB at the final sample. Traffic generation and clearance logic are unchanged. Longer queues and the physical phone reload still need separate investigation.

## Other checks and limits

WebKit and Chromium completed all 22 checkpoints of the repeated session. In Chromium, each of the three station departures left zero of 495 weakly referenced resources, backing stores and canvases reachable after forced collection. Both mobile and desktop also restored the terminal buildings with the yard data omitted.

The station walk reached all 19 platform refuges at 15 and 60 steps per second and kept all 19 track centres blocked. Compared the [stage cameras](../qa/stage.py) in Chromium at 956 × 440, Light quality and mobile mode, in order `eliel`, `platforms`, `metro`, `portaikko`, `bridge`, `platforms`, `metro`. Six images matched their respective baselines exactly. Seven pixels differed on the forecourt paving edge by at most 12 levels per channel. The trains, platform roof and signs remained visible on return. The metro entrance text remains small from the street.

First approaches build synchronously. A remote ground query can briefly allocate the station far from the camera. GL storage across the rest of the city still grows as the player travels. Measure frame cost, backgrounding and sustained memory on the reported phone.
