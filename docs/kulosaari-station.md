# Kulosaari / Brändö island

The optional eight-stop game places the station on the packed island at HSL 1000108. The 92 m walking strip starts five metres west of the A landing. Its ends, platform height and boarding edges come from the pack. Ten paired steel supports occupy the centre line from 12 m east of the west end. Their collision circles leave both door aisles and the full approach to A open.

The canopy, ribs and end enclosures are estimates. The station spans −58 to +54 m relative to the stop centre. Its glass screens stand 7.85 m from the centre line on concrete plinths. The lowest crossbeam over either track is 4.49 m above the nominal railhead. The separate track model owns the bed, conductors and rails. Four meshes contain 4,858 triangles in Light and 7,906 in High. These counts exclude the freestanding street sign and trains.

## Reference views

The [2022 platform](https://commons.wikimedia.org/wiki/File:Kulosaari_metro_station_April_2022.jpg), [outside elevation](https://commons.wikimedia.org/wiki/File:Kulosaari_metro_station_(Helsinki,_Finland)_outside_September_2023.jpg) and [2025 platform view](https://commons.wikimedia.org/wiki/File:Platform_area_at_Kulosaari_metro_station_on_an_evening_in_July_2025.jpg) informed the dark central ceiling, projecting glass wings, windbreak divisions and yellow edge lines. The [escalator hall](https://commons.wikimedia.org/wiki/File:Escalators_at_Kulosaari_metro_station_on_an_evening_in_July_2025.jpg) informed the paired upper flights. All geometry and textures are generated locally. No photos enter the game.

The [operator's station directory](https://kaupunkiliikenne.fi/liikennointi/metrolla/metroasemat/) gives Ukko-Pekan porras 2. [Helsinki's street names](https://paatokset.hel.fi/fi/asia/hel-2017-011116/1e8fc761-e95a-c621-a28a-630627200000) give Ukko-Pekkas trappstig. A uses the original n733672112 spawn on granite. The lower hall and passage are absent from the terrain, so the public entrance uses a freestanding sign. Only the upper steps and lift doors are modelled. Transfer between levels remains discrete.

## Local verification

Keep the prepared daylight city in web/city and the optional eight-stop metro.rc in .local/metro-kulosaari. Run from the repository root.

```sh
npm run build && npm run typecheck
node --test tests/metro-kulosaari.test.mjs tests/metro-entrances.test.mjs tests/metro-outer.test.mjs
nice -n 10 .venv/bin/python qa/metro_kulosaari.py
```

The island test reads the eight-stop fixture directly. It checks all 24 left-hand door centres and 48 jambs against the packed platform, probes headroom and the rendered floor, and checks disposal in both qualities. Check for a skipped test when the fixture is absent. The other two suites exercise the installed daylight city.

The browser fixture adds the island and M300 to the real street stage independently of host registration. It samples both routes through arrival, walks from the landing, checks the granite approach and compares poses at 15 and 60 Hz. It saves noon and 21:30:36 summer views plus line 12 walking controls at stop index 3 in both directions under .local/captures/kulosaari. Track scenery and the complete journey through the new portal require the integrated host.
