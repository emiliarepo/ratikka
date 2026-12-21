# Matinkylä street fronts

Client fronts for all five entrances, 21 December 2026. Layout follows the [HSL station map dated 17 June 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/matinkyla_865x1180_17062024.pdf). [`street-view.ts`](../src/metro/matinkyla/street-view.ts) dresses edges of the packed building rings with the shared [`street-front.ts`](../src/metro/access/street-front.ts). Collision outlines and walking floors stay as described for the [east](metro-matinkyla-east.md) and [west](metro-matinkyla-west.md) halls.

## Evidence

| Front | Photographs | Drawn |
| --- | --- | --- |
| A, Suomenlahdentie | [Under the road deck, May 2018](https://commons.wikimedia.org/wiki/File:Citypy%C3%B6ri%C3%A4_Iso_Omena_Espoo_050518.jpg) | Concrete deck edge with a railing, round columns, the station band below it and retaining walls that step down with the bank |
| B, Piispansilta | [Street view](https://commons.wikimedia.org/wiki/File:Street_view_of_Iso_Omena.jpg), [July view](https://commons.wikimedia.org/wiki/File:Piispansilta_in_July_with_Iso_Omena.jpg) | Horizontal metal blades above glazed shops and a canopy |
| C, bus terminal | [Extension, May 2016](https://commons.wikimedia.org/wiki/File:Iso_Omena_extension,_May_2016_(1).jpg) | Pale sheet with scattered dark and orange window slots over a glazed base |
| D and E, hotel | [E from the street](https://commons.wikimedia.org/wiki/File:Western_entrance_to_Matinkyl%C3%A4_metro_station.jpg), [the lobby, November 2025](https://commons.wikimedia.org/wiki/File:Western_entrance_to_Matinkyl%C3%A4_metro_station_in_November_2025.jpg) | Grey split-face stone, dark glazed side lights, a clerestory and a deep dark canopy |

The free-standing M cubes stand clear of the walking lanes. D is assumed to match E, as no exterior photograph of D was found. The low building `bw1188039389` beside C is drawn as a glazed box from the 2016 view. Bay widths, blade pitch, window positions and canopy depths are estimates. The deck edge at A is fitted to the end of the mapped underpass, and its column spacing is estimated.

## Fit

Iso Omena, `bw8034765`, draws as plain sheet through `fitMatinkylaTile`, because the generic office windows suggested eight storeys. The packed height of 26 m still looks taller than the photographs. That belongs to the city bake.

Both ticket halls share jointed stone sheets from [`stone.ts`](../src/metro/matinkyla/stone.ts). The shared [`floor-guide.ts`](../src/metro/stations/floor-guide.ts) lays ribs from every door to the escalators and lifts. Their exact lines are estimates. The bands above the lifts sit clear of the call displays. The tile border at world z = 1152 m crosses the upper western hall, and its 5 m terrain skirt used to hang through the ceiling. The local terrain cut now removes the skirt inside the hall outline.

Use `qa.metro_outer_views` for the street frames. Check A from (−11410, 8.8, 1111), B from (−11424, 14.4, 996), C from (−11580, 10.3, 1055) and E from (−11636, 10.2, 1173).
