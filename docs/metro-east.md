# Ruoholahti to Sörnäinen

Local data study, 15 December 2026. Run `.venv/bin/python -m compiler.metro --east` with the prepared city and the OSM and HSL inputs pinned by [central.json](../sources/metro/central.json). The independent version 1 pack goes to `.local/metro-east/metro.rc`. The default and `--extended` commands still produce three and five stations. Nothing installs this pack.

Build all three options and run `.venv/bin/python -m pytest -q tests/test_metro.py tests/test_metro_extension.py tests/test_metro_east.py`. Check for missing-fixture skips. The local six-stop gzip was 168,696 bytes with SHA-256 `4e1302686085dd53f5d6656300a2f64392fe6fb17bb428366f8282ecbda91f05`.

## Service and geometry

HSL parent 1000106 is Sörnäinen / Sörnäs. Both M1 and M2 relations already include the new berths on the final tunnel ways. The week starting 14 December has 1,919 dated through trips each way. The pack retains the published minute times including equal arrival and departure stamps.

| Direction | Platform way | HSL code and ID | Distance from Hakaniemi | 60 s legs | 120 s legs |
| --- | --- | --- | ---: | ---: | ---: |
| East | 560321916 | H0025 / 1121601 | 912.441 m | 1,258 | 661 |
| West | 35744429 | H0024 / 1121602 | 910.379 m | 503 | 1,416 |

**The 60 s legs are 16 s short.** At 70 km/h and 1.2 m/s², the [service calculation](../src/metro/service.ts) rounds distance divided by top speed plus top speed divided by acceleration up to 64 s, then adds 12 s dwell. Applying its outward fit from stop index 2 to the packed times independently gave minimum separation of 120 s across all stops. This is a calculation only. The client was not run.

Both mapped platform lines measure about 120 m. The west line lies as much as 5.14 m from the fitted edge at its end, so the station uses 5.5 m outline tolerance. The door check still requires 7–9 cm at both jambs on both tracks. Doubling the fit weight within 700 m of Sörnäinen keeps the bend within 3 m of OSM while preserving the 190 m minimum radius. The platform elevation of −6 m is a working estimate from the roughly +19.5 m street anchors and [reported 25 m depth](https://en.wikipedia.org/wiki/S%C3%B6rn%C3%A4inen_metro_station). The same secondary source reports −3 m relative to sea level. No surveyed N2000 platform height was available. The lowest sampled terrain minus rail height in the pack was 20.98 m or more.

| Exit | OSM node | Local x, y, z in metres |
| --- | --- | --- |
| A | 12045265830 | 813, 19.88, −1996 |
| B | 12045265841 | 844, 19.85, −1999 |
| C | 269301672 | 875, 19.67, −1998 |
| D | 249348929 | 858, 19.74, −1969 |
| E | 249348934 | 902, 19.42, −1970 |

B uses one of two adjacent doors. All five transfers share the foot of escalator w35744430 (levels −4 to −1), inset onto the island at (761.59, −6, −1919.779). Intermediate concourse paths, lifts and accessibility are unresolved.

## Daylight boundary for Kalasatama

[Kaupunkiliikenne](https://kaupunkiliikenne.fi/rata-ja-varikko/) puts the emergence after Sörnäinen and Kalasatama on the roughly half-kilometre Junatie bridge. The pinned OSM ways give these interfaces in WGS84 longitude, latitude, measured outward from the station on the unsmoothed axes.

| Track | Tunnel mouth | Distance | Open cut | Bridge | REDI station track and platform |
| --- | --- | ---: | --- | --- | --- |
| East | w35744552 at 24.9665898, 60.1890778 | 533 m | w15454691 | w18382716 | w35467085, w1069671585 H0027 |
| West | w122595259 at 24.9666085, 60.1891726 | 565 m | w18380572 | w18382714 | w18382890, w1069671584 H0026 |

The 350 m continuation fits inside each bore. **Rebuild the post-berth climb before extending it.** The current flat rail at −7.10 m would leave too little distance for the rise. From the 60 m berth end to the [existing scenery](metrosilta.md) mouth estimates of +7.28 m east and +3.03 m west, mean grades are about 3.04% and 2.01%. The eastern climb leaves little margin for vertical transitions under 3.2%. Survey the levels and fit both slopes jointly with the open approaches before accepting them. A zero-slope cubic at both ends would exceed the grade limit.

Switch to the mapped 80 km/h at the mouths. Follow the [paired viaduct curves](../compiler/metrosilta.py) to the bearing about 195 m farther out at +9.52 m, then the REDI seam at +12.20 m. Remove the scenery end caps at the interfaces and share the existing deck and rails. Stop bore rendering at each mouth. The REDI tracks are only 3.85 m apart and the mapped platforms are on level 2. A future pack needs explicit surface sections, side platforms, right-hand door checks, separate street access and clearance against the train envelope through the converging curves. The current underground island and 10 m opposing-track checks cannot describe that section.
