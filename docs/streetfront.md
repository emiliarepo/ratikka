# Line 12 streetfronts

The optional Three r187 layer covers selected street-facing ground floors on Mikonkatu, Kaisaniemenkatu, Vuorikatu, Unioninkatu, Siltasaarenkatu and Konttisatamankatu. The reviewed snapshot contains 28 named premises, 24 mapped entrances and 14 bilingual plates on 23 wall planes in 19 buildings. The pharmacy is north of the Hakaniemi turn, visible principally from a closer side view. No new ground objects, obstacles, landmarks or encounters are added.

## Rebuild and attribution

Run after the city bake and the existing Helsinki PBF acquisition, from the project root.

```sh
.venv/bin/python sources/fronts/extract.py --city web/city
.venv/bin/python -m pytest -q sources/fronts/test_fronts.py
```

[BBBike Helsinki extract](https://download.bbbike.org/osm/bbbike/Helsinki/) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. PBF SHA-256 for the inspected snapshot was `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`. The output is a derived database. Retain the OSM credit and [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) notice and provide the database under those terms on public use. Credit City of Helsinki, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), for municipal geometry and addresses. Preserve the underlying [city source credits](city.md) for the compiled terrain and buildings.

The ignored output directory `.local/sources/fronts/` contains `fronts.json`, keyed by RC building ID, and `sources.json` with SHA-256 values of the live PBF and input tiles. No archive, photos, external fonts, logos or generated textures are tracked. The extraction manifest identifies each OSM node and bilingual way. Short sign names are substrings of mapped names. Addresses use entrance tags, a reviewed corner address node or the compiled building address. The script projects WGS84 nodes to EPSG:3879, subtracts the RC origin, resolves the reviewed plane against centimetre triangles, then samples N2000 terrain 32 cm outside the facade. Recheck the node, wall and width together when a source changes. Sign locations, widths, lighting, colours and contents are illustrative. No independent survey of occupancy or signage was performed.

## Integration

Load the JSON via the application's own asset mechanism before preparing tiles. For an isolated CityView with no other custom objects the entire hook is

```js
import {createFronts} from './streetfront/index.js'
const fronts = createFronts(records)
city.customTile = fronts.makeTile
// Each frame, after sky.update has supplied ctx.night
fronts.update(ctx)
```

When combining layers, add the non-null result of `fronts.makeTile(tile, level)` to the existing custom group, without a transform. Forward the group's `userData.dispose()` to each layer on eviction or level change. Call `fronts.dispose()` once after all tiles are released. Omit the hook when the database is unavailable. The layer skips buildings with a landmark flag. Filter out any additional runtime replacement IDs before passing the tile if more models are introduced.

Level 0 supplies frames, recessed displays, projecting signs, door hardware and fabric awnings. The deepest blade reaches 0.94 m. Awnings start at 2.36 m above sampled shop grade. Level 1 keeps the flat windows, frames and lettering. Level 2 returns null. A populated tile adds two draws with shared materials and one 2048² canvas atlas. The current sheet allows 64 unique label designs. Night controls emission. Season and time do not change the displays.

## Visual checks and gaps

Use the stage harness with the above hook and pass `fronts.update` as `window.hook`. Cameras below use the stage order of eye, aim, vertical FOV, hour, season and sky.

```python
cafe = ([115,7.55,-257],[102,7.8,-269],56,16,'summer','clear')
union = ([239,6,-608],[256,6.1,-598],60,15,'summer','clear')
south = ([238,6,-626],[256,6.2,-609],62,22,'autumn','clear')
market = ([233,5.9,-891],[210,6.1,-912],56,16,'summer','clear')
vazi = ([1436,5,-953],[1433,5.4,-967],58,15,'summer','clear')
```

Chromium on Apple M1 Max Metal rendered the stage shader at 1440 × 900. A separate 36-frame, 1100 × 650 camera pass near Kaisaniemenkatu in each direction targeted 15 fps and measured 14.28 and 13.98 fps with no WebGL errors. These are throttled, short camera checks. Full journeys, integrated gameplay performance and mobile GPU behaviour remain untested. A synthetic tile containing all entries emitted 10,514 triangles near and 1,184 at middle distance. All four test geometries disposed successfully.

Window interiors use flat illustrations behind raised mullions. Repetition and the original shader's window and fascia bands remain visible between selected premises. Existing trees screen some signs. Crowded shop widths are estimates and thresholds can differ slightly from sloping pavement. The Nihti stage camera looks at mostly undecorated buildings. The Vazi camera shows the mapped waterfront corner more clearly.
