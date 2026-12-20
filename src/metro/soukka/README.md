# Soukka street entrances

The [HSL map of 12 August 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/soukka_865x1180_12082024.pdf) shows the change at A between the two local lifts from B and the four platform lifts. C connects through V. See the [station photo register](../../../docs/metro-soukka-access.md#photo-evidence) for both banks, landings and platform views. Compare ALA's December 2022 [street corner](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_0964_screen-300x200.jpg), [plaza](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_1163_screen-300x188.jpg) and [hall](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_1921_screen-300x177.jpg) for the recessed glass entrances and bronze surrounds.

The extent OSM paths supersede the earlier same-face assumption for the deep cars. Ways 1119207184 through 1119207187 connect M to the south doors. Way 1109614272 reaches the north doors at A. The additional south path at A on 1119207188 remains unmodelled. Car spacing allows for the existing 2.2 m cabins.

| Door | OSM approach | Threshold and outer height in metres |
| --- | --- | --- |
| A | 10151373799 to the far end of footway 1116459378 | 31.72 to 31.74 |
| B | 10151373800 about 5 m into pedestrian area 577802575, perpendicular to the east facade | 28.19 to 28.15 |
| C | 10151373770 to the far end of way 1109614255 | 25.59 to 25.53 |

Heights use the extent terrain raster in EPSG:3879 and N2000. The underlying national grid is too coarse to establish sill heights. The B approach, door widths, stair risers and overhead clearances are estimates.

Use `soukkaAccess(station, quality).portals(surfaceKey)` on a single room instance. All three doors share its contact and artwork. Advance the room once per tick. Run `npm run build && node --test tests/metro-soukka-access.test.mjs` to check the isolated crossings, walks and lifts. Public registration, city shell and terrain cuts, and rendered street and cab checks remain open.
