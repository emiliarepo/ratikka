# Pavement at crossing ends

The [retained lane check](packed-lanes.md) cannot see most ends or streets without pedestrian traffic. To find approaches where pavement disappears before a crossing, run from the project root with the expanded city and corresponding source cache.

```sh
export RATIKKA_LINES=12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15
nice -n 12 .venv/bin/python -m pytest -q tests/test_crossing_paths.py tests/test_packed_lanes.py
nice -n 12 .venv/bin/python -m qa.crossing_paths web/city --streets > .local/crossing-paths.json
```

The default PBF is `.local/sources/extent/osm/Helsinki.osm.pbf`. Use `--pbf FILE` for another extract. Optional `--streets` reads the active compiler profile's normalized street inventory. Check the source and build hashes before comparing runs. The packed digest covers compressed paths.rc then every compressed tile in sorted manifest key order. Missing listed tiles abort the run. A partial manifest, missing neighbours or an incomplete PBF cannot establish citywide coverage.

## What counts

Each OSM footway or cycleway crossing end must share a node ID with a non-crossing footway, pedestrian way, path or cycleway. Follow every outgoing arm, including both halves of a through path. IDs record the crossing way, first (0) or last (-1) end, shared node, path way and adjacent node. A crossing with two paths can report the same gap twice. Keep the arms separate for regression checks. An end without such a link may be a refuge, a deliberate end or incomplete source data.

Probe at 25 cm intervals into the crossing for up to half its length or 4 m, then out along the connected arm for up to 8 m. A surface lead needs a paved approach tag, four consecutive centre samples outside the [accepted ground materials](../qa/packed_lanes.py), and no blocked centre samples. Length estimates count samples times 25 cm. Negative offsets lie inside the crossing. A bracketed run has accepted material on both sides. A bare metre across means both additional probes 50 cm either side also miss at every station in the run. This samples three lines and cannot establish the exact width. Coordinates are local X, N2000 terrain height and local Z in metres.

Keep elevated, covered or underground ways, packed deck and platform overlaps, and steps over 18 cm per sample unjudged. Other ways use ground level as a hypothesis. There is no independent height survey here. Static occupancy is separate from material. The checker cannot certify walkability, kerb accessibility, obstructions above ground, authored overlays, or an exact way match for a packed path within 40 cm horizontally of the gap midpoint. Zebra IDs indicate packed markings anywhere on the same crossing way. They do not prove the nearest bar touches the approach. OSM node access restrictions and barriers need separate review. A successful command means the scan completed. The synthetic tests gate the known failures and controls.

## Local expanded 1.4 F city

The manifest starts `56fc76f04044`, packed digest `5f8463b553b8`, PBF `46686832838e` and YLRE file `9bd18a207dc8`. All 3,632 cells were read. Of 10,304 source crossing ends, 1,230 lacked a non-crossing path connection. The remaining 9,074 yielded 17,432 directed approaches.

| Scope by shared node | All arms | Clear | Surface leads | Gap runs | Runs near a packed path |
| --- | ---: | ---: | ---: | ---: | ---: |
| Whole city | 17,432 | 14,737 | 227 | 241 | 79 |
| Over 100 m from every route | 11,293 | 10,043 | 131 | 144 | 28 |
| Within 100 m of line 12 | 608 | 358 | 49 | 50 | 32 |
| Packed zebra on same way | 13,902 | 12,400 | 157 | 167 | 50 |

The overlapping subsets use both route directions. Other citywide outcomes were 1,248 excluded by source tags, 610 unconfirmed finishes, 377 unknown levels, 185 blocked, 27 unknown grades, 20 outside coverage and one short arm. The 241 runs have 220 distinct sampled midpoints. Twelve runs were both bracketed and bare across all three probes.

- Near line 12, crossing w1220602270 meets w1218305269 at n5281717038. The 5.25 m sampled gap around (4393.78, 3.50, 136.58) has a nearby lane 153095730 owned by 23_0 and a packed zebra n4413017173 on the crossing. Inventory s325105 records forest. The gap reaches the sample limit.
- Away from routes, w240103861 meets through path w1217622683 at n2405575221. Both arms report the same 2 m bracketed gap around (-4101.14, 14.86, -5614.76). Inventory s20860 records lawn.
- At 240 of 241 gap midpoint texel centres, at least one municipal polygon maps to non-paved cover. The remaining 1.5 m run near (1707.24, 3.74, -992.87) over s650076 has pavement on at least one side at some stations. Review that isolated mismatch separately.

These are source disagreements and review leads. The retained pedestrian lanes also derive from OSM. They supply no independent reason to replace surveyed greenery, tree grates or rock. No compiler or public city change was made.
