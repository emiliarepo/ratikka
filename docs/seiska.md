# Line 7 terrain and crossings

14 December 2026. Local candidate for Länsiterminaali 2–Meilahden sairaala after 2, 3 and 5. The request is for continuous, usable terrain across whole streets, both journeys and the terminal connector. Check lower lanes, walking surfaces, bridge ends and shared rails before release. No full bake, main branch or public edition change.

## Integration

Use the [directed routes](../compiler/vitoset.py) with `include7=True` and the H0238 to H0239 loop. All chainages include the lead. Coordinates are local x east and z south from EPSG:3879 E 25497000, N 6673000. Heights are N2000 metres. Modelled deck levels, thicknesses, supports and ramps are estimates.

1. Supply [seiska.CONTROLS](../compiler/seiska.py) to the joint 5/7 solver in the same format as [korkeus](korkeus.md). Fit coincident tracks to the finished 12, 13, 11, 2 and 3 first. Preserve existing grades. Use the southern extent and cover x −2155…1016, z −3434…2147 plus the normal corridor margin.
2. After fitting and creating the line 12 bridge sections, call `seiska.register(bridges, routes, existing)` with a mapping of the new legs and a sequence or mapping containing both 12s. This adds the Pitkäsilta masks before land adjustment.
3. Run `seiska.prepare(city)` after [ylitys](ylitys.md) and before deck profiles and railhead protection. It replaces the automatically estimated Atlantinsilta, adds the two dry crossings, updates shore membership and registers the two tram decks for north.supported. Keep the cycle bridge above the tram out of the running surface list. Existing deck, Kansi and Vallila mesh consumers suffice.
4. When 9 takes over the connector, move the four terminal controls to the corresponding directed legs and reproject them. Change the expected two 7-1 intersections of Atlantinsilta at the same time. Through working with 9 has not been validated.

## Whole route review

Intersected both extended paths (11,443.28 and 12,530.76 m) with OSM bridge and layer ways, municipal water and YLRE bridge parts. Only Pitkäsilta and the two separate passages of Atlantinsilta traverse water. The [regression](../tests/test_seiska.py) records all intersecting YLRE bridge IDs, checks both lower roads and the cycleway, and checks finished reference contacts separately from nearby tracks.

| Location | 7-0 m | 7-1 m | Treatment |
| --- | --- | --- | --- |
| Atlantinsilta w696192175 | — | 11420–11524 and 12157–12262 | One curved footprint over 86.15 and 86.85 m of water. The terrain reads zero on the crossing. Tie both tracks to +6.17 at 11475 and 12210, with opposing 0.35% grades. The harbour approaches at 11382 and 12303 use +5.42 and 3.2% to avoid old shoreline returns. Keep the sea floor under the deck. |
| Kamppi, Kaivokatu and Senaatintori | 1639–3827 | 7445–9630 | Coincident with the corresponding 5 legs. Simonkatu has a real steep descent. Preserve the solver grade cap. The Forumin–Kampin passage and station concourses stay below street level. Use 3 at Central and 2 at Aleksanterinkatu. |
| Snellmaninkatu and Hakaniemi | 3977–5138 | 6179–7319 | Steep ground around 4210–4240 and 4355–4390. No second surface bridge. Use the full 12 Pitkäsilta w34140075 span at 4760.11–4835.11 and 6437.26–6512.25. Keep w18377053 below Hakaniemi. |
| Hämeentie over Junatie w203860681 | 6550–6581 | 4689–4720 | Helsinki measures the upper road around +20.44. The 2 m national model reads about +13.16 in the cut. Anchors at 6565 and 4705 remove a false 1.6 m depression in the blended profile. Extend the OSM slab to the longer municipal approaches and clear both carriageways and w19836000 below it. |
| Velodromi cycle bridge | 8098–8102 | 3170–3175 | Join s413245 and s413374 along w21486415 and w82888419. The city raster peaks above +21. Use the exposed 3.7% descent through +14.67 at 8101 and 3172. Restore the street below and tie the high path into both banks. |
| East Pasila and Pasilansilta | 8271–9318 | 1796–3003 | Reuse 13 and 11. Keep Topparikuja, Opastinsilta, Kirjurinkatu and Junailijankuja above the street. Preserve the station slab, lower railway and cycle tunnel. The abandoned railway tunnel w23229562 farther east stays underground. |
| Auroransilta and Meilahti | 9934–10930 | 344–1345 | Reuse the fitted 3 and 2 corridor and s570171 at 10196 and 1084. No additional elevated street on the hospital turn. |

## Checks and limits

Run `RATIKKA_LINES=12,13,11,2,3 PYTHONPATH=. .venv/bin/python -m pytest -q tests/test_seiska.py`. Two tests passed on the isolated southern candidate. The fixture uses municipal elevations and the existing ten reference directions, with the two new legs fitted together. It samples both complete profiles at 12 m/s with 15 and 60 steps per second. It does not exercise gameplay timing.

A second local run used the 78% city and 22% national mix on 7 with the same ten reference profiles. Peak absolute grade was 4.903% rounded up. The largest reference intersection difference was 2.74 mm. At 8543.5 on 7-0 the 2-0 centre is 0.252 m away and differs by 5.27 mm. Preserve the existing shared 13 grade there. The joint fit with 5 still needs the integration checks.

* Sampled the exported deck triangles at centre and ±0.50 m on each track at approximately 5 cm intervals. Maximum absolute error against rail minus 35 mm was 41 mm on Atlantinsilta and 11 mm on Hämeentie. At Velodromi the modelled soffit clears the rail centre by at least 5.96 m. At Junatie the minimum clearance over the three sampled lower ways was 6.16 m. Sampled landing errors in the outer metre of each end were below 26 mm in the local terrain windows.
* Rendered the crossing meshes in WebGL 2 with the shared Three.js deck, Vallila and Kansi consumers, local terrain windows and reference gauge beams. For each of 6565, 4705, 8101, 3172, 11475 and 12210 use the indicated direction, eye 23 m before the station at rail +2.4 m, look 2 m beyond at rail +2.7 m. Use 640 × 360, 65° vertical field, five frames at each of the two simulation steps above. Lower street camera (1050,15,−2156) looks at (1008,15,−2170). The cut is open. An initial sawtooth along the wall feet was reduced by pulling the lattice transition behind the walls.
* The exposed banks outside the Junatie portals still look angular. The isolated view has no rendered sea, surrounding buildings, traffic, live wires or passenger cabin. The supports and the shore transitions need inspection in the full city. These checks do not establish device frame rates or an integrated stop-by-stop driving and walking review.

## Source inventory

Reuse [southern sources](etela.md), [track matching](rails.md) and [national elevation data](ground.md). City of Helsinki YLRE, water and terrain, HSL GTFS and National Land Survey of Finland Korkeusmalli 2 m via Paituli under CC BY 4.0. © OpenStreetMap contributors under ODbL. No new download. Live SHA-256 values under the local source cache follow.

| Input | SHA-256 |
| --- | --- |
| rails/routes.json | 8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe |
| rails/tracks.geojson | dbf8a30525a22290e990a78c383da09da74a1b939308f62e5ac14c27cacfd48a |
| etela/osm/features.jsonl | 7e659b9690171e95bff70142613b0d07c346f070084952ae5b715d82393ec888 |
| etela/helsinki/normalized/streets.geojson | a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4 |
| etela/helsinki/normalized/water.geojson | add7cbbbd18ab956da679e1a131b1083558d9cfd41f76004388554b86ecb8170 |
| etela/helsinki/raw/terrain.tif | bd38becfac00f7e9c9ddb2318e0cf4f594d057bd9bd4d156a34729506ba4a0ac |
| nls/2m/L4133A.tif | ddda565fb4da6173508a642143bef90ea192c63fcf087079a29ae1bde9b7e8f0 |
| nls/2m/L4133B.tif | 042089c8aa358ad2ebd7f91b196d18276dd7872ae1e66ea2c62d82db71428dc6 |
| nls/2m/L4133C.tif | 34cde140a181c30ed14fe1ce9a2935758951e43ff30f3e11378094dc209ed4ae |
| nls/2m/L4133D.tif | 424bdd92fb16cd0745b5b6234616ad427d2d26d6979968365668ebd615d2a6a4 |
| nls/2m/L4133E.tif | 7e0d2cddae7bad330d369ff4c2d1adedd7ad92d3d44626a7190c0c21e7d8635e |
| nls/2m/L4133F.tif | feb5658d4618dae43d80b5167d32ae8cb63123829df28be21d775a1217975741 |
