# Line 12 level crossings

Local implementation against 91836b3, pending integration and publication. The owner reported trackbed covering Laajasalo crossings. Acceptance requires a continuous walking or cycling surface across both tracks, visible railheads, unchanged road access and no new surface at a grade separation.

## Evidence and precedence

The municipal inventory assigns many separate tram crossing polygons and the neighbouring bed the same class (`Ajorata, muu`). At Korkeasaari both the material raster and the edge scan also overwrote every crossing between two fixed eastings with grass. The actual grass-paver polygon s650148 starts around x = 2125 m.

Use YLRE edges for a dedicated asphalt strip when a transverse OSM footway or cycleway meets an at-grade physical track inside it. A shared polygon uses the mapped path width or the compiler's existing default, clipped to the polygon, with a municipal walking or cycling approach within 30 cm. The strip takes precedence over generic asphalt and stays below mapped kerbs. Both ends must meet coloured municipal cycle pavement to infer a coloured continuation. This is a material inference. No new zebra markings or geometry above the rails are generated.

Use the surveyed Nurmikivi footprint for grass pavers, remove that area from the fallback bed and retain the planting exclusion. Keep pavement where a road or crossing conflicts with a grass-paver polygon. Bridge, tunnel, nonzero level and layer tags disqualify an inferred crossing. The operating centreline locates the corridor. Only the original physical track can establish grade.

| Site | Evidence | Expected result |
| --- | --- | --- |
| Mieritzinranta | s650146 / w986936387 and s650142 / w1421117687 | Ordinary asphalt cycleway and adjacent service road, then grass farther east |
| Koirasaarentie west | s651382 / w1004402634, coloured s651353 and s651355 | Continuous coloured cycleway next to the footway at s651381 |
| Hopealaakso | s658345 / w546543476 | Asphalt foot crossing between cast slabs |
| Koirasaarentie east | s659909 / w1360294656 | Ordinary asphalt cycleway between stone dividers |
| Hopeakaivoksentie | s658201 / w751160555 | Residential crossing stays asphalt despite the grass-paver record |
| Haakoninlahdenkatu | s575690 / w1136933935 | Shared road junction stays asphalt, including two ambiguous cycle paths lacking distinct approaches |
| Laajasalo underpass | w1447660709 at level −1 beneath bridge w582249961 | No surface transfer between levels |
| Korkeasaari bridge approach | w1571319263 below w1315670054 | Retain separate ground and bridge |

## Reproduce

With local source caches available, run the following from the integrated checkout.

```sh
python3 -m compiler.bake
RATIKKA_POINTWORK_CITY=web/city python3 -m pytest -q -s tests
```

For rail-inclusive renders run this snippet from the same directory. It adds the game's real tracks to the city-only stage harness. The empty timetable only suppresses departure entries.

```python
import sys
sys.path.insert(0, 'qa')
import stage
stage.INIT = stage.INIT.replace('window.hook=()=>{}', """const {createTrack}=await import('./view/track.js')
 const track=createTrack(routes,paths,{next:()=>[]})
 scene.add(track.railLayer,track.stops,track.wireLayer)
 window.hook=ctx=>track.update(eye,ctx)""")
stage.CAMERAS = {k: ([x-4,y+12,z+9],[x,y,z],55,14,'summer','clouds')
                 for k,x,y,z in [('zoo',2087,4.6,-803),('foot',4172,7.43,127),
                                 ('bike',5431,13.4,-582),('west',3716,5.5,65),
                                 ('walk',4108,6.48,95),('road',4024.5,5.3,69.5),
                                 ('green',2126,5,-802),('east',5726,4.5,-621)]}
stage.CAMERAS['westlow']=([3711.1,7.4,77.7],[3717.4,5.45,67.1],61,14,'summer','clouds')
stage.CAMERAS['westback']=([3722.5,7.5,56],[3716,5.45,69],61,14,'summer','clouds')
stage.main()
```

## Local observations

The full scratch bake produced 689 cells, 44 path/strip matches and 23 grass-paver records. The packed tests sample 25 positions along each transect, including the space between tracks. At Mieritzinranta 24 of 25 cycle samples previously read grass and one read road. All 25 now read asphalt cycleway. At the west coloured crossing, Hopealaakso footway and eastern cycleway, all 75 previously read road and all 75 now have their expected path material. Both tested Laajasalo road crossings kept all 50 road samples.

Metal WebGL captures at 1440 × 900 on an M1 Max show four running heads through the strips. The grass boundary now spans the median. Remaining limitations include a small width change where the inferred red strip joins the surveyed bend, muted asphalt contrast in platform shadow and the unchanged raised island at x = 5726, z = −621 where the road inventory provides no separate crossing polygon. The camera also followed each line 12 direction through the west crossing and Mieritzinranta. Each pass sampled 31 positions at 7.5 m/s in 1/15 s steps, beginning 13 m before the nearest route station, with eye height 2.35 m above the track and aim 9 m ahead and 0.15 m above it. This checks low-rate motion samples without measuring real-time frame pacing.

All 36 Python tests passed, including 70 bonded rail ends. Minimum sampled clearance was 23.46 mm at 1 m terrain spacing and 17.16 mm at 2 m. Among decoded tile fields, only ground and edges changed, in 30 cells each. The packed paths file was byte-identical to the local baseline.

## Local source inventory

Helsinki's April 14–17, 2026 orthophotos (© Helsingin kaupunki, kaupunkimittauspalvelut) were used only to inspect crossings, approaches and road access. Shadows and ongoing construction limit finish identification. No imagery enters the build. No new downloads.

| Input under the local source cache | SHA-256 |
| --- | --- |
| helsinki/normalized/streets.geojson | f4325581e4c508dfd3dc70ccf849e62d84c74996bdbc7658bb94a43270acffe5 |
| osm/features.jsonl | 495f0fba026deb2f61b5bf161beff8d008618dbd7b91abdf46957687fac104d8 |
| rails/tracks.geojson | dbf8a30525a22290e990a78c383da09da74a1b939308f62e5ac14c27cacfd48a |
