# Soukka street entrances

The [HSL map of 12 August 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/soukka_865x1180_12082024.pdf) and [Länsimetro](https://www.lansimetro.fi/asemat/soukka/) place A on floor 2. B and C both use floor 1 at different ends of the station. The street plan places C northwest of A and B. The perspective diagram points north towards the upper left.

## Passenger routes

- Four lifts connect M directly to A. OSM ways 1119207184 through 1119207187 approach from the south at M. At A, 1109614272 reaches the north face. Way 1119207188 follows the south face and turns north around the west end of the bank. The model opens both faces at A. The one-way traces support separate approaches. They do not establish door timing or whether passengers may enter from both sides.
- The two local lifts and the turning stair connect B to A. Change at A for M. The deep cars pass behind a solid wall at B. The pedestrian polygon 577802575 supports a wider paved approach along the east facade. Its exact centreline is an estimate.
- Two vertical lifts connect M to V beside the short escalator bank. Turn towards the two inclined cars for C. The landing turns towards the street along 1109614254. The entrance has two openings under one canopy. Their modelled centres are 4 m apart. Only the first has a mapped node.

| Door | Street approach | Sill and outer height in metres |
| --- | --- | --- |
| A | 10151373799 along footway 1116459378 | 31.72 to 31.74 |
| B | 10151373800 about 5 m into plaza 577802575 | 28.19 to 28.15 |
| C | 10151373770 along way 1109614255 | 25.59 to 25.53 |

The heights use N2000. Small windows of the national 2 m raster `metro/L4131E.tif` passed the ground checks after bilinear sampling on the local metre grid. The largest differences on a 41 by 41 sample grid per apron were 6 cm at A, 10 cm at B and 10 cm at C, rounded. These are source estimates. They do not verify the final packed tiles or establish surveyed sill heights.

## Photo checks

See the [photo register](../../../docs/metro-soukka-access.md#photo-evidence) for both banks and the platform. ALA's December 2022 [street corner](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_0025_screen.jpg), [plaza](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_1163_screen.jpg) and [hall](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_1921_screen.jpg) show the bronze returns, inset glazing and blue bands. Compare the operator's [glass shaft](https://www.flickr.com/photos/lansimetro/53411921955/) and [platform lobby](https://www.flickr.com/photos/lansimetro/53411922245/) of 20 December 2023.

At C, compare the [paired doors](https://www.flickr.com/photos/lansimetro/52515637247/), [canopy](https://www.flickr.com/photos/lansimetro/52516112131/) and [street side](https://www.flickr.com/photos/lansimetro/52516112041/) of 10 November 2022. Tony Hagerlund's December 2022 [upper landing](https://hagerlund.net/sites/default/files/images/joukkoliikenne/soukan-metroasema/soukan_metroasema_37.jpg) and [descent](https://hagerlund.net/sites/default/files/images/joukkoliikenne/soukan-metroasema/soukan_metroasema_38.jpg) show the grille and suspended lights. Compare the operator's [opposite view](https://www.flickr.com/photos/lansimetro/53411922005/) and [header](https://www.flickr.com/photos/lansimetro/53411477576/) of 20 December 2023.

The reverse view of B's local doors, stair turn, tactile paths and exact glazing dimensions still need field confirmation. The lamps, signs and paving are illustrative. Open vestibules use clear passages between fixed glazed returns.

## Integration

Use one room for station 2000109. The existing `soukkaRoom` always closes the street. For a fitted room, load the two hydrated tiles named in `soukkaTileKeys` and call `soukkaAccess(station, quality, tiles)`. If a known facade crosses a doorway, use `await prepareSoukka(station, quality, tiles, shells)`. Each shell needs a door label, owner ID, source face count and SHA-256 digest of its original triangles. Only the matching doorway prisms may remove render faces. The repository has no approved production shell fingerprints yet.

Check `room.fit` before registration. A failed check leaves opaque doors, indoor circulation and an empty portal list. Checks cover floor alignment, local terrain height, apron obstructions, and mesh intersections at the entrance and hall. The 18 cm apron tolerance allows for coarse elevation samples. The room validates replacement tiles again and rejects a changed fit. Keep the existing room closed if the city changes.

Register `room.portals(surfaceKey)` together. Use `StreetPortals.componentsAt` for the shared walk, update, terrain, and disposal hooks. Advance support once per simulation tick. The two C apertures share one map entry. No public registration or flag change is included.

After compilation, run `node --test tests/metro-soukka-access.test.mjs`. The fixture covers all ten cars, both C apertures, lift-only returns, the stair and escalators at 15 and 60 Hz. It checks empty shafts, moving cars, wrong floors, glazing, clearance, bounded facade cuts and invalid tiles. The final city, rendered signs, keyboard and touch controls, cab views and street comparisons remain unverified in this pass.
