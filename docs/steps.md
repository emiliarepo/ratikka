# Ground stairs across the city

Local work on a clone of the central city. The importer must classify all 41 hills from the previous audit, preserve existing stairs and other levels, and fit treads only where both landings and the full flight have support. Check both directions on foot and repeat the same cab cameras on lines 2 and 12. No full bake or public release here.

## Six newly walkable flights

| YLRE and OSM | Location | Cell | N2000 ties | Modelled steps |
| --- | --- | --- | --- | --- |
| s234304 and w725901855 | Hesperianpuisto | -5_-8 | 1.51–2.74 m | 7 |
| s198571 and w28999429 | Hakasalmenpuisto | -5_-5 | 11.69–13.48 m | 11 |
| s172586 and w33050911 | Alppipuisto | -3_-13 | 22.81–24.35 m | 9 |
| s490200 and w24661769 | Tokoinranta | -2_-7 | 11.92–14.94 m | 18 |
| s342965 and w44581922 | Hämeentie | 5_-19 | 7.94–10.47 m | 15 |
| s408786 and w40608537 | Arabianmäki | 8_-23 | 7.59–9.31 m | 10 |

The same rule applies away from tracks. Tokoinranta uses the coarse material grid, one pixel per metre. The other five use three pixels per metre.

## Existing Messukeskus flights

The H0614 platform marker is at (−510.15, −3515.73). Both the arriving 2-0 and departing 2-1 cab tests put the tram at (−502.538, 16.055, −3513.975), heading west on the same track. Looking across the road shows a rounded bank. Walk around it to the plaza to see the northern flight. The old terrain carried paving materials over both hills with no tread geometry.

| YLRE and OSM | Location | N2000 ties | Modelled steps |
| --- | --- | --- | --- |
| s42886 and w24284593 | Messuaukio | 16.87–22.51 m | 34 |
| s43303 and w909296456 | Junailijankuja | 17.77–22.89 m | 31 |

Both YLRE polygons describe heated concrete slab stairs. The shorter overlapping s571058 covers only part of the northern run. Using the full footprint stops before the raised walk, whereas the OSM centreline continues into its end wall. Width and orientation come from the long rectangle and uphill way. Elevations come from the nearest packed ground samples at its ends. The 165 mm nominal rise, regular spacing, edge strips and handrails are estimates. Rails are decorative. The client decodes a sparse bed correction and uses the same dimensions for visible treads and walking. Existing deck selection and wall collision still take precedence.

## Repeat the audit

Run `python -m compiler.steps` with the matching city and sources. It reports the cell, both source IDs, decision, reason and local midpoint in metres. The audit now shows all 74 directed rectangular matches in loaded cells. The old audit omitted 30 early rejections. Of the original 44, two retain their reviewed profiles, one already belongs to Kansi (s113424), six pass automatic fitting and 35 still need inspection. The inventory excludes ambiguous ways, partial footprints and cell seams. It cannot measure citywide recall.

`python -m compiler.steps --apply` refreshes candidate tiles and the audit byte total. The sparse bed never edits the original height grid. Repeating the command produced identical tile and audit hashes. The ordinary tile writer works from source data and packed collisions before paths.rc exists. The offline audit also intersects existing crossing treads and checks that both writers agree before replacing a tile.

Applying a refresh also scans previously packed tiles for existing stairs. Removing the last matching survey from a tile removes the walking surface and the bed together. A dry run leaves every tile untouched.

### How a flight qualifies

A single public OSM stair way must point uphill along a rectangular YLRE stair. Check material pixels in all four terrain squares around every changed vertex, including all six incident triangles. This deliberately includes two extra half squares. A street, crossing, railway, platform, quay, cycleway or water there stops the fit. Check nearby levels, walls, entrances, barriers, paths, vegetation and props before accepting the two 60 cm level ends. A connecting path can meet an end but cannot pass through the middle. Preserve nearby paving outside the stair margin. Reject duplicate sources and shared bed samples.

New sections allow at most 75 cm of grade correction. Test the mapped width first, then leave 15 or 30 cm on each side for stair cheeks. Sample across each tread and landing at up to 5 cm lateral spacing and 13 positions along its depth. The packed terrain must sit 5–490 mm below the top of the 500 mm slab, with less than 300 mm at landings. These are conservative modelling limits and sampled checks. No survey establishes the exact count or construction.

### Remaining 35 from the original audit

The table gives the first failed check. Look up the YLRE ID in the command output for the OSM way and coordinates.

| Check before editing | YLRE stairs |
| --- | --- |
| Protected surface touches the proposed terrain edit | s504476, s446144, s162717, s502352, s500258, s413260, s61938, s566332, s174214, s190249, s415333, s163084, s405053, s185140, s48526 |
| Vegetation in the approach or flight | s310784, s401165, s173143, s163493, s174212, s174160 |
| Ground cuts through a slab or leaves too large a gap | s411509, s411510, s198570, s45678 |
| Excessive terrain correction | s55819 |
| Wall or mapped barrier | s44630, s159749, s407814, s341913 |
| Lamp clearance | s172912, s74316 |
| Paved path crosses the flight | s174217, s403256 |
| Street or cycleway | s403466 |

At the eastern sites, check the mapped rope w1513587578 at s341913 and lamp n2333047202 at s74316 before narrowing either approach.

Pinned inputs under the central kaari source root are Helsinki YLRE `helsinki/normalized/streets.geojson` (SHA-256 `9bd18a207dc86bbbe1efaabc158a86e992dd912d036799b4f8c7f0ca418a98f8`) and OpenStreetMap `osm/features.jsonl` (`939109309d010d8e8620cba2bdd2d761f7443e1d41048086f7c0be2a11c354c2`).

## Reproduce the views

Run `npm run prepare`, `python -m pytest -q tests/test_steps.py`, `node --test tests/steps.test.mjs` and `python qa/steps.py` after applying the fit. Mesh raycasts matched all 135 tread centres and 12 new landings. The browser saved 960 × 540 summer noon views at 57° under `.local/captures/steps`. At low and high quality it advanced both H0614 and H0342 directions for 0.2 simulated seconds at 15 and 60 Hz. The walking cameras start 85 cm outside each end. Movement probes start 35 cm beyond each landing and move at 1.5 m/s along the centre and two side lanes up to 70 cm from centre. All 192 traversals visited every tread. These are simulation steps, not GPU timings.

The close views show all six new flights clearly. The grey finish is uniform even at stone and asphalt sites. At Tokoinranta the top rail ends against the sky when climbing and the park path below appears steep when descending. Rails remain decorative. The tests cover the immediate approaches and leave longer walking connections unverified.

The northern road-facing bank remains rounded outside the mapped stairs. Looking down the southern flight still shows an abrupt rise toward the raised walk behind the lower landing. The source does not establish a safe cut through that approach. The checks cover the landings and flights only. They do not prove a continuous accessible path from the stop or a clear route under that deck.
