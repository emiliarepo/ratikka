# Ground north of Helsingin yliopisto

Initial investigation, 13 December 2026. The owner reported broken geometry north of the station without a screenshot. Three defects were reproduced. The exact location of the original report is uncertain.

## What changed

- The ground raster records a deep rectangular excavation at the site of the completed 2023 building b878747. At (51, −349) the public link was at +3.61 m beside a +8.92 m building base. Carry the adjacent park and street grades across the plot and both links towards Vuorikatu 22. The repaired sample is +9.60 m. Preserve higher park ground.
- At (88, −143) the lower flight w303856353 cut through the upper pavement. Its covered footprint now excludes pedestrians. Both outer routes and both flights to the station landing remain open. The lower corridor and the stair interior are not simulated.
- Separate Fabianinkatu w339719038 from the exit w1549413247 of Kluuvitunneli w1321510987. Seal the grade changes within the retaining walls and portal. The exit is closed to walking. The east walk passes at x = 174 m. The straightened walls occupy part of the mapped path closer to the ramp.

Inputs are the existing Helsinki terrain and LoD2 cache, the national DEM blend and OSM ways. Helsinki's April 2026 orthoimages were inspected locally for the finished footprint, cover and ramp. No imagery is shipped. Heights are N2000 and local positions are east and south of EPSG:3879 (25497000, 6673000). Profiles, cladding, railing and canopy dimensions are estimates. The exit has a dark closed portal, the glass is opaque, and the court approximates the short mapped step run with a continuous slope. The work does not reconcile all façade seams or the neighbouring private courtyards.

## Local checks

With the continuity compiler including both terminal turns, the full bake passed 689 cells and 1,262 joins. Both line 12 directions passed the headways check at 15 and 60 Hz. At 3 m/s the two links between the buildings failed in both directions at 15 Hz before repair. All 44 checks passed after repair, including repeat checks with polygon collision on the local cells. Walk both ways at 15 and 60 Hz on the following segments.

- Court (33.1, −348.9) to (71.1, −350.5) and (32.9, −356) to (71.9, −357.5).
- Park perimeter via (32.9, −356), (31.7, −392.6), (70.1, −393.3) and (71.9, −357.5).
- Both station stairs at local u = −3.86 and +4.75 from v = −2 to +13. Continue either side of the cover from (83.5, −150) to (84, −128) and (92, −150) to (94, −127).
- Fabianinkatu (164, −299) to (165, −267) and (174, −306) to (175, −260). Attempts to enter the closed stair and vehicle ramp should stop.

The unchanged crossfall audit measured 35.69% then 7.99% on the street and 28.63% then 11.67% on the ramp. The worst lateral probes now land inside the west retaining wall at x = 166.06 and 166.52. Rechecking both ways at ±1.05 m from their centrelines measured 0.99% and 0.42% respectively. The broader audit remains a useful warning about differences between road widths and clear space.

Repeat GPU views with the stage camera at 1440 × 900, 68° vertical field, summer clouds and hour 16.

| View | Eye x, y, z | Aim x, y, z |
| --- | --- | --- |
| West court | 30, 12.17, −349 | 60, 9, −350 |
| Reverse court | 71, 10.29, −350 | 33, 9, −349 |
| Park edge | 31, 11.88, −393 | 33, 9, −350 |
| Stair cover | 88, 13.43, −126 | 88, 11.93, −155 |
| Street | 164, 7.02, −300 | 164, 5.52, −266 |
| East walk | 174, 8.98, −265 | 173, 7.48, −302 |
