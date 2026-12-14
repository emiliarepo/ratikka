# Pasilansilta and Pasila station yard

Local structural module for 13 and 11. The shared city, full journeys and public edition have separate acceptance checks.

## Integration checklist

1. Use the [north cache and extent](north.md). After the final route heights, before Space, call `compiler.pasilansilta.prepare(city)`. Supply both directions of 13 or 11, the complete OSM way index and the mutable metre terrain. Export `paths['pasila']=city.pasila`. This is null outside these routes.
2. Keep w155457229 out of the generic bridge passes. Exclude `city.pasila_outline` when present from ordinary furniture, crossing paint, terrain tram beds, secondary structures and ground traffic on the upper ways. The module sets the lower terrain. Use `pasilansilta.deck_heights(land,r,ground)` for the primary rail support audit. Append `city.pasila_blocks` to ground occupancy only. The deck carries the tram rails, stop assets and contact system at their existing route heights.
3. Import `createPasilansilta` from [the renderer](../src/pasilansilta/index.ts). When `const pasila=createPasilansilta(paths)` returns an object, attach `pasila.group`, call `pasila.update(night)` with 0…1, then detach and call `pasila.dispose()` at unload. No asset fetches.
4. Set `ground.pasila=pasila`. Query `this.pasila?.surface(x,z,y)` after stop platforms and before generic decks and tile ground. Retain the tile key. Apply [Tripla](tripla.md) occupancy to the returned height too. Keep ground wall sweeps below the deck. Verify a walk from the southern railing across the tracks to the station doors.

## Evidence and interpretation

The [survey](pasila.md) and [controls](../compiler/overrides/13.json) identify the span at unextended 13-0 metres 4933.72–5240.53. The compiler samples both directed tracks in Tripla's local frame, preserving any lead extensions. Rows store eastward u, thirteen cross-section positions in v, their N2000 heights and the edge of the level entrance apron. The slab surface follows the railheads 35 mm below. The northern plaza extends beyond w155457229 to the station at +31.94 m and hotel at +32.30 m. The outer contour and strips approximate the outline, w1134268524/5 boarding islands, w881014883 and w729234421 cycleways and w1206074174 sidewalk. Three marked crossings use w733312746, w1024814762 and w729234419. Their widths and markings are interpretations.

The [compiler](../compiler/pasilansilta.py) retains OSM way chains for twelve heavy rail tracks, five platform islands, four lower paths, Veturitie including its roundabout and the separate deeper tunnel. The 2021 metre raster near v=35…65 and the base map suggest railheads near +23 m and roadway near +17 m. The rail bed falls 3 mm/m to the south. The tunnel at +10.4…11.3 m is an estimated buried section without accessible portals. Flat road levels, soffits, piers, rail details, lights and finishes are modeled. No surveyed clearance is implied. Tripla service tunnels remain outside this model.

Source credit © OpenStreetMap contributors, ODbL, and City of Helsinki terrain, CC BY 4.0. Matched route inputs include HSL GTFS, CC BY 4.0. See the [north inventory](north.md) for hashes and [source notes](sources.md) for terms.

## Local verification

Run `python3 -m pytest -q tests/test_pasilansilta.py` with the JS dependencies. Regional checks require matched routes and north OSM. The fixture interpolates the projected controls of all four directed walks independently. The largest sampled deck offset was 0.039 m rounded up. Across 48 intersections the minimum estimated distance from railway railhead to a conservative rib underside was 6.54 m. The tests also check lower surfaces, pier clearance, actual mesh hits, both door levels, walking in both directions at 3 m/s with 15 and 60 Hz steps and disposal.

The separate Chromium WebGL 2 fixture used the north raster, Tripla, simple rail and wire strips and 960 × 480 frames with 57° vertical field, near 0.08 and far 750 m. Cab eyes start 2.55 m above the track and look 21 m ahead at +2 m. Advance 10 m/s for 0.2 s. Use 13-0 at 4951 m and 13-1 at 855 m by day, 11-0 at 8512.36 m and 11-1 at 785 m at dusk. Use 15 Hz for the first and fourth and 60 Hz for the others. Street cameras use Tripla (u,height,v) coordinates. Look from (2,33.4,−12) toward (4,34,−55) and (63,33,25) toward (−20,32,25) by day. At dusk use (5,24.6,48) toward (13,26,−32) and (−54,18.75,22) toward (−54,19,−40). Advance 3 m/s east. Ten short camera runs completed without GL errors. The structure uses three mesh batches totaling 55,236 triangles before shadow passes. These are simulation steps and geometry counts, not frame-time results.

The isolated views still show plain roadway and repetitive paving, abrupt ends to the railway detail and an open horizon below Tripla. The fixture omits surrounding buildings, signals, stop shelters, moving vehicles, cab body and production lighting. Recheck the east cycle passage, street joins, clearances, weather and occupancy in the complete bake.
