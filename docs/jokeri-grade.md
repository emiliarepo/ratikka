# Line 15 vertical control

Local compiler work only. The acceptance check covers both full passenger alignments, shared stop grades, crossover continuity, tunnel lighting ranges and separation from mapped decks. A city bake, visual inspection and public release remain separate.

Call `inventory = compiler.jokeri_grade.fit(profile)` after `compiler.jokeri.load()` and before `profile.turns()`. It sets both N2000 `route.h` arrays. Call `route.finish()` to refresh poses and XYZ, then supply line 15 speed limits separately. Run `python -m qa.jokeri_grade` for JSON or `python -m pytest -q tests/test_jokeri_grade.py` for regression checks.

Each route key maps to rows ordered by `start`. Both `start` and `end` use metres along `route.station`, including the terminal lead. `ways` contains OSM way references. Ranges of different kinds can overlap.

- `bridge` identifies the tram deck from tagged running ways. Each direction has nine groups.
- `tunnel` covers the continuous rail tunnel for lighting. Patterimäki uses one way per direction and Huopalahti uses three, including the stop. Crossings inside each tunnel use the tunnel range.
- `underpass` identifies overhead road, path, heavy rail or metro ways. Ten groups per direction include Kehä I, Hämeenlinnanväylä, Oulunkylä and the metro approaches.
- `lower` identifies highway tunnels below the tram, including walking and cycling paths. Leppävaara service ways merge differently by direction. These ranges can overlap a rail bridge. Avoid generating a second deck.

## Evidence and limits

The extent manifest records the 1 m EPSG:3879 mosaic (`helsinki/raw/terrain.tif`) and projected OSM extract (`osm/features.jsonl`). Rail geometry comes from the same pinned Helsinki PBF via `rails/network.json`. Intersections checked against projected Helsinki street polygons include Pitäjänmäentie 626509 and 626461, Viikintie 72526 and the eastern cycle bridge 67418. Street 626433 supports retaining the crossing at construction-tagged w14438082. Municipal polygons are incomplete in Espoo.

Tagged rail endpoints define bridge and tunnel limits. Other crossing widths use buffered centrelines (9 m radius on trunk roads and links, 6 m elsewhere), so skew and overlapping carriageways affect the range. These are terrain exclusion estimates. Check actual abutments and clearance separately. Water culverts, deep subway tunnels below the line and untagged structures are outside this inventory.

Both tracks contribute median-filtered ground samples to one longitudinal profile. Interpolation across excluded ranges keeps the rails off tunnel roofs and away from the floor below decks. A slope envelope limits the target to 5.2% and 1.2% near both platform faces before smoothing. The two missing faces use 44 m around the stop. Heights inside structures are estimates. Mätäjoki terrain already follows the deck, so terrain difference cannot establish water clearance there.

## Local measurements

Open-track residuals exclude all inventory ranges plus 16 m on each side. They compare with raw terrain, which can include old ground and adjacent structures. They do not measure error against surveyed railheads.

| Direction | Samples | Median | P95 | Largest residual and station | Peak grade | Peak platform grade |
| --- | ---: | ---: | ---: | --- | ---: | ---: |
| 15-1 | 21,578 | 0.040 m | 0.644 m | 2.446 m at 11,017 m near Vihdintie | 5.200% | 1.352% |
| 15-0 | 21,588 | 0.041 m | 0.579 m | 2.071 m at 19,795 m near Laajalahti | 5.200% | 1.354% |

Maximum height difference to the nearest opposite sample was 0.044 m. Peak grade change was 0.00335 per metre. Inspect terrain joins at the two worst stations, both termini and the Patterimäki portals. The mosaic changes level before the mapped eastern portal. Tunnel roof geometry, road headroom, drainage and platform-to-ground transitions still need scene checks.
