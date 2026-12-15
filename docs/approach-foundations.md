# Support away from entrance paths

Local replay on the final 1.4 city, 15 December 2026. A footway ending at an entrance could veto every wall of a closed surveyed slab. On the 3,632 installed tiles, 514 otherwise plausible measured candidates above 5 cm encountered a protected registry footprint. On 205 of those the only nearby highway class was footway. This was the largest single access pattern. The screen includes real circulation and ambiguous buildings.

At Yliskyläntie 2 (b750450, 30_-7), the north wall at (5895, −1253.6251) floated 109 cm over grass. On the opposite side, w1465174889 ends at a registry recess. The measured floor spans the recess and overlaps the last 2.29 m of path. Keep that whole side untouched. Four panels lower the worst measured gap to 4.99 cm. The original slab still spans the recess.

## Compiler rule

The existing building fit runs before shared wall consolidation and skyline packing. For a positive gap, distinguish an exterior footway ending within 65 cm of the registry from a through route. Permit up to 35 cm of registry overlap for survey differences. Keep the existing bridge, tunnel, railway, entrance and gate vetoes. Reject covered, area, nonzero-level and closed paths. Check the measured slab independently. Allow a recessed endpoint only when the path enters the measured floor once, ends inside within 3 m of that crossing, and the wall spans a registry recess with both ends on the registered boundary within 35 cm. The 3 m cap limits this exception to a shallow entrance bay.

Apply the full [partial footprint checks](stock-foundations.md). Skip every wall within 1.9 m of the approach, using the same clearance as the track and platform check. Keep every edge more than 65 cm from retaining walls, mapped parking and parking entrances. Keep the [slab tests](slab-rim.md), including the exclusions beside soffits, plus the 1.65 m maximum gap, 3.6 m burial limit and collision checks. Only append vertical faces. No wall, door, floor, grade or window datum moves.

## Repeat

Use the matching extended source cache and a built client. Set RATIKKA_GEODATA to the directory containing the extent manifest, Helsinki and OSM inputs if it is outside the default cache. Choose a fresh clone destination.

```sh
export RATIKKA_LINES=12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15
nice -n 12 .venv/bin/python -m pytest -q tests/test_{approach_foundations,perustus,stock_foundations,slab_rim,saari_base}.py
nice -n 12 .venv/bin/python qa/approach_foundations.py .local/approaches.json --clone .local/repaired
nice -n 12 .venv/bin/python qa/approach_views.py .local/approaches.json
nice -n 12 .venv/bin/python -m qa.mesh_audit .local/repaired
```

The optional clone replaces only the changed triangle strings in tile and horizon files. It retains the original build statistics and visual cuts. Use it for QA only. As in the [stock replay](stock-foundations.md), the source layers omit generated crossings, bridge decks, platforms and route-specific adjustments. Production can veto additional repairs.

## Local results

Manifest SHA-256 56fc76f040446547b3fc99fb39cffca836837dd51b2a82bc51dbaa874e9517c8. Repeated fits produced identical results for 179 panels on 111 buildings in 89 tiles. Walking outlines, metadata and original triangles compared equal. Every new foot reached at least 7.99 cm below ground at all rendered terrain breaks. Panels on 24 buildings extended outside the owner tile. All 324 available neighbouring borders agreed.

Of 86 changed buildings with a rendered maximum above 5 cm, 45 now meet tolerance, 11 improved and 30 retain the same maximum elsewhere. No new or worse candidate appeared. Of the 45, 27 had their original maximum over 192 m from every route and 11 received a panel outside the owner tile. The replay leaves Isosaarentie 8 (77.95 cm, severe uphill burial) and the residual Koirasaarentie 43 finding (167.23 cm elsewhere on the slab) unchanged. Koirasaarentie 49 and Kultaveneenkatu 2 were already below the candidate threshold in this pack.

The first replay placed one face across a parking polygon at Itälahdenkatu 21 and another 16.6 cm from a retaining wall on tile `2_-10`. Checking each edge against those uses removed three panels in total. The closest remaining protected feature was 97.45 cm from an edge. A separate test encloses the downhill edge in a parking area. The OSM loader keeps outlines as closed lines, so the check queries candidate bounds, then measures against the filled parking area. The same test encloses the entire building to catch searches that see only a nearby boundary. All 179 panels in the replay were unchanged by this correction.

The clone passed the whole-city mesh check for 1,256,312 effective faces, including skyline agreement and shared-face coverage. The audit still reports 433 float32 cut fragments collapsing over 0.067 m². This repair appends whole panels and preserves existing cuts.

The eight [matched cameras](../qa/approach_views.py) ran at 960 × 600 in headless Chromium WebGL 2 for a third of a second at both 15 and 60 Hz. Both Yliskyläntie 2 hillside views show the base meeting the grass. The entrance view had zero pixels differing by more than 10 in any RGB channel. The paved path still ends against the wall beside the generated door. At Topeliuksenkatu 29 (b744982, −9_-10), stone fills a 77 cm opening over a sharp hollow. The hollow remains. The Isosaarentie meadow, Koirasaarentie west approach, outbound Yliskylä cab and inbound saloon controls differed by 4–55 pixels each at that threshold. These were stationary checks.
