# Elielinaukio bus terminal

Local study, 14 December 2026. The request covers the glass canopy, clock, mapped stops and route information between Postitalo and the station. The office block, buses and passengers are outside this model. Acceptance includes clear pavement through the shelter, collision at furniture, readable day and night views and no obstruction across the north street.

## Placement and evidence

[The Finnish environmental history of Asema-aukio and Elielinaukio](https://www.schnitzler.fi/schnitzler/wp-content/uploads/2020/08/asema-ja-elielinaukio-yhs_pieni.pdf#page=53) credits Juhani Pallasmaa and dates the long canopy to 2003. The [view towards Elielinaukio 5](https://elielinaukio5.fi/wp-content/uploads/2026/03/elielinaukio-footer.jpg) shows paired posts, stays, a hanging clock, directory and flags on the boarding side. Images were studied locally. No image is shipped.

The [City of Helsinki aerial](https://kartta.hel.fi/ws/geoserver/avoindata/wms) layer Ortoilmakuva_2026_5cm and municipal street polygons s112830, s57848 and s57847 show the island between the two combs of bays. © Helsingin kaupunki, kaupunkimittauspalvelut. The local 1536 px survey covers EPSG:3879 east 25496545–25496877 and north 6673144–6673476. In the station frame at world (−200, −100) with Three.js yaw 0.052 radians, the roof spans approximately x −151.3 to −145.1 and z −163.2 to −91.7 m. The 71.5 × 6.2 m model stops outside RATU 327. No municipal building ID belongs to the roof. The compiled pavement remains the walking surface. East curb trim follows the 6.7 m tooth spacing using N2000 samples from the city tiles.

The [HSL interchange map](https://www.hsl.fi/sites/default/files/uploads/helsinki_1730x1180_10122019.pdf) gives historical numbering. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), nodes 302573164 through 302561539 by bay order and 8916260430, support the 21–29 sequence, benches and separate bay 30. Stop points along the angled curb represent boarding positions. Flags sit on the straight furniture line visible in the aerial at x −144.18. Bay 20 is 0.46 m south of the feed point to keep its base on pavement.

[HSL open GTFS](https://infopalvelut.storage.hsldev.com/gtfs/hsl.zip), December 2026 local snapshot. Join stops named Elielinaukio to stop_times and trips, then routes for the public number. Bay 20 receives arrivals. Departures use 22 (200, 202N, 227N, 231N, 235N), 23 (345, 345K, 345N), 24 (321), 25 (300), 28 (415N, 436N), 29 (431, 431B, 431N) and 30 (40). The feed has no assigned departures at 21, 26 or 27. The signs are static summaries. Small timetable rows are graphic marks.

Local SHA-256 fingerprints

- HSL zip `e725e9436bfc63df5a8569547e3b11f1f9e74d56e30d052440d10a847cf14ac7`
- Station south aerial `dfa6e6ba92b695ea50f1d86ee91c9b6e9b61aac975118b9a0b3db2d14e12533b`
- Normalized streets `f4325581e4c508dfd3dc70ccf849e62d84c74996bdbc7658bb94a43270acffe5`
- OSM features `7aa8b87a5f2ad0f1a826be9d2d1190907963b48e2d4c7718360b3c5c16251622`

## Integration and checks

Add the group returned by `createBussikatos()` to the landmark layer, pass the weather context to `update`, include `blocks(x,z)` in walker queries and call `dispose` at teardown. The clock reads decimal hour when available and otherwise uses time in seconds. Obstacles include 0.32 m walker clearance. The scratch scene used the surfaces checkout and its generic surrounding buildings. Production registration is separate.

Run `node --test tests/bussikatos.test.mjs`. Four checks passed locally including both directions at 15 and 60 steps per second and pavement sampling with compiled tiles. Chromium WebGL 2 measured 7,294 triangles in four isolated draws with shadows off. Geometry count went from 207 to 211 and back to 207 on disposal. The opaque batch also participates in the city shadow pass.

Repeat with the city stage harness at 1360 × 800, clear summer. Each row gives eye, aim, vertical field of view and decimal hour.

```text
street    [-331.651,5.60,-205.300] [-354.713,6.10,-225.128] 57 14
platform  [-352.208,5.85,-221.253] [-353.443,6.33,-239.213] 61 13.4 or 1
dusk      [-348.283,5.70,-255.503] [-354.869,6.34,-228.124] 56 22.4
clock     [-353.315,5.88,-225.200] [-353.922,6.89,-229.174] 48 19.5
overhead  [-328.009,37.0,-231.524] [-353.766,5.00,-226.178] 60 14
```

The roof height, stays, 0.8 m clock, furniture count and spacing are estimates. Glass has a single tint pass and the lamps do not illuminate the pavement. The curb tips approximate rounded granite with straight segments. From the street the existing asphalt markings break up at shallow angles. Check the combined skyline and full player movement after registration.
