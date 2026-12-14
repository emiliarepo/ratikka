# Ordinary foundations with a partial registry match

Local replay on 15 December 2026. The owner wants automatic contact checks on ordinary streets away from tram lines as well as near stops. Accept a repair only when the packed wall reaches the rendered terrain, the floor already blocks walking and mapped openings and circulation remain intact.

The municipal LoD2 slab and the building registry sometimes differ at an annex or recess. The previous whole-perimeter test skipped 382 otherwise plausible single-level cases in the copied city. A separate probe found 235 multi-level candidates with a simple lowest rim and some registry agreement. Upper soffits make that group harder to distinguish from passages, so this change leaves them alone.

The compiler still requires a single closed downward floor with matching wall edges and a collision-height check for every floor triangle. It checks both the measured and registered footprints for protected features. For partial matches, it also checks the measured footprint against tracks and platforms. Only whole edges within 35 cm of the registry boundary qualify. A parallel probe 40 cm into the solid must lie in the registry polygon. It stops short of an adjoining wall by the smaller of half a metre and a quarter edge length. This rejects the opposite side of a shared wall. A mapped entrance within 65 cm vetoes the edge. Partial matches cannot change the window datum.

## Reproduce locally

Use an unmodified packed city from before this change and its matching source cache. The last command needs a built web client and Chromium.

```sh
python -m pytest -q tests/test_stock_foundations.py tests/test_perustus.py tests/test_perustus_audit.py tests/test_saari_base.py
python qa/stock_foundations.py .local/stock-overlay.json
python qa/stock_views.py .local/stock-overlay.json
```

The replay counted 9,972 records outside scope, 8,332 already lowered or without a simple floor, 2,122 with full or zero perimeter agreement and 938 outside grade limits or lacking samples. Of the 382 remaining, 90 had protected features at the registry polygon and 19 failed the additional slab, terrain or edge checks. The other 273 gained 551 panels in 213 tiles. Of these tiles, 182 were disjoint from all route polylines in paths.rc. Each accepted building produced identical bytes on two independent fits. All original triangles remained identical and all new panel feet were at least 7.99 cm below the packed ground at every grid crossing and endpoint.

These are isolated estimates. The replay uses packed heights, raw registry polygons, OSM ways, nodes and bridge lines, cached rail lines and a one-metre water exclusion. It omits generated bridge decks, crossings, platforms and route-specific adjustments. Production applies the compiler layers. The browser intercepts tile requests locally and replaces only the selected triangle strings. No city bake or publication was performed.

## Walking views

The four cameras in [stock_views.py](../qa/stock_views.py) ran serially on Apple M1 Max Metal, each for a third of a second at 15 and 60 simulation steps per second. These are stationary walking views loaded from both line 12 directions. They do not measure performance or verify visibility from a moving tram.

- Turumankatu 11, b875459, tile 20_1. Seven panels, largest treated gap 18 cm. The east and west views show the brick corner meeting the paving. A narrow dark strip remains under the shop windows. The sampled corner is about 226 m from line 12.
- Laajasalonkaari 9b, b764897, tile 30_-1. Five panels, largest treated gap 74 cm. The north and south views show a continuous grey base against grass about 636 m from the nearest route. The generated door still has a raised threshold and no steps. The panels do not create an entrance or change walking geometry.
