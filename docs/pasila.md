# Line 13 and line 11 survey

Local research for the expansion from line 12. This evidence does not establish a playable build or a release. [HSL’s English route guide](https://www.hsl.fi/en/hsl/tram-route-13) confirms the corridor. The HSL feed in this checkout defines stop order and the actual shapes used in the audit.

## Reproduce

From the repository root with its Python environment and cached HSL, OSM, rail and north city sources, run

```
python3 sources/pasila/maps.py
python3 sources/pasila/audit.py
python3 sources/pasila/check.py
```

The first command verifies nine planning sheets and caches 38 Helsinki [Kantakartta](https://kartta.hel.fi/) extracts locally. The [plan manifest](../sources/pasila/manifest.tsv) records Ahjo URLs and hashes. The [map inventory](../sources/pasila/maps.tsv) records route, station, hash and EPSG:3879 bounds at review time. The WMS is live and a new download can differ. Keep the drawings and maps local. The second command reads the raw Geofabrik OSM extract (© OpenStreetMap contributors, ODbL), the 1 m Helsinki Korkeusmalli 2021 mosaic and both route sources. It writes the overrides and local metre profiles plus a crossing inventory in `.local/sources/pasila/`. The third verifies input hashes, both directions, physical coordinates and control order. Its 7% chord check catches transcription mistakes and says nothing about a finished ride.

Use [13.json](../compiler/overrides/13.json) for the north corridor on both lines and [11-south.json](../compiler/overrides/11-south.json) for the Koirasaaret branch. Read `projected[route]` for grade controls on that matched walk. Every row gives chainage before extensions, local X and Z, N2000 surface estimate, and a reference to the source group within that route's `levels`. The two Pasila loop arms and the two halves of the Koirasaaret loop have independent controls. Shared elevations are projected laterally. The 12 m transfer limit avoids projecting a distant control onto a different street. Stop extensions and the shared line 12 bridge grades remain the compiler’s responsibility.

## Crossing checks

Distances below refer to 13-0. Polygon edges measured along the track define the deck cuts. Individual way intersections give axes only. These observations lack soffit surveys, so every free clearance is unresolved. The difference between two surfaces includes the deck. OSM layers give ordering only.

- Nihti and Sompasaari cross two canals. Hiekkasilta spans 145.55–164.97 m and Junonkadun silta 596.35–613.37 m. The second is clear in the bridge polygon despite the tram way lacking a bridge tag. Street estimates near +3.4 m replace terrain voids.
- At REDI the tram passes below Junatie at 1214–1251 m. Interpolate between +3.8 and +3.5 m below a DEM surface near +12.8 m. The metro axes are separate at 1261 and 1265 m. The service tunnels run beneath. Metro rail height is unresolved.
- [Hermannin rantatie 31519/2](https://paatokset.hel.fi/fi/asia/hel-2021-014026) and [31519/3–6](https://paatokset.hel.fi/fi/asia/hel-2021-004876) show changes since the terrain capture. The road tunnel is tagged proposed. Sheet 4 puts ramp grades down at −1.3 m alongside a median between streets rising to +4.0 m. Do not send the tram down a ramp. Sheet 6 gives +3.9 m toward Nylanderinpuisto. Street-to-median transfers are approximate.
- [Vallilanraitio 31523/2](https://ahjojulkaisu.hel.fi/9143504F-7419-C8F3-9764-8353E8E00000.pdf) section A shows a 6.90 m tram strip under Hämeentien silta. At 3144–3176 m both roads and both existing tram tracks cross overhead. The map shows +10.5 to +10.9 m above the lower alignment near +3.7 m. The intercepted structure is Hämeentie. No separate Kustaa Vaasan tie crossing was found.
- [Vallilanraitio 31523/1](https://ahjojulkaisu.hel.fi/95900866-18DE-C9E6-970E-8353E8700000.pdf) puts the tram near +8.0 m over Kumpulanpuro and +9.6 to +9.7 m under Kumpulantaipaleen ylikäytävä at 3927–3968 m. The upper path is near +15.4 m. [The decision](https://paatokset.hel.fi/fi/asia/hel-2022-009541) distinguishes this crossing from the signalized junctions at Jyrängöntie and Mäkelänkatu.
- East Pasila has four overhead pedestrian crossings at 4345, 4559–4567, 4700 and 4766–4773 m. The DEM catches the decks at approximately +20.9, +29.3, +35.3 and +35.2 m. Use adjacent street samples for the tram.
- Pasilansilta spans 4934–5241 m including the western ramp across Veturitie. The deck crests near +31.5 m at the station. The base map shows +31.4 m nearby and rail yard spots around +23 m south of the deck. All twelve railway axes and the two Veturitie levels are separate. OSM maxheight values of 2.3 m on a service way and 3.8 m beneath Maistraatintori are vehicle restrictions. Exact clearances remain unknown.
- The [2016 Haakoninlahti plan](https://www.hel.fi/static/hkr/nahtavilla/030516/30094_100_Haakoninlahdenkatu_koostepiirustus.pdf) shows the terminal loop near +3.6 to +4.3 m. Treat these as low confidence until a newer as-built survey is available. The Haakoninlahdenkatu crest near +15 m is supported by terrain and map spots. No new bridge was found between the loop and the shared line 12 track.

## Measured horizontal agreement

At metre intervals on the unextended matched walks, nearest distance to the corresponding GTFS polyline has the following distribution in metres. It measures agreement between two datasets and does not establish survey accuracy. Both line 11 maxima are on Kruunuvuorensilta, where a GTFS shape should not displace a shared physical track.

| Walk | Median | 95th percentile | Maximum | Station at maximum |
| --- | ---: | ---: | ---: | ---: |
| 13-0 | 0.67 | 1.74 | 3.11 | 5594 |
| 13-1 | 0.47 | 1.48 | 3.29 | 949 |
| 11-0 | 0.83 | 3.18 | 5.86 | 2119 |
| 11-1 | 0.60 | 3.82 | 6.56 | 7174 |
