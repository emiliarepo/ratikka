# Karhupuisto from line 3

The owner reported a flat grey park from the tram coming from Meilahti. Check
the passing window and cab on 3-1 at H0256 (3849.763 m), the reverse approach
on 3-0 at H0255 (4777.227 m), the open square and the walking paths. The owner
subsequently asked to keep the current level of detail and check for broken
objects. This is a local four-cell change for integration, pending publication.

## Survey and interpretation

The [Helsinki park inventory, p. 84](https://www.hel.fi/static/hkr/julkaisut/Kallio_Hermanni_web.pdf#page=90)
describes the triangular park, linden rows, central summer flowers, northwest
bear, benches, granite wall and northeast bollards. The city still organises
a [summer planting bee](https://www.hel.fi/en/news/karhupuisto-park-to-be-adorned-with-flowers-for-the-30th-time-join-the-flower-planting-bee-on-9-june).
Its [Kallio summer streets](https://www.hel.fi/fi/kaupunkiymparisto-ja-liikenne/kaupunkisuunnittelu-ja-rakentaminen/suunnitelmat-ja-rakennushankkeet/kallion-kesakadut)
page and photograph informed the colourful planter seats and table tennis.
Images are references only. The bear is a new, hand-modelled granite animal
on the registered plinth. Shape, colour, furniture dimensions, planting scheme
and placement of seasonal furniture within the square are estimates. The
temporary street closure and stage are omitted to preserve normal traffic.

The city layer uses the existing EPSG:3879 origin and packed N2000 terrain.
Helsinki YLRE supplies seven grass polygons s349806–s349812, flower bed s129872
(313.19 m²), stone plinth s546482, retaining wall s162372 (21.34 m²), gravel
square s349817 and slate paths s349839, s349841, s349848 and s350334. The
compiler retains all existing materials, slopes, edges, buildings, foliage,
linden rows, paths, roads and rails. OpenStreetMap provides the bench nodes
445368129, 445368137, 445368139, 9024438455 and 9024438456, bollards
9024438473–9024438481 and fence ways 37933108, 37933111 and 975184684–6.
Keep the [existing City of Helsinki and OpenStreetMap attribution](helsinki-sources.md).
No external mesh, image or texture is required. The source cache was complete.

### Input SHA-256

| Local source or ten-direction public baseline | SHA-256 |
| --- | --- |
| helsinki/normalized/streets.geojson | `a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4` |
| helsinki/normalized/trees.geojson | `89bcc54cf5b4a3ca6156ecc1eea749b2ea8424c65c0f36253b996df7d6821904` |
| osm/features.jsonl | `7e659b9690171e95bff70142613b0d07c346f070084952ae5b715d82393ec888` |
| city.json | `55abcdafc7f88f149ee194262c0d206f6166e2a78b6654826577edf7b948ea8d` |
| paths.rc | `2772a53e21436d95c631be3a82e8b9dc8c6add2a5e7324a9a4aa989a65cccb3e` |
| walkers.rc | `6c37fed89553a40874049c9a5bac788dc60a47e67a42ebca80610b76fe408fd2` |
| tiles/1_-8.rc | `63976f2f2f83c358a14067b69e038fd27dc0d5fc3e9fc6559b5b4bfbc19d7c12` |
| tiles/1_-9.rc | `be7877bc2647188ee3fd10f87601335dc970e428a08eb43fefec1d6863acb4e0` |
| tiles/2_-8.rc | `e32407c54e9ef4b90b3641c5cb4c4588358d5e77aefe0877b986d8cef8e09b02` |
| tiles/2_-9.rc | `d9eb3071d82287f3d9d39aaa15527d755b7360c5dbbc1320f74244b02b1cdd9f` |

## Reproduce

The normal bake calls `karhupuisto.attach(raw,space.city)` after Haakon.
For a prepared ten-direction city copy, the following commands regenerate
only the four affected tiles, then check the normal client. Set CITY and
ETELA to the baseline RC city and the normalized etela cache.

```sh
python3 -m compiler.karhupuisto --city "$CITY" --sources "$ETELA" --out web/city
RATIKKA_PARK_CITY="$CITY" RATIKKA_PARK_SOURCES="$ETELA" python3 -m pytest -q tests/test_karhupuisto.py tests/test_linjat3.py
npm run build
npm run typecheck
node --test --test-concurrency=1 tests/karhupuisto.test.mjs tests/hetki-south.test.mjs tests/hetki.test.mjs
python3 qa/karhupuisto.py --compare
```

The compiler checks IDs, bounding box, registry tags, plinth and wall topology
before generating any furniture. A one-metre halo carries complete collision
outlines across cell seams. The tests compare the changed RC dictionaries
against their inputs, check both sides of the seams and walk seven routes in
both directions at 15 and 60 steps per second. The existing H0255 platform
lip is the largest step. Render captures go under `.local/captures/karhupuisto`.

## Local check, 14 December 2026

The four gzip tiles grew by 13,339 bytes in total. Near geometry contains
41,442 triangles and the reduced level contains 10,020 across the four cells.
There are at most two opaque meshes per cell. All six Python checks and ten
JavaScript checks above passed, along with the TypeScript build and typecheck.

The QA run used the integration lead's planned decoration hook locally, the
ten-direction city and Chromium on Apple M1 Max Metal. Twelve matching summer
views rendered at 768 × 354 on the low preset, advancing eight frames at 15 Hz
per shot. In the final check, switching off just these park groups changed
16,099 pixels at H0256 and 13,980 at H0255 by more than 30 summed RGB levels.
This measures visibility only. Both cab approaches and both seated views
show the park, with the lamp visible at the platform. The timber fence ends
and stone wall leave the approaches open. The close walk caught disconnected
flower heads and the seam review caught a duplicate post. Both are fixed.

The two original kiosk shells remain plain boxes at the far northeast.
The gravel square is intentionally open, and an existing tuft of small
ground flowers spills over the southern bed rim. The tram shelter, window
pillars and trees naturally obscure portions of the park. The bear is easier
to see from the northwest path than from H0256. These checks cover the
incremental local city only. The merge, full bake and public release are
separate integration work.
