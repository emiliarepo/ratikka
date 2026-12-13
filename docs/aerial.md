# Line 12 orthophotos

The [City of Helsinki WMS inventory](https://kartta.hel.fi/avoindata/dokumentit/Aineistolista_wms_avoindata.html)
lists Ortoilmakuva_2026_5cm as [catalogue entry 690](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi).
Field Finland Oy photographed Helsinki on 14–17 April 2026. The city published
the 5 cm orthophoto on 16 October 2026. It covers Helsinki's land and most
of its sea area, subject to statutory imagery restrictions. The advertised
EPSG:3879 WMS envelope is E 25490000–25515000, N 6668000–6688000.

**Keep imagery and reviews local.** Use the credit “© Helsingin kaupunki,
kaupunkimittauspalvelut” alongside imagery. The [city's open WMS terms](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/avoimet-paikkatiedot)
default to [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) unless
otherwise specified. Entry 690 also labels public availability restricted
and refers to city terms for orders and contracts. Public GetMap works
without credentials. Resolve the scope of that restriction with the city
before redistributing imagery or derivatives. Identify resampling, crops
and overlays when crediting adaptations. The overlays also use HSL stops
and © OpenStreetMap contributors via the [rail matcher](rails.md).

## Reproduce

From the repository root with the matched routes present, use requests,
Shapely and Pillow (10.1+ for review labels).

```sh
.venv/bin/python sources/aerial/acquire.py
.venv/bin/python sources/aerial/acquire.py --check
.venv/bin/python sources/aerial/review.py 0 -2 --show
.venv/bin/python sources/aerial/review.py 10 -5 --crop 0 640 1024 980 --show
```

The downloader selects every closed cell within 130 m of either direction
in `.local/sources/rails/routes.json`, including water. It uses two workers
with a one-second pause per request and delayed retries. Rerun to resume
or repair. The offline check recomputes coverage, checks the route digest,
verifies JPEG hashes, dimensions and RGB decoding and rejects solid fills.
Use only successful records from `.local/sources/aerial/manifest.json`.
Each has the original request URL, UTC retrieval time, byte count, SHA-256
and west/south/east/north bounds. Old files outside the selection may remain.

WMS 1.1.1 uses easting then northing. Each unchanged response in
`.local/sources/aerial/tiles/<i>_<k>.jpg` is north-up, 1024 × 1024 pixels
across exactly 192 m (18.75 cm per pixel). The NW edge is at
`(25497000 + 192*i, 6673000 - 192*k)`. Pixel centres are half a pixel
east and south of their NW edges. No elevations are supplied.

## Local check on 13 December 2026

All 103 selected cells downloaded and verified, with 103 distinct hashes,
11,440,092 JPEG bytes and no failed cells. The selection spans
E 25496808–25502952 and N 6672616–6674344 with gaps outside the corridor.
A mosaic showed continuous bridge crossings and natural RGB colours.
Some water cells have very little contrast.

Review writes `.local/sources/aerial/review_<i>_<k>.png` and optionally
opens it. Crop edges are left, top, right, bottom in cell pixels.
Cyan follows 12-0 and pink follows 12-1. Rings mark HSL coordinates.
At Korkeasaari (10, −5) the paths follow the curved approach through
the platform area with rings on opposite sides. At Kaisaniemenkatu
(0, −2) the paths follow the street and diverge at the junction.
Deep shadows hide sections of rail. The April scene can predate later
construction and the December timetable. These are visual placement
checks only. Keep the compiler's alignment unchanged.
