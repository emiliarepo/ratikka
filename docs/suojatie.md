# Pedestrian crossings on line 12

Combined with the [rail crossing pass](railcross.md) on 14 December 2026.

The owner reported half-width zebra crossings and missing junction markings. Check each carriageway against the pedestrian route, preserve an unpainted refuge or independent tram crossing, remove duplicate paint, and inspect both an oblique and a walking view. A signal tag records control of the passage. It does not locate a physical mast or establish a phase.

## Source decisions

Run `python3 sources/osm/extract.py` before rebuilding. The old extract discarded footway, cycleway, indoor and access classifications. The fresh local PBF extract contains 1,668 crossing-related ways inside the city bounds, including bicycle-only and unmarked paths. No new download was needed.

Use the mapped pedestrian direction, a ground-level street connection, and the municipal street footprint. The seven-field zebra prop keeps the source ID for inspection and kerb suppression. Cell-local centimetre polygons in `crosswalks` store the paint with pedestrian way ID, crossed way ID and signal flag. A way-only record uses the two way IDs and requires an interior street connection with matching coordinates on both lines. Extracted ways have coordinates, so millimetre coincidence is a proxy for a shared node. A crossing tag without marking evidence stays unresolved. A cycle path that pedestrians cannot follow can still be crossed by an independently mapped footway.

[Helsinki's crossing guidance](https://kaupunkitilaohje.hel.fi/kortti/suojatiet/) specifies traffic-parallel white bars and gaps of 0.5 m. Use a nominal 3 m crossing width where the map has none, minimum 2.5 m or 4 m above 50 km/h. The [tram crossing guidance](https://www.hel.fi/static/liitteet/kaupunkiymparisto/julkaisut/aineistot/aineistoja-05-21.pdf#page=12) distinguishes an unpainted track crossing from a zebra. Suppress isolated beds even if classed as road. A shared street needs an ordinary municipal carriageway and a parallel road on the tracks. Preserve railcross pavement, islands, platforms and kerbs. Only use fallback OSM roadway outside conflicting municipal coverage.

The old renderer guessed length from street width, tested paint against a clamped cell and rejected corners more than 49 cm from the centre height. Material 18 was unused in the packed terrain. The new pass clips paint once in the compiler and splits at tile edges. The web mesh follows the actual 1 m and 2 m terrain diagonals at a 4 mm offset in the existing per-cell batch. Old bundles retain the legacy drawing path.

## Measured local checks

The full scratch bake produced 2,112 passages, 549 with signal evidence, 45 on cycle surfaces and two from marked ways without a crossing node. Of 2,558 previous props, 1,069 retained IDs gained over 2 m of span and 62 IDs were new to the paint set. The 508 omitted IDs include 100 explicit marking vetoes, 61 overlaps and 146 uncertain extents. A lower prop count alone is not evidence that a junction is correct. The audit records candidate IDs, positions and reasons under `crossing_*`. It contains 167 unresolved extents across all candidates. Examples include conflicting walking pavement at n1013701146 and a track approach at w1535151972-w1556638827. No path, signal pole or level change is invented.

| Passage | Check |
| --- | --- |
| Kaisaniemenkatu w87097491 | Two signal-controlled spans of 10.85 and 7.77 m replace two 6.62 m estimates. YLRE s56895 contributes 18.62 m. Independent bed s56901 stays clear. |
| Fabianinkatu w221587193 | Two road nodes compete for one continuous area on s56754. Retain one stripe sequence at n316753121. |
| Koirasaarentie w1158219144 | Both 3.49 m estimates become 5.25 and 5.24 m on s651390 and s651391. Keep the 6.44 m central transit strip unpainted. |
| Gunillantie w537907697 | n5207847478 lies on island s538062. The 9.25 m span includes 7.25 m of roadway and 2 m free of paint across the refuge. |
| Korkeasaari w1498848037 | Restore the independently marked cycle path crossing n13061563547 at s650151. Keep the adjacent tracks clear. |

Reproduce with the street layer and both running tracks enabled in the stage harness, summer clouds at 14:00, 1440 × 900. Coordinates use local x, N2000 y, local z.

| View | Eye | Aim | Vertical FOV |
| --- | --- | --- | --- |
| Angled | 207, 29, -415 | 206, 5.6, -431 | 55° |
| Walk | 189, 7.65, -439 | 202, 5.6, -433 | 69° |
| Junction | 148, 23, -303 | 159, 5.1, -315 | 54° |
| Divided | 3888, 27, 94 | 3882, 5.7, 81 | 60° |
| Refuge | 4838, 32, 76 | 4835.6, 19.3, 66.5 | 51° |
| Zoo | 2077, 14, -820 | 2071, 4.6, -813 | 54° |

## Local source inventory

| Input | SHA-256 |
| --- | --- |
| OSM Helsinki.osm.pbf | 46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09 |
| OSM features.jsonl, fresh scratch extract | 7aa8b87a5f2ad0f1a826be9d2d1190907963b48e2d4c7718360b3c5c16251622 |
| Helsinki normalized streets.geojson | f4325581e4c508dfd3dc70ccf849e62d84c74996bdbc7658bb94a43270acffe5 |
| rails/tracks.geojson | dbf8a30525a22290e990a78c383da09da74a1b939308f62e5ac14c27cacfd48a |

## Verification and visible gaps

The 689-cell build passed 1,262 seam checks and 42 focused tests including the rail crossing and city suites. The combined build added 413,204 compressed tile bytes over the railcross-only scratch build. All 517,794 paint triangle centroids across both web detail levels agreed with the 4 mm offset to within 0.001 mm in the CPU mesh check. This excludes GPU depth precision. The angled view retained 79 draw calls and rose from 567,361 to 567,565 triangles.

Across the five example ways plus w546543476, w1378702479 and w1527584139, 760 samples at spacing up to 25 cm found no blocked ground cells. Maximum consecutive height change was 9.68 cm on w1527584139. This samples ground occupancy, without proving a complete pedestrian routing graph or accessible kerb ramps.

Apple M1 Max Metal WebGL captures show the paired spans, an uninterrupted island surface and the previously absent Korkeasaari crossing. The refuge still has a partial bar at the island edge. Angled crossings can have tapered ends. The hard material changes at the platform and patchy kerb joins remain visible. At Kaisaniemenkatu both line 12 directions were sampled at four consecutive 1/15 s positions at 7.5 m/s, starting 11 m before the station nearest (206, −431). Eye height was 2.35 m above rail, looking 9 m ahead and 0.15 m above rail at 68°. This was a short motion check. Sustained frame pacing and signal operation were not evaluated.
