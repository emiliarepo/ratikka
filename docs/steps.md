# Ground steps near Messukeskus

Local work on the reported hills at the line 2 spawn. The acceptance check is to see distinct stairs at the mapped locations, traverse every tread both ways, preserve other levels and compare the same cab cameras on lines 2 and 12.

The H0614 platform marker is at (−510.15, −3515.73). Both the arriving 2-0 and departing 2-1 cab tests put the tram at (−502.538, 16.055, −3513.975), heading west on the same track. Looking across the road shows a rounded bank. Walk around it to the plaza to see the northern flight. The old terrain carried paving materials over both hills with no tread geometry.

| YLRE and OSM | Location | N2000 ties | Modelled steps |
| --- | --- | --- | --- |
| s42886 and w24284593 | Messuaukio | 16.87–22.51 m | 34 |
| s43303 and w909296456 | Junailijankuja | 17.77–22.89 m | 31 |

Both YLRE polygons describe heated concrete slab stairs. The shorter overlapping s571058 covers only part of the northern run. Using the full footprint stops before the raised walk, whereas the OSM centreline continues into its end wall. Width and orientation come from the long rectangle and uphill way. Elevations come from the nearest packed ground samples at its ends. The 165 mm nominal rise, regular spacing, edge strips and handrails are estimates. Rails are decorative. The client decodes a sparse bed correction and uses the same dimensions for visible treads and walking. Existing deck selection and wall collision still take precedence.

## Repeat the audit

Run `.venv/bin/python -m compiler.steps` against the matching offline city and source cache. It looks for a single directed ground stair way covering most of a rectangular municipal stair, then tests grade, tread proportions, terrain displacement and surface materials. The central build at 1a13025 yielded two reviewed pairs, one existing Kansi flight (s113424) and 41 candidates for inspection. Candidate means a stair-shaped site with a sloping bed. Other authored structures, approach obstacles and the actual number of risers require visual review. Cross-tile footprints, ambiguous directions and partial overlaps are skipped. The audit does not measure citywide recall.

Only reviewed pairs are written. Use `.venv/bin/python -m compiler.steps --apply` to refresh tile `-3_-19` and the audit byte total on the current edition. The base height array stays intact. A second pass produced byte-identical output. A normal bake calls the same attachment function. No full bake is required for this change.

Pinned inputs under the central kaari source root are Helsinki YLRE `helsinki/normalized/streets.geojson` (SHA-256 `9bd18a207dc86bbbe1efaabc158a86e992dd912d036799b4f8c7f0ca418a98f8`) and OpenStreetMap `osm/features.jsonl` (`939109309d010d8e8620cba2bdd2d761f7443e1d41048086f7c0be2a11c354c2`).

## Reproduce the views

Run `npm run prepare`, `.venv/bin/python -m pytest -q tests/test_steps.py` and `.venv/bin/python qa/steps.py`. The latter saves 960 × 540 summer noon views at 57° under `.local/captures/steps`. It advances each direction at H0614 and the H0342 control for 0.2 simulated seconds at 15 and 60 Hz. It walks each flight at 1.5 m/s, both ways at offsets −0.7, 0 and 0.7 m from 35 cm outside each end. All 48 traversals covered every tread. These are fixed simulation steps, not performance measurements.

The northern road-facing bank remains rounded outside the mapped stairs. Looking down the southern flight still shows an abrupt rise toward the raised walk behind the lower landing. The source does not establish a safe cut through that approach. The checks cover the landings and flights only. They do not prove a continuous accessible path from the stop or a clear route under that deck.
