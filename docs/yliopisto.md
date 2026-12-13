# Vuorikatu stairs and University of Helsinki metro entrance

The line 12 gallery camera at chainage 245 looks southwest from local
(89.287, 8.421, −199.129). The landmark left of the tram is the north-facing
Vuorikatu 12 entrance. The cab camera at 234 looks along the tracks to the
north. The portal itself falls outside its windscreen. The other mapped
entrance at (117.73, −240.82) is farther north, behind the gallery camera.

## Evidence and limits

* [Kaupunkiliikenne station directory](https://kaupunkiliikenne.fi/liikennointi/metrolla/metroasemat/) gives Vuorikatu 12. [Helsinki city history](https://historia.hel.fi/fi/alueet/etelainen/kluuvi-hetteikosta-liikekeskustaksi) describes the change from street ramp to station and pedestrian passage.
* [Street photograph](https://www.tasma.fi/hs-fs/hubfs/800%20x%20533%20px/metro-kaisaniemi-%281%29.jpg?height=534&name=metro-kaisaniemi-%281%29.jpg&width=800), [door detail](https://cdn.storage-cdn.top/dolceamore/images/k-supermarket-kaisan.jpg) and [Mika Huisman's library photograph](https://www.finnisharchitecture.fi/uploads/fa/_1280x1262_crop_center-center_82_line/01-Kaisa-House-Image-by-Mika-Huisman.jpg) inform the stairs, rose granite, louvres, library arches and glazed upper facade. These are visual references only. The older photos show a pyramid. [Yle reported its planned removal in 2018](https://yle.fi/a/3-10198222). Helsinki's April 14–17, 2026 [orthophoto](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi), tile 0_-1, shows open paving there, two stair flights around a dark central recess and a mid-flight landing. The Theseus PDF and Kivekäs image downloads returned HTML and were excluded.
* © OpenStreetMap contributors, ODbL. Node [4435014124](https://www.openstreetmap.org/node/4435014124) at E 25497087.158 N 6673160.265 (EPSG:3879) sets the threshold axis. Ways [19781805](https://www.openstreetmap.org/way/19781805) and [33187351](https://www.openstreetmap.org/way/33187351) run uphill from local (83.294, −160.000) to (83.642, −151.365) and (91.926, −160.595) to (92.130, −151.748). Local x is easting minus 25497000, z is 6673000 minus northing.
* City of Helsinki, kaupunkimittauspalvelut. Register 740069, RATU 369, PRT 1030368146, Kaisaniemenkatu 5 has base and roof 6.269 and 39.13 m N2000. Curved facade eaves reach 31.69 m in the city mesh. Register 743320, RATU 301, PRT 103036737P, Kaisaniemenkatu 3 has base and roof 4.509 and 34.78 m. The two original shells are replaced together, retaining their IDs in spatial queries.
* Raw municipal 1 m terrain samples at local (87, −160) and (87, −151) read 6.358 and 10.260 m. At (92, −161) the raster already reads 7.553 m, inconsistent with the level forecourt. The fitted 6.34 to 10.26 m rise, 24 treads, 1 m landing, recessed doors, kiosk finish, M position, lighting, window grid and roof details are design estimates. Door and M graphics are generated locally. No official marks or shop artwork are bundled.

Local input SHA-256 values at inspection follow.

| Source under .local/sources | SHA-256 |
| --- | --- |
| aerial/tiles/0_-1.jpg | d0cabbc5a1d9df863db5dbdc8cbded175817ac1621b0a7d256b2fcb1ec4d4f6d |
| helsinki/normalized/buildings.geojson | e8e1b92c761084468f1853d2ec195e0387d036aa2a12097d1be2084566f46ffb |
| helsinki/raw/terrain.tif | d0701f2a403dfdf682c7f95449fe8101afb71c456e3e89a41073474ac9aeed4f |
| osm/Helsinki.osm.pbf | 46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09 |

## Integration and checks

1. Call compiler.yliopisto.grade(city.land) immediately after foundation(city.land). Rebuild tile 0_-1. No source geometry edits. The DEM sits under the stairs and paved recess.
2. Combine the module's replacedIds with near and distant render exclusions. Keep both records in the spatial tile. Add createYliopisto().group to the scene and call update(ctx) and dispose() with the other landmarks.
3. In Ground.surface, apply yliopistoSurface to the normal loaded ground result after existing deck and missing-tile checks. It takes one object with x, z, y, blocked and returns the adjusted object. This precise override handles handrails, lobby walls, signpost and steps. No blocked-bit changes needed. Keep generic props off the stairs and out of the doorway.
4. Scratch harness .local/yliopisto/run.py imports journey qa/stock.py and stage.py. It intercepts only the test page's tile response, applies the grade in memory and filters the two generic meshes there. Apple M1 Max Metal Chromium screenshots at 1440 × 900 use stock kaisa and cab, then summer clouds 16.2. Street eye (78,8,−175) aims at (88,10,−157), 65°. Walk (87,8,−166) aims at (87,8.5,−155), 64°. Upper (91,11.95,−149) aims at (87,8,−167), 69°. Reverse (106,8,−232) aims at (82,9,−174), 54°.
5. Ground.move passed both directions on each flight at 3 m/s with 60 and 15 simulated updates per second, from local stair v = −2 to 13 and back at u = −3.86 and 4.75. This checks movement, not frame rate. Recheck full line 12 in both directions after integration. The stock cab shot cannot demonstrate this portal. Glazing remains opaque, rear service elevations and roof ridges are simplified, and the metro interior ends at closed doors. Verify kiosk use, sign dimensions, roof profile and the top pedestrian street against recent street-level photos.
