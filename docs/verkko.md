# Tukkutorinkuja to Kyläsaari

Local implementation and review, 14 December 2026. Owner request for line 13, both directions, north of REDI through Sörnäistenkatu. Acceptance covers a walkable covered entrance, unobstructed mapped service passages, a paved court, industrial apron, verges and graded, still unbuilt development parcels. Changes begin at the north corner of the Työpajankatu block and end by outbound s2656.

## Geometry and evidence

- The [municipal building plans](https://www.hel.fi/static/public/hela/Kaupunkiymparistolautakunnan_ymparisto-_ja_lupajao/Suomi/Paatos/2017/Kymp_2017-11-24_Ylja_9_Pk/F31E70E8-6608-C172-893E-5FB46D100000/Liite.pdf) show the recessed entrance and piers on sheet 003-010. The [visitor guide](https://www.hel.fi/static/liitteet/kaupunkiymparisto/liikenne-ja-kartat/arrival_instructions_tyopajankatu-8.pdf) names the Tukkutorinkuja 3 entrance. Follow w1069665406 to the customer doors. The continuation is indoors. Keep the 40.7 m N2000 top of b872853. Arcade depth, pier stations, glazing, lintels and the shallow arch approximate the plans.
- w39462252 is a closed parking perimeter. Clip that surface against building bases. Keep the b741145 wing at (1790, −2334) solid. At b741261 the drive w1081867138 continues across w352249390 to w1081867136 and visible courtyard parking. The opening is inferred from this access, with estimated clearance. At b753010, w352385872 runs through the long narrow wing of the [Hermanni car wash](https://asemat.neste.fi/neste-easy-wash-helsinki-hermanni). Portal heights, canopy fittings and loading bay counts are estimates.
- Orthophoto inspection only, © Helsingin kaupunki, kaupunkimittauspalvelut, [Helsinki WMS](https://kartta.hel.fi/ws/geoserver/avoindata/wms), avoindata:Ortoilmakuva_2026_5cm, EPSG:3879, 192 m tiles at 1024 px. Check 9/−12, 9/−13, 9/−14, 8/−14, 8/−15 and 9/−15 against the local origin. Visible roofs, open receiving apron, adjoining parking rows, site tracks and aggregate stockpile guided the treatment. Relief and fence panels are illustrative. No imagery in the game. Preserve the active-parcel gaps and recheck when the development phase changes.
- Municipal YLRE Perennat, Dynaaminen istutusalue and Pensasryhmät/massaistutukset supply planting limits. OSM fence and yard polygons © OpenStreetMap contributors. Base sources and their attribution follow the northbound build. No new runtime downloads.

## Checks

Run the standard northbound bake, then use the following commands.

```sh
.venv/bin/python -m pytest -q tests/test_verkko.py
node --test tests/verkko.test.mjs tests/walls.test.mjs
.venv/bin/python qa/verkko.py --out .local/after
.venv/bin/python qa/verkko.py --out .local/after-phone --phone
```

For baseline comparisons pass the baseline directory with `--web`. Cameras include the four targeted defect views, both cab directions and standing-height fly views. The tile test moves the walking collision capsule both ways through all three openings and samples raw occupancy at 301 positions per lane. The phone preset uses 844 × 390, quality 0 and 15 Hz simulation steps on desktop Chromium. It does not measure phone frame pacing.

## Local review

The partial bake rebuilt 18 cells (i 7–9 and k −17 through −12) over the existing two-line snapshot. The route and platform audit found zero rail gaps in both directions. The three dedicated in-game walk cameras use the real spawn and walker lens. The tests also integrate walking input at 15 and 60 Hz. Both Python tests and all eight selected Node tests passed. The 18 compressed cells grew by 37,772 bytes. The local renderer adds one batch per occupied near or middle cell and none at distant detail. The largest close batch contains 6,778 triangles. The full city, paths, distant silhouette and service bundles were not rebuilt here.

Open checks include the exact garage dimensions at Vanha talvitie, depot door arrangement, approximate glazing and the earthworks beyond the fence. Development plots remain sparse. The temporary fence and pumps are visual detail without dedicated collision. The glazing is opaque and there is no traversable indoor lobby. Check the low-detail transition, unmeasured clearances and phone performance on hardware. See [review source hashes](../sources/verkko.json).
