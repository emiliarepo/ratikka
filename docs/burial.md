# Citywide ground contact

Local work on 15 December 2026, based on c882495. The owner asked for buried objects to be checked across ordinary blocks as well as Korkeasaari. Check both packs, preserve intentional grade separation and inspect matching line 12 views in both directions at 15 and 60 Hz. No public release or full bake.

## Reproduce the checks

Run from the root with the project environment active. Set CITY to a packed city directory. Use the same commands for the initial extended build. Both builds used the same cached Helsinki PBF, SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`.

    python -m pytest -q tests/test_burial.py tests/test_perustus*.py tests/test_facades.py
    python qa/burial.py "$CITY" --pbf .local/sources/kaari/osm/Helsinki.osm.pbf > .local/before.json
    python qa/burial.py "$CITY" --replay > .local/after.json
    python qa/burial_views.py .local/views-before --web "$BEFORE_WEB"
    python qa/burial_views.py .local/views-after --web "$AFTER_WEB"

The audit reads all manifest cells independently of routes. Replay runs the compiler placement step in memory. The camera script needs prepared web roots with real packed data. It writes 16 frames per root at 800 × 500, clear summer at 13:00. The line 12 cameras use the square and road views from qa/ground.py. The other cameras use fixed local positions at 60 Hz. These are simulation steps. No GPU timing ran.

## Ground objects

Space selected ground objects with bilinear heights. The client draws two triangles per metre. The difference can be large on a crest. The compiler now samples the final packed horizontal position against centimetre-rounded terrain using the same NE–SW diagonal. This runs after local plant and light additions and before distant crowns. It preserves horizontal positions, seeds, eligibility and IDs. Only vegetation, lights, signals, racks, seats and bins qualify. Check the original bilinear sample over the full horizontal rounding interval of half a centimetre in either direction. At grid edges include the seam as well as both sides. Allow half a centimetre for both the anchor and the packed vertex height. An object somewhere between the lowest and highest corner can still belong to a deck. Leave placements incompatible with the bilinear source alone. A separately authored object exactly at ground height cannot be identified from height alone. Crossings, custom props, bridge geometry and terrain stay unchanged.

| Measured | Kaari | Initial extended |
|---|---:|---:|
| Tiles | 2,171 | 3,632 |
| Plants | 1,068,814 | 1,988,665 |
| Furniture | 18,567 | 30,041 |
| Plant anchors at least 5 cm below / above | 566 / 525 | 696 / 648 |
| Furniture anchors at least 5 cm below / above | 29 / 33 | 32 / 36 |
| Plant anchors at least 20 cm below | 19 | 23 |
| Largest absolute error before / after | 80.8 / 0.5 cm | 80.8 / 0.5 cm |

The 5 cm screen is ten times the vertical rounding allowance. Positive values mean burial. The report rounds deltas to 0.1 cm. A centre contact cannot guarantee that both feet of a bench meet a steep slope. Kaari used a local copy with the placement step replayed on packed tiles for the after renders. The extended pack stayed read-only. Neither comparison regenerated the distant horizon.

The bin at n10925225600 was 16.2 cm too low. The bin camera now shows its support on the bank. The plant camera shows grass emerging at (4673.20, −75.21), previously 80.8 cm below the crest beside a bridge. The space below the bridge remains open. The largest floating lamp error was 39 cm at (1854.11, −1418.27).

## Walls and entrances

Use the [foundation audit](perustus.md) for individual wall gaps. Here each complete measurement traces the available rendered wall feet longer than 10 cm across all terrain triangle breaks. Depth uses the window datum, so an extrusion's 1.6 m foundation does not inflate it. A maximum of 120 cm triggers inspection. A minimum below 40 cm indicates partial burial. For deeper minima, relief above 105 cm separates varying grade from uniform burial. These screens reuse the foundation review thresholds. A separate category catches a sampled perimeter entirely above the shell top.

| Measured | Kaari | Initial extended |
|---|---:|---:|
| Sampled stock buildings | 20,861 | 36,659 |
| Partial | 6,617 | 10,168 |
| Varying grade | 1,027 | 1,081 |
| Uniform | 562 | 587 |
| Sampled perimeter above roof | 0 | 0 |
| Missing usable feet or terrain | 832 | 989 |
| Protected shells skipped | 53 | 53 |

Both packs had 35 fitted doors. Across each 1.48 m stone threshold, 23.4 cm outward, the extremes were −5.3 to +6.1 cm. The threshold view shows the exposed doorway at n8852636017. Other OSM entrance nodes lack a surveyed sill in this audit. Interior roof contacts, split floors without usable feet and the full extent of uphill glazing need separate inspection.

The optional PBF pass records neighbours within 3 m of the worst sample. It uses way endpoints for tunnels and building passages. It ignores underground utilities. Tags give context, never proof that two features share a level. The Kaari wall peaks included 242 building passage ends, 13 transport tunnel ends, 86 retaining walls, 18 bridges, 15 underground structures, three planted roofs and 358 entrance neighbours. Categories overlap. The PBF pass omits relations.

* The slope camera at Korkeasaari shows grass cutting into low glazing near b832899. Its sampled depth ranges from 8.9 to 552.7 cm. The island camera shows exposed downhill windows near b770715. Raising a shell would break the downhill contact.
* Kultakruununkaari 1 has low glazing partly behind the slope. The peak near stair B, n13734453153, overlaps underground parking w1334551030. A basement is plausible. A procedural panel is insufficient evidence for moving a surveyed entrance.
* Radiokatu 3 reaches 25.54 m above its datum yet the street-facing windows remain visible. Inspect split levels before altering a façade. The roof view near Sanomatalo w122595236 shows a steep paving transition. A grass roof tag alone cannot explain this transition.
* Keep the passage under Kellosilta w15242092 and the retaining edge beside w1023640834. The tunnel view sees the approaches near w80861362 and w80861363. The decks obscure the portal itself.

Wall and fitted-door rows matched across the before and after runs with source annotations removed. No shell, threshold or grade was changed. Review façade masking against surveyed floors and exterior grade before hiding uphill glazing.
