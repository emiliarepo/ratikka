# Soukka / Sökö indoor access

The [HSL asemakartta dated 12 August 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/soukka_865x1180_12082024.pdf) and [Länsimetro](https://www.lansimetro.fi/asemat/soukka/) establish the public floors. North points left and slightly up in the perspective. The street plan places C northwest of A and B. The [existing hall](metro-ala-platforms.md) runs towards Matinkylä with C at its start.

## Route and fit

Coordinates are approximate local metres east and south from the extent OSM extract. The packed December 2026 island sets both screen axes. The OSM level tags differ from HSL floor names.

* **Soukantori A, floor 2.** From either boarding edge, follow crosswalk 1109614224 towards the southeast lobby. Four lifts at nodes 10151373793 through 10151373796 connect M directly to A. The mapped line of cars runs along the track. The model opens the deep cars south on M and on both sides at A. See the [revised approach traces and fitted heights](../src/metro/soukka/README.md). The hall turns towards door 10151373799 at (−15301.8, 3119.5).
* **Soukantie B, floor 1.** Door 10151373800 at (−15283.3, 3130.0) leads west to two local lifts at 10151373797 and 10151373798. The alternative stair turns from north to west at the landing on ways 1109614258, 1109614260 and 1109614257. Change at A for M. The four deep cars skip B.
* **Yläkartanontie C, floor 1.** From crosswalk 1109614225 take the short three-lane bank on ways 1109614233 through 1109614235 or the two vertical lifts at 10151373731 and 10151373736. Turn right on V. Ways 1109614245 and 1109614246 trace two inclined cars beside three escalators on 1109614247 through 1109614249. The middle trace runs from (−15403.4, 3084.3) to (−15431.3, 3013.6). Turn right again towards door 10151373770 at (−15419.6, 3002.6).

The [design platform](metro-kivenlahti-track.md) is −13.70 m. [Rautatietekniikka 2/2023, p. 11](https://bin.yhdistysavain.fi/1605615/Kk09MUFRV3SVXpEB0mDn0ZNIu5/Rautatietekniikka%202-2023_harva.pdf#page=11) describes about 45 m below ground. The fitted model rises 45.42 m to A, 39.29 m to C and 5.8 m to V. B is 3.53 m below A. The two banks run 11.5 m and about 76 m in plan. Car bays are 2.2 m wide for vertical lifts. Escalator centres are 1.8 m apart. These estimates widen the mapped traces for the existing car and tread meshes. The hall roofs use the 4.19 m platform portal height. Lane directions, door faces, stair risers, ceiling profiles and threshold heights need field checks. No surveyed N2000 street fit is implied.

## Photo evidence

Dates for [Länsimetro's album](https://www.flickr.com/photos/lansimetro/albums/72177720307605004/) follow the photo metadata. ALA and Tony Hagerlund published their galleries in December 2022.

| Space | Views to compare |
| --- | --- |
| Soukantori | ALA's [street facade](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_0025_screen-300x194.jpg) and [ticket hall](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_1921_screen-300x177.jpg), the operator's [four lifts](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/soukka-karuselli-03_netti.png) and [glass transfer shaft](https://www.flickr.com/photos/lansimetro/53411921955/) on 20 Dec 2023. The B stair turn and the two local lift door faces still lack clear reverse views. |
| C | 10 Nov 2022 [side](https://www.flickr.com/photos/lansimetro/52516112041/), [canopy](https://www.flickr.com/photos/lansimetro/52516112131/), [front](https://www.flickr.com/photos/lansimetro/52515637247/), [incline head](https://www.flickr.com/photos/lansimetro/52516660693/) and [looking down](https://www.flickr.com/photos/lansimetro/52516380649/). Compare [the reverse view](https://www.flickr.com/photos/lansimetro/53411922115/) on 20 Dec 2023. |
| V and M | Hagerlund's [short bank](https://hagerlund.net/sites/default/files/images/joukkoliikenne/soukan-metroasema/soukan_metroasema_7.jpg), [turn on V](https://hagerlund.net/sites/default/files/images/joukkoliikenne/soukan-metroasema/soukan_metroasema_10.jpg) and [long bank](https://hagerlund.net/sites/default/files/images/joukkoliikenne/soukan-metroasema/soukan_metroasema_14.jpg). Compare [bronze lining](https://www.flickr.com/photos/lansimetro/53411922235/) and [comb plates](https://www.flickr.com/photos/lansimetro/53411922210/) on 20 Dec 2023. |
| Platform | 10 Nov 2022 [partition](https://www.flickr.com/photos/lansimetro/52516591660/), [reverse through the doors](https://www.flickr.com/photos/lansimetro/52516113381/), [train side](https://www.flickr.com/photos/lansimetro/52516113086/) and [island](https://www.flickr.com/photos/lansimetro/52515638332/). Compare [lift lobby](https://www.flickr.com/photos/lansimetro/53411650458/) on 20 Dec 2023. |

## Isolated integration

Construct `soukkaAccess(station, quality)` once for 2000109 to keep the street closed. See the [tile and facade checks](../src/metro/soukka/README.md#integration) for fitted entrances. Pass its `openings` as the fourth argument of `alaHall` only for that instance. The default screens stay closed. Mount `group`, supply `walk` to the mapped journey and call `update(seconds)` for the moving steps. Use `advanceWalkSupport` once per simulation tick for the cars and belt drift. Dispose the room with the station.

Run `npm run build && node --test tests/metro-soukka-access.test.mjs tests/metro-ala.test.mjs tests/metro-espoo.test.mjs`. The CPU test walks both directions at 15 and 60 Hz. It checks all cars, each escalator lane, the fixed stair, both boarding sides, the screen handoff, empty shafts and sampled body, head and train portal clearance. It uses separate starts at the two island ends. No public registration, city bake or activation is included. The isolated fixture uses synthetic tiles and a test facade. The open screen passages omit glass door leaves. Rendered comparisons, cab views and tunnel clearance beyond the portals remain open.

## Kivenlahti loopback ride, 20 December 2026

Use the [Finnoo setup](metro-finnoo-access.md#kivenlahti-loopback-ride) with both pinned supplements. Choose Monday noon, M1 from Matinkylä towards Kivenlahti. Alight at Soukka. At the northwest end take the vertical lift to V, turn towards the inclined lifts and ride to C. Return the same way. Follow the platform to the southeast end, ride a deep lift to A, then call a local lift and ride down to B. Return via A to M and board a westbound train.

Chromium on Apple M1 Max Metal completed the journey at 15 and 60 Hz simulation steps using the live lift buttons. Both runs arrived on 1122 and reboarded 1137. All three street approaches showed the closure hint. The loopback uses opaque doors and stops movement before the sills. The normal release keeps the platform screens closed.

Compared the shared HSL sheet and operator and passenger photos above with the platform, both banks, transfer and upper halls. The bronze lining, light field and C bank turn are recognisable. Reflections, glazing and lift headers remain simplified. No exterior fit or street access is implied.
