# Western Metro access inventory

Use the [rail supplement](metro-matinkyla-track.md) and the raw [OSM extract](metro-sources.md) from the same build. The normalized extent omits subway entrance nodes. Run from the repository root with the project Python environment.

```sh
export METRO_LOCAL=/Users/emialis/.t3/projects/ratikka/.local
export METRO_SUPPLEMENT=/tmp/matinkyla21.json
python -m qa.metro_west_access "$METRO_LOCAL/sources/extent" "$METRO_SUPPLEMENT" > /tmp/west-access.json
python -m pytest -q tests/test_metro_west_access.py
```

Local result on the 14 December 2026 service week and PBF SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09` from BBBike © OpenStreetMap contributors. All 11 doors have indoor paths from both lifts in the associated platform bank (22 traces, 16 distinct lift nodes overall). Each trace lists lifts and intervening ways in order. A null means a missing path. Search is undirected, stays on one tagged level between lifts and requires an incident way at each landing. It selects one path per starting lift by edge count, with deterministic node and way ordering. Other lifts can serve the same transfer.

The end points below are midpoints of the fitted platform end edges in local x,y,z metres. Node x,z comes from EPSG:3879. HSL labels describe the journey, while OSM levels describe connectivity. Neither supplies surveyed heights. Traces begin at the first lift, without a fabricated link from the platform midpoint. They end at the lettered node. Door swings, usable widths, access hours, ticket gates, outdoor terrain and actual street connections remain unverified. No route here enables a playable entrance.

## Matinkylä · 2000106

[HSL 17 June 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/matinkyla_865x1180_17062024.pdf) and [Länsimetro](https://www.lansimetro.fi/asemat/matinkyla/) separate Iso Omena from the swimming hall end.

- East (−11463.77, −20, 1097.36) → −2 → −1 → 0. A 4104714521 and terminal C 4104715568 share lifts 4822605922/23. C lies west of the centre in plan but the terminal passage runs back from the east via ways 490072455 and 995212972. For B 4104714522 continue to Piispansilta level 1. OSM shows mall lift 4822605944 to 0.5 and corridor 995305242. Verify that split level against the threshold. East escalators 490072443 and 490072448 use −4 → −2 → 0.
- West (−11546.73, −20, 1132.26) → −2 → −1 → 0. D 7896284964 faces Tynnyritie and E 7883434396 Suomenlahdentie. Lifts 7896284940/43 reach the corridor, then 7896284958/60 reach way 846354156. OSM adds a −2 landing between −4 and −1 on the escalator route (846354142, 846354147, 846354150). Verify its offset and the two western lift stops before fitting the corridor.

[HKP centreline](https://hkp.fi/wp-content/uploads/2015/03/MAK-laituri.jpg) and [operator reverse view](https://www.lansimetro.fi/wp/wp-content/uploads/2020/03/24721513967_b47704ebe7_h.jpg) locate the screen under the folded vault. Compare [west platform doors](https://www.lansimetro.fi/wp/wp-content/uploads/2020/09/matinkylan-lantinen-sisaankaynti-metrolaiturilta.jpg) and [paired escalators](https://www.lansimetro.fi/wp/wp-content/uploads/2020/09/matinkylan-lantinen-sisaankaynnin-liukuportaat.jpg) with the [yellow east approach](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/24721512837_6649437b6c_o.jpg). These views stop short of the five outer thresholds.

## Niittykumpu · 2000105

[HSL 11 August 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/niittykumpu_865x1180_11082025.pdf) supersedes the [2023 baseline](metro-matinkyla-stations.md). [Länsimetro](https://www.lansimetro.fi/asemat/niittykumpu/) confirms three entrances.

- Southwest (−10192.95, −25, −45.58) → −3 → −2 turn → −1 shared hall. Escalator ways 489603959 and 489603961 agree. The northeast platform symbol identifies lifts. A second platform escalator bank remains unconfirmed.
- Northeast (−10123.39, −25, −102.69) → −3 → −1 via lifts 4818325869/75. B 10737974268 stays at underpass level via 489603962. For shopping centre A 4104677175 and south C 5922413734 continue via 4818325879/81 to way 489603964, HSL 1 and OSM 0. Escalator 489603970 also rises from the hall. Check reverse travel and the B underpass grade.

[HKP enclosure](https://hkp.fi/wp-content/uploads/2015/03/NIK-porrasaula.jpg) and [reverse angle](https://hkp.fi/wp-content/uploads/2015/03/NIK-laiturille.jpg) show the glass screen and escalators against the meadow walls. Compare [A glazing](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/39560096572_9aca2b1835_o.jpg), [hall opening](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719039348_d70bae148f_o.jpg) and [lift beside the upper bank](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719041718_171fdaff88_o.jpg). B and C need independent exterior views.

## Urheilupuisto · 2000104

[HSL 11 August 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/urheilupuisto_865x1180_11082025.pdf) and [Länsimetro](https://www.lansimetro.fi/asemat/urheilupuisto/) show access at both ends.

- West (−9173.16, −20, −540.51) → M → 1. A 4104506147 and B 3995242872 share hall way 489592925. Lifts 4818232013/15 have no level tags. Their incident ways show −4 and 0, as does escalator 489592921.
- East (−9083.17, −20, −538.95) → M → 1. HSL shows return stairs and lift access. OSM routes 5396172662/13882641605 through −0.5 to lift 13882641604 or steps 1522578145. Door C 7249487158 carries the note “Arvio sijainnista” (estimated location). Verify the transfer, parking access and C coordinates before street work.

[HKP reverse platform](https://hkp.fi/wp-content/uploads/2015/03/190123_Jousenpuistonkatu_2_003.jpg) shows column clearance. The [cantilever](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719043038_fab638db33_o.jpg), [hall](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/39560092472_277e1c59d3_o.jpg) and [blue escalator wall](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719043508_083d3ba9fb_o.jpg) identify the west approach. See [additional operator angles](metro-station-references.md) for the lift doors. None establishes the C interior.

Photo links refer to the publishers’ galleries. Upload months in the URLs do not establish capture dates. No images are bundled.

### Walk the local A/B link

Only the pinned 4,685-cell local terrain with the verified western supplement opens this room. The archive by itself retains the end wall. Start [the local server](metro-matinkyla-track.md#ride-locally) with the terrain argument. Ride Monday’s 21:47 westbound M1 from Tapiola. Press E at Urheilupuisto with the doors open. Walk west past the white columns. Use the blue escalator bank or walk to the two lifts and press E to call or ride one. Turn north in the hall for A on the east and B on the west. Walk through either door to Explore and back. On the island, approach an open door and press E to board.

After building, replay the loop twice with the same local inputs as the inventory. Keep screenshots outside the checkout.

```sh
for hz in 15 60; do
  .venv/bin/python -m qa.metro_urheilupuisto --local "$METRO_LOCAL" \
    --matinkyla "$METRO_SUPPLEMENT" --hz "$hz" --output "/tmp/urheilupuisto-$hz"
done
```

The replay steers with forward and lateral input between landmarks. It uses W and S for both street crossings, E for the train and lifts, and T for the next eastbound departure. It advances the timetable and lift clocks between actions. The requested rate controls the replay steps. The browser handles keyboard input at its own frame rate.

**Fit and limits.** On tiles `-48_-3` and `-49_-3`, shell `bw396699873` blocks the two OSM door centres. Ground at A (−9205.993, −557.193) measures 3.688 m and B (−9234.830, −558.370) measures 3.716 m. Both samples one metre outward are clear. A short sill joins the estimated 3.74 m hall to paving before the 1.24 m outward crossing plane. The platform is at −20 m. Way 489592921 runs from (−9225.58, −537.25) to (−9187.58, −536.70). Its three moving lanes use a shared height profile. The two lift centres follow the mapped nodes and the hall follows ways 489592922–925. The through-car orientation, widths, headroom, escalator directions and lift travel times are estimates.

The [operator angles](metro-station-references.md#urheilupuisto--idrottsparken) guide the projecting patterned glass, blue walls and lift pair. Compare the [lower landing](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719043508_083d3ba9fb_o.jpg) and [reverse platform view](https://hkp.fi/wp-content/uploads/2015/03/190123_Jousenpuistonkatu_2_003.jpg). The façade, pavement, ticket equipment, lower concourse and tunnel transitions still need closer comparison. The baked plaza shows grass between paths. No C link or public activation is included.

### Offline entrance records

After building, export the six implemented entrances and check the saved
file against the client by station and door ID.

```sh
node qa/metro-matinkyla-entrances.mjs > .local/west-doors.json
node qa/metro-matinkyla-entrances.mjs .local/west-doors.json
MATINKYLA_HERTSI_CANDIDATE=/tmp/ratikka-hertsi46 node --test tests/metro-matinkyla-entrances.test.mjs
```

The crossing test uses the local geometry20 archive and matin40 bake.
The records cover Urheilupuisto A/B, Niittykumpu A/C and Matinkylä D/E.
The terrain audit checks the same street points. It still reports three
stations with empty entrances in the track supplement. The three halls
now keep exact preinstalled pairs or populate empty lists. Missing,
duplicate or shifted doors in a nonempty pair fail registration. Set
`MATINKYLA_DOOR_CANDIDATE` to the staged directory to exercise both
formats in the crossing test. The test installs those records explicitly.
The public client does not fetch this file.

Pass `--fit-hertsi --west-doors .local/west-doors.json` to
`python -m scripts.stage_matinkyla` with a fresh output directory.
Run `node qa/metro-matinkyla-itis.mjs .local CANDIDATE` from the
repository root, replacing CANDIDATE with that directory. The fitted
audit verifies the inventory and the exported bytes against the client.
It reports six staged handoffs separately from three stations missing
entrances inside the track file. Exit 1 remains expected for that gap.
