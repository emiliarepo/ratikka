# Boarding positions on lines 13 and 11

Local compiler input for 35 stop codes. All board on the right (+1). The table
describes the source fit before the compiler checks adjacent track and trims
ramps. No city bake, in-game accessibility check or release is implied.

## Measurement

Use the north OSM extract (© OpenStreetMap contributors, ODbL) and the HSL
2026-12-12 match for the week of 14 December. Local SHA-256 fingerprints are

- `north/osm/features.jsonl` — `4c73bfb8dee37650ed2b30a6abda07d8c868b70f7970e26864666b60c85b7639`
- `north/osm/Helsinki.osm.pbf` — `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`
- `rails/routes.json` — `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe`

Project vertices of the platform way in [the compiler table](../compiler/laiturit.py)
onto the running line in EPSG:3879, including adjoining rail at cuts. Check the
signed cross product and select the side containing the corresponding stop node
or referenced way. The extrema give the span. Use their midpoint to avoid bias
toward wide entrances. Equivalent width is polygon area divided by span. H0872
has a flared entrance, so use the existing 5 m cap on its 6.50 m average.
The open H0606 line has no reliable area. Its centreline lies 2.4–2.5 m from
the rail, implying about 2.2 m symmetric width at a 1.35 m boarding edge.

Retain the HSL projection where the car fits. Otherwise use the nearest position
with 20 m on both ends, following the existing compiler allowance for doors and
ramps. Centre on shorter platforms. These are modelled car centres, with no
survey of the driver's stopping marks. H0880 measures 34.63 m along the rail,
so the model uses 35 m to whole metres, adding about 0.19 m per end. Verify
this short set-down stop in the field. Its mapped width is 6.35 m.

Apply `correct` once to the projected HSL station including the actual lead.
Use the supplied dimensions and midpoint instead of fitting the named ring a
second time. Keep line 12 on its existing settings. The offline test projects
the source ways independently and compares repeated visits within 6 cm.
Displayed precision supports reproduction and does not indicate survey accuracy.

## Positions and fixtures

Metres before leads, increasing in service direction. Add Δmid to boarding
chainage to get the platform centre. Each shared stop appears once. Shelter
pairs give metres along from boarding and right from track centre, from the
PBF footprint boundary centroid. A plain yes means tagged shelter with no
separate footprint identified. Neither this nor a stop node locates a signpost.

| Route | Stop | Mapped span | Boarding | Δmid | Width | Shelter |
|---|---|---:|---:|---:|---:|---|
| 13-0 | H0870 Nihti | -56.46–13.40 | -24.49 | +2.96 | 4.11 | w1449968103 (23.1, 4.58) |
| 13-0 | H0865 Sompasaari | 353.54–418.11 | 398.11 | -12.28 | 2.51 | yes |
| 13-0 | H0863 Polariksenkatu | 702.06–767.40 | 747.40 | -12.67 | 2.31 | yes |
| 13-0 | H0861 Kalasatama/Leonkatu | 986.76–1029.07 | 1009.07 | -1.16 | 2.07 | yes |
| 13-0 | H0859 Vanha talvitie | 1853.82–1920.02 | 1887.08 | -0.16 | 4.17 | yes |
| 13-0 | H0857 Sörnäistenkatu | 2194.43–2259.04 | 2239.04 | -12.31 | 3.64 | yes |
| 13-0 | H0855 Haukilahdenkatu | 2634.19–2687.16 | 2667.16 | -6.48 | 3.40 | yes |
| 13-0 | H0853 Nylanderinpuisto | 3047.37–3104.71 | 3084.71 | -8.67 | 3.60 | w1424750701 (3.5, 3.4) |
| 13-0 | H0618 Velodromi | 4227.75–4298.52 | 4278.52 | -15.39 | 3.43 | yes |
| 13-0 | H0611 Asemapäällikönkatu | 4544.86–4612.62 | 4592.62 | -13.88 | 2.36 | w1423276210 (6.5, 4.7) |
| 13-0 | H0664 Pasilan asema | 4944.44–5023.97 | 4983.76 | +0.44 | 3.10 | w1447697495 (14.4, 4.14), w1447697494 (-13.1, 4.33) |
| 13-0 | H0610 Esterinportti | 5359.19–5415.81 | 5395.81 | -8.31 | 3.31 | w1447697502 (7.2, 4.05) |
| 13-0 | H0606 Maistraatintori | 5825.06–5886.28 | 5866.28 | -10.61 | 2.20 | yes |
| 13-1 | H0629 Palkkatilanportti | 446.29–558.55 | 538.07 | -35.65 | 3.38 | w1447697511 (-0.6, 4.42) |
| 13-1 | H0665 Pasilan asema | 829.86–908.77 | 872.45 | -3.13 | 3.40 | w1447697492 (-12.3, 3.83), w1447697493 (10.4, 3.75) |
| 13-1 | H0619 Asemapäällikönkatu | 1255.52–1339.85 | 1319.85 | -22.16 | 2.92 | w1423276209 (4.3, 3.93) |
| 13-1 | H0617 Velodromi | 1555.12–1625.76 | 1605.76 | -15.32 | 2.92 | yes |
| 13-1 | H0852 Nylanderinpuisto | 2746.85–2804.27 | 2784.27 | -8.71 | 3.48 | w1424750702 (3.4, 3.33) |
| 13-1 | H0854 Haukilahdenkatu | 3162.39–3215.77 | 3195.77 | -6.69 | 3.41 | yes |
| 13-1 | H0856 Sörnäistenkatu | 3590.75–3655.87 | 3635.87 | -12.56 | 3.70 | yes |
| 13-1 | H0858 Vanha talvitie | 4025.77–4079.29 | 4059.29 | -6.76 | 3.51 | yes |
| 13-1 | H0860 Kalasatama/Leonkatu | 4824.78–4867.05 | 4847.05 | -1.14 | 2.07 | yes |
| 13-1 | H0862 Polariksenkatu | 5078.64–5146.66 | 5126.66 | -14.01 | 2.45 | yes |
| 13-1 | H0864 Sompasaari | 5430.56–5494.89 | 5474.89 | -12.16 | 2.58 | yes |
| 13-1 | H0871 Nihti | 5827.58–5900.14 | 5870.45 | -6.59 | 5.05 | w1449968102 (12.1, 5.65) |
| 11-0 | H0881 Koirasaaret | -36.29–10.44 | -11.50 | -1.43 | 4.18 | w1558810277 (-0.2, 4.5) |
| 11-0 | H0879 Haakoninlahdenpuisto | 391.28–437.36 | 417.36 | -3.04 | 3.05 | w1455132668 (4.9, 3.43) |
| 11-0 | H0877 Hopealaakso | 799.88–871.21 | 840.24 | -4.69 | 3.76 | w1558806446 (0.4, 4.53) |
| 11-0 | H0875 Kruunuvuori | 1106.30–1161.27 | 1139.57 | -5.79 | 4.05 | w1459282236 (0.1, 4.59) |
| 11-0 | H0873 Korkeasaari | 3220.14–3293.12 | 3268.37 | -11.74 | 4.98 | w1315392205 (-6.0, 4.41) |
| 11-1 | H0872 Korkeasaari | 6066.42–6142.56 | 6117.91 | -13.42 | 5.00 | w1315392206 (-14.1, 6.5), w1315392207 (9.5, 5.11) |
| 11-1 | H0874 Kruunuvuori | 8201.11–8256.13 | 8235.89 | -7.27 | 4.26 | w1535151966 (-2.2, 4.66) |
| 11-1 | H0876 Hopealaakso | 8489.73–8562.80 | 8533.99 | -7.73 | 3.93 | w1558806447 (-0.1, 4.29) |
| 11-1 | H0878 Haakoninlahdenpuisto | 8915.02–8960.78 | 8940.78 | -2.88 | 3.05 | no |
| 11-1 | H0880 Koirasaaret | 9220.24–9254.87 | 9237.56 | +0.00 | 6.35 | no |

## Checks and unresolved details

- At H0853 the HSL point projects 10.81 m right of track w1290636981.
  Node n11107137727 projects 3.30 m right at 3088.17, inside w1196773172,
  by the shelter. The opposite island is w1196773170. Keep the raw discrepancy
  visible in diagnostics. The 5.09 m boarding adjustment follows the end of
  the mapped platform. On 11-0 the resulting station is 6591.08.
- Pasilan asema uses two distinct outside platforms. Westbound H0664 serves
  w1208830165 and eastbound H0665 serves w742895885. The rails are about
  2.6 m apart. Both codes also occur on 2, 7 and 9. The city Kantakartta
  tile `pasila/13-0-5000.png` confirms two pairs of shelters. Allow space for
  mapped point symbols near offsets −25, +2, +27 m on H0664 and −30, −4,
  +20 m on H0665, near the rear edge. Symbol type is unconfirmed.
- H0606 uses the longitudinal part of open way w315497448, beside w369524852.
  The short transverse link at its north end is excluded from width. The
  city tile `13-0-5850.png` confirms the straight approach and southern bend.
  Join arrival to departure. The span runs from −46.40 to +14.82 m at the cut.
  Node n314068919 is at −3.75 m. Both lines board at −5.18 m.
- Continue Nihti along 12-0 and 12-1. H0870 needs at least 56.46 m before
  the match and H0871 needs 8.48 m beyond it. At H0881 join 11-1 to 11-0
  with 36.29 m before departure and 10.44 m beyond arrival. The HSL point
  and shelter agree within 0.3 m longitudinally. The city tile
  `11-0-100.png` lacks useful completed platform detail.
- OSM street lamps n11351004034, n12117422411 and n12117422407 at H0881
  project only 1.02–1.42 m right. Check these against current construction
  before placing any poles. At H0877 and H0876 lamps fall 4.28–4.58 m
  right near the shelters. At H0873 the lamp row is 4.35–4.62 m right
  and at H0872 it is 7.33–7.68 m right on the flare. Avoid duplicating
  these fixtures with procedural supports.
- H0611 has a mapped near edge 3.3 m from rail. Its shelter at 4.7 m
  falls outside the compiler's equivalent rectangle. Review the gap and
  preserve the source footprint when fitting furniture. At H0619 the node
  says no shelter but way w1423276209 documents one. At H0860 and H0861
  the narrow 2.07 m platforms need a clearance check before adding shelters.
  Other pole locations and accessible paths remain unverified.
