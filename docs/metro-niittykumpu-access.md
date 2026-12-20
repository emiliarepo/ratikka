# Niittykumpu / Ängskulla access

Local module, 20 December 2026. The [HSL map dated 11 August 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/niittykumpu_865x1180_11082025.pdf) supersedes the 2023 diagram linked by the [operator](https://www.lansimetro.fi/asemat/niittykumpu/). With north towards the left on the diagram, follow the southwest platform escalators to −2, turn across the track alignment, then climb northeast to the −1 hall. The northeast platform lifts go directly to that hall. A separate lift pair and third bank lead to Niitty on level 1. A is north and C south. B leaves the hall towards the northwest underpass.

## Visual evidence

- Compare [the November 2017 platform](https://commons.wikimedia.org/wiki/File:Niittykumpu_metro_station_(Nov_2017)_04.jpg), [opposite view](https://commons.wikimedia.org/wiki/File:Niittykumpu_metro_station_(March_2019).jpg), [train side](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719039208_3f06a3aa70_o.jpg), HKP’s [screen](https://hkp.fi/wp-content/uploads/2015/03/NIK-laiturille.jpg) and [reverse angle](https://hkp.fi/wp-content/uploads/2015/03/NIK-porrasaula.jpg). Leave boarding surfaces and meadow walls to the island renderer.
- The [June 2024 incline](https://commons.wikimedia.org/wiki/File:Escalators_at_Niittykumpu_metro_station_on_an_evening_in_June_2024.jpg) shows metal cladding and continuous edge lights. Compare the [striped passage](https://hkp.fi/wp-content/uploads/2015/03/NIK-kaytava.jpg), [entrance band and green column](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719039348_d70bae148f_o.jpg) and [bank beside the lifts](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719041718_171fdaff88_o.jpg).
- [June 2022 descent](https://commons.wikimedia.org/wiki/File:Escalators_at_Niittykumpu_metro_station_on_an_evening_in_June_2022.jpg) shows the dark tiled approach and pale columns. [A from outside](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/39560096572_9aca2b1835_o.jpg) shows the glazed mall entry. The shop bays, C surround, turn, lower lift approach, validator positions and car interiors are approximate. Exterior B and C photos, lift reverse views and cab views still need confirmation.

## Position and handoff

Use the [western access audit](metro-west-access.md) for OSM attribution and way IDs. Local x follows the top bank from 4818325878, rotated 0.268 radians towards positive world z. The upper bank is shifted 1.6 m across its mapped line to clear the lift pair. The two lower flights follow ways 489603959 and 489603961. The platform is at −25 m in the rail supplement. The turn at −19.75 m and hall at −2.45 m distribute the climb by available run. The mall floor at 4.25 m interpolates the packed heights. These are fitted levels. No surveyed intermediate section was available.

| Door | matin-fixed21 N2000 height | Outdoor way and first free node | Outside height |
| --- | --- | --- | --- |
| A 4104677175 | 4.19306 | 543659784 → 4551057346 | 3.88108 |
| C 5922413734 | 4.31000 | 937710303 → 8687599964 | 4.22853 |

Both door nodes are blocked in the original tile `-53_-1`. Retain passage control to the free nodes, 15.49 and 16.87 m away. Use the local tile fit below before registration. B 10737974268 and node 5323357037 return 4.70 and 4.72 m on generic ground in `-54_-1`. These samples do not establish the underpass floor. Leave B closed until a continuous grade is available.

The [local room](../src/metro/niittykumpu/room.ts) adds only A and C to station 2000105. The three escalator banks use the rendered lane centres and carry walkers in opposite directions. The lower lift pair opens on the same side at both levels. The upper cars open on opposite sides. The live room uses the shared lift doors, calls and moving floors in place of the standalone preview cars. The turn, lower banks and shafts cut the station lining above the platform. The island retains its boarding edges.

## Local mall openings

Apply `await fitNiittykumpuTile(tile)` from `src/metro/niittykumpu/openings.ts` once after hydration, before Ground and building batches use the tile. The 58-face Niitty mesh `bw408574589` in `-53_-1` is pinned to matin-fixed21. The complete outline also appears in `-54_-1`, `-54_0` and `-53_0`. Keep all four copies consistent. Both 4.30 × 2.55 m openings follow the existing model jambs. Their dimensions and exterior signs are fitted, and the rest of the packed facade retains its generic finish.

Append `niittykumpuTerrainCut(x,z,size)` to the near terrain cut and the no-argument result to the distant cut. Append `niittykumpuWaterCut()` to the sea mask or the sea plane crosses the transfer hall and escalators. Ground heights remain intact. Passage control owns the climb, lift cars and mall floor. The stage enables these hooks only for the pinned expanded loopback city.

## Local checks

After compiling, run `MATINKYLA_CITY=/Users/emialis/.t3/projects/ratikka/.local/matin-fixed21 node --test tests/metro-niittykumpu-access.test.mjs`. Without the city the outdoor checks skip. Test both directions at 15 and 60 Hz with PassageWalk and sample each vertical leg at 1 m/s. Ray checks cover the opposing lanes and all lift combinations every 0.30 m, including indoor walking surfaces above platform level. Ground.move checks one metre out and back from each free node.

Chromium SwiftShader, 480 × 300, 73° vertical field of view, high detail. Recheck local (x,y,z) at (−14,−23.4,51) looking southwest, (−37,−18.15,59) up the long flight, (−10,−0.85,18) down it, (−4,−0.85,13) towards the green posts, (−4,−0.85,0) facing the upper flight, (2,−0.85,10) towards the lifts, (21,5.85,−7) towards C, (20,5.85,0) down to the hall and (21,5.85,35) facing C. The standalone render lacks city and platform surroundings. Use the integrated replay below to check both boarding sides and street transitions. Cab clearance still needs a separate inspection.

For the packed street check use SwiftShader at 560 × 350 with the same lens, high detail, summer noon and clear weather. Load the near terrain, buildings and access group for `-53_-1`. Compare A from (23,5.75,−17) and (21,5.85,−7), C from (21,5.9,49) and (21,5.85,39), and both sills looking down at v = −12.5 and 44. Verify the upper bank from (20,5.85,0). The packed test checks both travel directions at offsets −1.25, 0 and 1.25 m, 32 cm body clearance at the jambs, unchanged lintel and side-wall ray distances and coverage of the upper lift and escalator routes. This check excludes distant surroundings, separate trim batches, trains and the shared stage.

## Walk the local A/C link

Run from the repository root with the QA Python environment, Chromium and a compiled client. The fixture checks the geometry20 release and matin-fixed21 manifest before serving them. Use the existing rail supplement.

```sh
for hz in 15 60; do
  python -m qa.metro_niittykumpu --local /Users/emialis/.t3/projects/ratikka/.local \
    --matinkyla /tmp/matinkyla21.json --hz "$hz" --output "/tmp/niittykumpu-$hz"
done
```

The replay alights from the westbound M1, climbs all three banks, walks through A and C into Explore and back, takes one car in each pair down and the other up, then descends the opposite lanes and boards eastbound. The rate sets journey input steps. Keyboard crossings use live browser frames. Compare the inward views at A and C with the mall views, and check the striped turn, lift approaches, escalator ceilings and train sill. The mall facade still uses the generic packed finish. Verify its glazing, the underpass grade, individual landings and reverse cab views before any public activation.
