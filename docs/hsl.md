# HSL tram data

## Source and rights

[HSL open data (Finnish)](https://www.hsl.fi/hsl/avoin-data) publishes the
[daily GTFS ZIP](https://infopalvelut.storage.hsldev.com/gtfs/hsl.zip).
Credit the source and release date and indicate modifications. Suggested credit
for this snapshot is **© HSL 2026-12-12, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**.
RATIKKA selected tram services, projected and cleaned shapes, matched platforms
and expanded the timetable. Keep the source and licence links with redistributed
data. This extraction uses only the GTFS archive. No journey planner map data,
reference assets, logos or live vehicle positions are included.

Downloaded 2026-12-13 18:21 UTC, 92,122,659 bytes. Feed version
`2026-12-12 07:31:10` covers 2026-12-11 through 2027-02-08.
SHA-256 hashes for the local snapshot follow.

| File | SHA-256 |
| --- | --- |
| hsl.zip | e725e9436bfc63df5a8569547e3b11f1f9e74d56e30d052440d10a847cf14ac7 |
| lines.json | 76cf9494f450607999d58ab7179ab77e4e6e96307dbbc54eb47dd1c1296c3fb2 |
| schedule.json | c2f3aba423341eb1086383c79cf1133fdac77d74209d30f203f61ad86d02c2b7 |

## Run from the repository root

Use Python 3.11+ with numpy, pyproj and requests. Files stay under
`.local/sources/hsl/`. The converter downloads on cache miss. Use `--refresh`
to replace the archive with HSL's latest release. Without `--week` it selects
the first complete Monday–Sunday week. Rebuilding this specific week requires
an archive covering it. The live link rolls forward.

```sh
.venv/bin/python sources/hsl/convert.py --week 2026-12-14
.venv/bin/python -B -m unittest discover -s sources/hsl
shasum -a 256 .local/sources/hsl/{hsl.zip,lines.json,schedule.json}
```

The integration test runs when schedule.json exists. Its network and terminal
expectations describe this snapshot and may need revision after service changes.
The streaming reader assumes HSL's trip_id-first, one-record-per-line stop_times.

## Interface

Both UTF-8 JSON files include `source`, archive `sha256`, GTFS `feed` metadata,
`week` (Monday ISO date) and `timezone` (Europe/Helsinki).

* `lines.json` has `crs` and `routes`. Keys are `<line>-<direction_id>`.
  For each scheduled tram route (types 0 and 900) and direction, take the
  most frequent combination of shape and ordered platform IDs, counting
  actual service dates. Ties prefer more stops then lexical order. There
  are 53 representatives, including both directions of 1–13 and 15.
  Lettered services include short turns and depot trips. Some run only one way.
* Each route carries string `line`, `route_id`, `shape_id`, integer `direction`,
  sample `headsign` and `headsign_sv`, `color` (null, HSL supplies no route_color),
  `spikes_removed`, `length` in metres, `points` and ordered `stops`.
  Points are [easting, northing] in EPSG:3879 metres, including the zone prefix.
* Stops contain GTFS `id`, public `code`, `platform` (empty if absent), Finnish
  `name`, Swedish `name_sv`, projected platform `x` and `y`, distance `s` along
  points and lateral or endpoint error `offset`, all distances in metres.
  Interpolate points at s for the vehicle. Platforms can lie beside the track.
  Translations use GTFS field values. Eteläranta, Vihdintie and Kalevankatu use
  matching street translations from stop_desc where stop_name lacks Swedish.
* `schedule.json.routes[key]` is a chronological list of runs. Each has
  `date` (ISO service day), `trip_id`, `arrivals` and `departures` in integer
  seconds from local service midnight, indexed like the matching stops.
  Apply calendar_dates additions/removals to calendar before expanding.
  Times can exceed 24 hours. The week of 14–20 December 2026 has 21,085 runs
  from 03:57 to 29:47 across service days. Intermediate times may be estimates.
  Identify runs by date and trip_id together.
* Resolve geometry in `lines.json.routes` or, for 86 additional patterns
  suffixed `~1`, `~2`, etc., in `schedule.json.variants` with the same schema.
  Preserve these suffixes when matching stops. Pattern ranks can change by week.

## Line 12 and geometry checks

[HSL's Finnish FAQ](https://www.hsl.fi/hsl/kruunusillat/kysymyksia-ja-vastauksia)
dates the opening of 11 and 12 to 7 November 2026.
[HSL's Kruunusillat page](https://www.hsl.fi/kruunusillat) describes initial
service to Rautatientori during the 2027 metro works and a later move to
Hakaniemi when Kaivokatu and Kaisaniemenkatu works begin. Refresh the feed
before assuming future termini. The current archive contains both directions.

| Key | From → to | Shape | Metres | Stops | Runs |
| --- | --- | --- | ---: | ---: | ---: |
| 12-0 | Rautatientori → Yliskylän keskusta | 1012_20261102_1 | 7596.237 | 13 | 823 |
| 12-1 | Yliskylän keskusta → Rautatientori | 1012_20261102_2 | 7554.327 | 12 | 868 |
| 12-0~1 | Päärautatieasema → Yliskylän keskusta | 1012 6_20261102_1 | 7780.276 | 13 | 45 |

Outbound headsign is Laajasalo (Degerö). Only outbound serves Kaisaniemenkatu.
Both directions traverse Hakaniemi, Nihti, Korkeasaari and Kruunuvuori in
opposite order. The outbound Rautatientori platform lies 23.089 m from the
shape start. Neither direction needed spike removal. The longest segments
are 389 m outbound and 299 m inbound. Sparse vertices on straights are normal.

Sort vertices by sequence, omit adjacent duplicates and drop the first apex
of short (<30 m) backward steps between two forward segments. This removes
three reversals on 15-1 (about 9, 0.2 and 27 m) and one each on 2-0, 7-1,
4H-0, 10H-0 and H-1. Retain the source ZIP for exact original vertices.
Match stops jointly by minimum squared offset among strictly increasing
projections within 30 m of each stop's best error. All 139 patterns had
ordered matches under 30 m, no zero-length steps, no step over 500 m and no
remaining heading change over 93°. Opposing numeric routes' corresponding
ends are within 104 m. Paths can differ substantially at loops and one-way
streets (up to 309 m between line 2 shapes by discrete Hausdorff distance).
These checks cover GTFS continuity and direction only. They do not establish
physical rail alignment, switches, driving clearance or real-time operation.
