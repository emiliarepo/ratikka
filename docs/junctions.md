# Ground road continuity audit

Local investigation on 777831f. The owner reported missing crossroads and half roads. Acceptance for this diagnostic is a repeatable comparison of source arms, cross sections and compiled surfaces, with stable IDs and a small set of inspectable failures. Nothing here changes the public edition.

From the project root with the repository Python environment and acquired Helsinki PBF, run

```sh
.venv/bin/python -m pytest -q tests/test_junctions.py
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 .venv/bin/python qa/junctions.py web/city --traffic .local/traffic/traffic.rc
```

The optional flags are `--pbf .local/sources/osm/Helsinki.osm.pbf`, `--traffic FILE` and `--out .local/junctions`. The console gives counts and a short list. The output directory receives `audit.json` with full observations, ranked grade sites in `shortlist` and non-service splits with anchors in `reviewSplits`. Use the source way or node number to look up a site. Coordinates are local east and south metres. Add x to 25497000 and subtract z from 6673000 for EPSG:3879. Heights are N2000 metres.

## What was measured

The local run covered 11,462 OSM ways and 540,242 usable cross sections out of 564,210. It found 7,084 source nodes with three or more incident directions, including 4,428 road-only candidates. Counts include short arms and partially clipped ways. The input hashes in the JSON cover the original PBF and, separately, city.json, paths.rc and compressed tiles in manifest order. The inspected city starts with `51726bde8701`. The traffic file starts its city hash with `8e9732dc8374` despite matching PBF `46686832838e`. Its turns were excluded. For matching builds the audit records modes per way and directed way pairs at shared nodes from the retained graph. Traffic selection and turn restrictions mean that a missing movement alone proves nothing about pavement.

## Ranked local checks

1. **Reposalmentie at Laajasalontie**, 10.2 m from line 12. At [node 8790243627](https://www.openstreetmap.org/node/8790243627) (5815.260, −925.155), the western approach [1158815079](https://www.openstreetmap.org/way/1158815079) is a two-lane asphalt tertiary road. From the node towards the west, the first two probes hit setts, the next four hit meadow and the remaining five hit asphalt. Its component is separate from 1171050078, 1204014481 and 1217137527. Check the planned carriageway alignment before filling this strip. A parallel road may have moved.
2. **Svanströmintie at Renvallinkuja**, 53.6 m from line 12. At [node 30562545](https://www.openstreetmap.org/node/30562545) (5546.152, −550.402), the western [1005546551](https://www.openstreetmap.org/way/1005546551) crosses meadow around (5541.86, −552.07) between asphalt samples. The eastern 210066055 and southern 288525382 remain joined. All three are mapped residential asphalt. Check for a narrow seam across the western throat.
3. **Fabianinkatu**, 36.3 m from line 12. On [339719038](https://www.openstreetmap.org/way/339719038) at (164.788, −276.328), the three roadsetts probes read 5.324, 4.660 and 4.291 m. That is 36.9% across 2.8 m. The adjacent concrete carriageway 1549413247 also slopes severely. Inspect the separation of levels before smoothing.
4. **Hallituskatu**, near [node 74764327](https://www.openstreetmap.org/node/74764327). Asphalt on [75625515](https://www.openstreetmap.org/way/75625515) rises from 7.153 m at (592.704, −21.860) to 7.626 m at (593.690, −21.920), a 47.8% grade. Check in both directions. This is 534 m from line 12.

For a repair, rerun on the rebuilt city. Check that the named approaches connect over road material at the intended alignment and grade, that the two height profiles no longer trigger, and that no separate levels were joined. A moved or excluded source way can also remove an alert. Check the coordinates again in that case.

## Interpretation and limits

- Only shared PBF node IDs create junctions. Through ways contribute both arms. Exclude bridges, tunnels, covered, indoor, construction, area and nonzero layer or level ways. Mask compiled crossings, bridges and platforms. Missing cells break runs. Separate decks and grade changes across way boundaries need independent checks.
- At each road junction, look for road material within 2 m of each arm anchor up to 10 m along its source way. Skip arms shorter than 4 m and windows with masks or missing cells. Require at least three eligible anchors. Flood a 28 m square at 0.5 m pitch with diagonal links, allowing pavement, cycle, track and curb surfaces as possible connectors. Recheck apparent splits at 0.2 m. The 71 local splits and 148 missing-anchor reports include driveways, short source fragments, intentional closures and shifted plans. Component numbers are local. Each profile is 11 material probes on the chord from node to anchor. Connectivity here does not guarantee a legal turn, vehicle width or a level surface.
- Sample individual ways at up to 1 m spacing with lateral offsets of ±1.4 m, ±1 m on service roads and ±0.6 m on cycleways or bicycle-accessible paths. Use the tile's padded material raster and triangular centimetre height lattice. Flag absolute longitudinal grade over 22%, crossfall over 15% for three consecutive sections, all three probes off suitable material for about 3 m, or bare ground opposite road material for about 6 m. A gap within 7 m along the way of a shared junction gets a junction label. Link roads and path ends use the same checks. A source dead end by itself is expected.
- Only extreme paved grade observations on unrestricted non-service road candidates reach the automatic shortlist, ordered by proximity to either line 12 trace and separated by over 50 m. The stronger thresholds are 40% along or 25% across with four consecutive crossfall alerts. The rest are review leads. In particular, adjacent asphalt west or east of shifted Laajasalontie ways can explain long apparent half roads. The audit cannot establish which plan is current or prove a missing road from a material label alone.

## Network continuity backlog

The [packed lane screen](packed-lanes.md) provides a complementary source-free check of retained walking paths and road lanes, including tile seams. It cannot replace this OSM-based audit of missing source links.

Extend [the junction checker](../qa/junctions.py) and [street grade scan](../qa/streetlevels.py) to find roads, footpaths and cycleways that stop abruptly. The previous scan skips many decks and ramps. A connected centreline can also run across a visible hole in the finished pavement.

1. **Check both representations.** Compare expected links from the source network and authored edits with the actual packed surfaces. Follow each usable strip across tile boundaries, junctions, crossings, ramps, quays and bridge landings. Inspect its width as well as its centre. Flag missing material, height steps, blocked passage and isolated fragments separately. Check the visible surface even when a pedestrian can walk across the gap.
2. **Respect the level and the mode.** Match the intended elevation and direction. Keep an underpass separate from the street above. Accept legitimate transitions such as a cycle crossing with a different colour. Distinguish intentional ends, stairs, gates, driveways, construction and incomplete boundary data from confirmed breaks. Require review before connecting anything.
3. **Make each finding reproducible.** Save a stable ID, mode, affected services and nearest stop, tile and neighbours, local coordinates and height, source or authored IDs, measured gap and width, camera and build hashes. Rank broken boarding access and impassable links first, then visible gaps on tram approaches. Group duplicate reports for a shared street. Keep a machine-readable list and a map with jump-to-view positions.
4. **Prove the checks work.** Start on eastern line 12. Recreate the [Kumpulanpuro cycleway gap](vallila.md#kumpulanpuro-approaches) as a failing fixture and verify the repaired crossing passes. Inspect the [Olympia](olympiaranta.md) landing and the [two off-route leads](issues.md#footway-checks-away-from-the-tram) before labelling them. Include a severed pavement across two tiles, a road that narrows to a sliver, a valid dead end and two overlapping streets at different heights.
5. **Catch regressions.** Run affected tiles and their neighbours after edits, then the whole playable city before release. Compare to the last reviewed report. Fail on regressions in confirmed fixtures and surface new candidates for inspection. Retest repaired locations in motion and on foot.

### Abrupt endings to test

Add failing fixtures for a road surface cut short despite connected lane data, a pavement ending in grass before a zebra, a cycle strip truncated at a bridge or tile seam, a missing kerb ramp, a stranded traffic island and a junction where only a thin triangle connects two otherwise full-width surfaces. Check both approaches and include kerbs, verges and markings. Measure unsupported length, usable width and height change. Keep a legal cul-de-sac, a dropped kerb, an intended material change and a path under a bridge as passing controls. Report missing source coverage explicitly.

### A city we can keep editing

Over time more of Helsinki may be built by hand. Keep each replacement in versioned source with a stable identity, geometry, elevations, material, access and connections to neighbouring features. Record which earlier features it replaces, which inputs it still depends on and how to rebuild it. Preserve provenance and attribution for retained and derived data. Support entirely original streets without upstream IDs. Run the same continuity checks on imported, edited and original geometry. A fresh [city rebuild](rebuilding.md) must preserve the edits without resurrecting duplicate surfaces.
