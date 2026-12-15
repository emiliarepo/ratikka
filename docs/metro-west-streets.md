# Western metro street entrances

The owner asked for recognizable entrances on the real streets. The [street model](../src/metro/entrances/index.ts) fits the doors to existing building walls. The wall normal sets the sign direction. The walker faces along a paved route, which can run parallel to the wall.

| Entrance | Packed door | Wall | Return x, y, z in metres | Bearing in radians clockwise from north |
| --- | --- | --- | --- | --- |
| Koivusaari A, Sotkatie 11 | n4107592801 | bw92137700 | −5042, 0.34, 735 | 2.27 |
| Lauttasaari A, Gyldénintie 2a | n4169114696 | b794096 | −3847, 3.53, 1227 | 0.36 |
| Lauttasaari B, Lauttis | n4709018766 | b793163 | −3648.25, 4.69, 1113 | −1.55 |

Länsimetro lists the [Koivusaari entrance](https://www.lansimetro.fi/asemat/koivusaari/) and [both Lauttasaari entrances](https://www.lansimetro.fi/asemat/lauttasaari/). Lauttis sits at the corner of Kauppaneuvoksentie and Otavantie.

- [Sotkatie photograph](https://commons.wikimedia.org/wiki/File:Koivusaari_metro_station_entrance_(Mar_2017).jpg) shows a curved roof over a glass corner. The game fits a ribbed canopy to the recess and adds a second M where the corner hides the door. The return shifts one metre west and one south to follow the setts.
- [Gyldénintie photograph](https://commons.wikimedia.org/wiki/File:Entrance_to_Lauttasaari_metro_station_on_Gyldenintie_in_February_2025.jpg) shows pale piers, dark cladding and a glass awning. The door sits along the wall from the mapped corner.
- [Lauttis photograph](https://commons.wikimedia.org/wiki/File:Lauttasaari_metro_station_(Helsinki,_Finland)_shopping_centre_(B)_entrance_Mar_19,_2024.jpg) shows a dark shopfront and red fascia. The packed point lands on grass. Moving 25 cm west puts the walker on setts.

The photographs informed original geometry. No photograph ships with the game. The glazed panels are opaque. The building shells, slopes, patchy grass at the thresholds and collision footprints remain as compiled. Koivusaari uses the dry terrain minimum. These dimensions are visual estimates. Entry and exit use the existing discrete transfer.

## Street replay

Run the following checks with the expanded city, metro enabled in the city manifest and the private packs under `.local`. The replay serves each pack through a browser request override and leaves the installed pack intact.

```sh
npm run build
for pack in kulosaari lauttasaari koivusaari; do
  METRO_FILE=.local/metro-$pack/metro.rc node --test tests/metro-entrances.test.mjs tests/metro-map.test.mjs
done
.venv/bin/python qa/metro_west_streets.py
```

The [headless replay](../qa/metro_west_streets.py) starts the street client with each exit point, checks the entry prompt, walks six seconds, turns and walks back. Each step must land on open paving. The nine- and ten-stop packs passed at both quality settings. The 15 Hz run starts at noon and the 60 Hz run at 22:30. Each walk covered 10.49 m outward and returned within 4 cm. The rates are simulation steps. The replay excludes underground travel.

The 960 × 540 captures under `.local/captures/metro-west-streets/<pack>/<quality>/` show the exit, the view back and a frontal view seven metres from each sign. Line 12 cab captures use the 100 m mark at noon in both directions. Each camera pose matched across rates.
