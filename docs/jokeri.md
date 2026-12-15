# Line 15 horizontal profile

The local compiler can load both full X54 patterns without changing the default city.
This work covers track positions, calls and scheduled times. Heights, limits, terrain,
stock clearance, tile rendering and host integration remain open.

Use the [HSL snapshot](hsl.md) and [matched rails](rails.md) in `.local/sources`.
The loader reads `hsl/schedule.json`, `rails/routes.json`, `rails/network.json`
and `osm/Helsinki.osm.pbf`. The central OSM feature clip misses most of this line.
The loader scans the original PBF with pyosmium and projects platform ways with pyproj.
It checks the PBF digest and the source hashes recorded by the converters.
The [module](../compiler/jokeri.py) pins both SHA-256 values.
Credit © HSL 2026-12-12 (CC BY 4.0) and [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL).

Run from the repository root with the Python requirements installed.

```sh
python3 -m pytest -q tests/test_jokeri.py
python3 -c 'from compiler.jokeri import load; p = load(); print(p.bounds); print(p.issues)'
```

## Passenger service

`load()` returns a profile with `routes` keyed by HSL direction, `schedule` in the
host's original GTFS service-day seconds and `week` set to 2026-12-14.
Keep values beyond midnight. The latest arrival is 95,280 seconds.
The host interpolates between the supplied calls.

| Key | Shape | From | To | Calls | Trips |
| --- | --- | --- | --- | ---: | ---: |
| 15-1 | 2015_20250113_2 | Keilaniemi E0776 | Itäkeskus H0710 | 34 | 926 |
| 15-0 | 2015_20250113_1 | Itäkeskus H0711 | Keilaniemi E0777 | 34 | 914 |

The 12 trips in `15-0~1` start at Kauppamyllyntie. They remain in the source
schedule only. The profile includes no H, N, depot or metro services.

## Tile coverage and boarding

The 281 distinct OSM ways used by the matched paths, terminal extensions and
crossovers span E 25489296.480–25504155.733 and N 6673789.783–6680154.553
in EPSG:3879. The fitted local bounds are (-7703.507, -7154.534, 7155.733, -789.783).
Cover 192 m tiles x −41 through 37 and z −38 through −5 before scenery margins.
The match diagnostics list 11 bridge ways eastbound and 10 westbound.
Check tunnel ways 687747591, 1024235127, 1302561872 and 1302716943 eastbound,
and 687747594, 1024235126, 1303165995 and 1303165996 westbound.
OSM coordinates are map evidence. No railhead survey or N2000 levels were applied.

`platforms[code]` gives OSM way IDs, projected boarding span, area divided by span
as equivalent width, midpoint offset from the call and median rail-centre distance
to boarding-face vertices (`gap`). All distances are metres. The span uses near-side
segments whose along-track projection exceeds 95% of their length.
Keilaniemi boards on the left. The other mapped calls board on the right.

`issues[code]` gives the way, tile and reason for 27 checks. At Huopalahti,
w1210239828 and w140593845 are open lines under the railway. Keep the HSL
positions for H0744 and H0745 and leave their widths unresolved. The 66 closed
platforms include 23 with vertex distances outside the 1.1–2.1 m review band,
the short H0740 face and the buffer constraint at H0711. Review these thresholds
against the rendered tram before release.

## Turnback integration

Fit each Alignment's `h`, call `finish()`, and replace the inherited line 12
limits before export. Call `profile.turns()` after fitting heights. It returns
two reversing links with sampled XYZ points and interpolated crossover heights.
These are candidate X54 movements inferred from mapped switches. GTFS supplies
no switch instructions.

* At Keilaniemi extend on w1040008077 and w1040008078. Approach w1229132160
  in reverse OSM order. Search 200 m on both tracks and follow the outgoing
  curve back to the berth. The host's 90 m search and straight chord miss it.
* At Itäkeskus extend on w1044495837 and w1044495838. Use w1139600001.
  H0711 needs 20 m behind the origin. The host's 24 m minimum would put the
  outer door beyond the measured face. Keep the incoming passenger call ID
  when the duty borrows the outgoing berth and reverses the boarding side.
