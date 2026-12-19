# Aalto-yliopisto: public passenger spaces

This originally modeled the station in the 12-stop RATIKKA preview. The current, separate campus-street pilot below uses the immutable **16-stop** archive; neither models the whole university complex or the full western metro. It uses the official [HSL station and interchange map, 11 August 2025][hsl], [as-operated entrance descriptions][operator], [ALA drawings and photography][ala] and [Verstas' A Bloc photographs][abloc]. Geometry is authored; the images are references and do not ship.

## Map and direction checks

| Public threshold | Inbound, facing the door towards the platform | Arrival and reverse |
|---|---|---|
| A, Otaniementie 12 / A Bloc, beside university and light rail | A Bloc street gallery → first 17.586 m down bank → A's separate −1 ticket hall under asymmetric daylight slit → westward turn → 27.338 m down bank | East end of the island, facing along the platform westwards. From this landing face east to reverse the route, past the readers and up to A Bloc. |
| B, Tietotie 4 / Datavägen 4 | At-grade ticket hall under the copper wedge → right-hand bend → 34.504 m long bank with a pair of inclined lift tracks to its side → about 75.24 m of walking including a bend at −1 → 11.652 m final bank | West end of the same island, facing eastwards. From this landing face west to reverse through the long gallery and return at B. |
| Through platform | Use the northern side for the westbound direction; the southern side for the eastbound direction. The platform is one island, not two rooms with a shortcut between them. | A and B have different landings over 82 m apart; the halls do not connect at their levels. Both track sides can reach both public stairs. |

Names and door IDs follow the pack (A: n4050038154; B: n4104851062). [The ALA axon][axon] and [section][section] substantiate the intermediate levels. The provisional −16.5 m deck and risks of reading the drawing as a survey are documented in [the west pack notes](metro-west-next.md). The published axis traces are used to size the runs. OSM is not an indoor survey: see refs 489547977 and 489547971 at A; 410197123, 489547958 and 489547964 at B. To maintain comfortable approaches on the packed deck, the combs are fitted horizontally by a few metres rather than claiming exact plan locations. Usable island is 90 m long, not the longer outline formed by joining platform polygons with aprons.

## What to compare in the game

- [A Bloc interior threshold photograph][aentry] and [the photographed campus facade][around-a]: dark opening with a station header, brick flanks, light blade ceiling and retail-side glazing. The game places a new threshold inside the existing Väre/A Bloc scene, and keeps the original tapered Väre massing, library and Line 15. It models the passage between the campus street and the A stairs, not a fully playable second mall exit or A Bloc shop interiors.
- [A low hall angle][ahall] and [A glass and copper soffit][asky]: the light cut and direction of the stairs matter. The game models the real distinction between the street gallery and the separate high, asymmetric lower ticket hall. The service glazing and floor widths are fitted approximations; signage locates the actual street and track direction, but is not a face-by-face sign inventory.
- [Tietotie from the road][bdoor], [the March 2025 approach][march-b], and [B's upper bank][bbank]: low angled canopy, glazed long side and copper soffit meet the entry, not a generic box. The game selectively replaces HSY feature bhsy101769295F for the Aalto preview only, keeping its measured public threshold, original packed collision perimeter, adjacent older building and paved path. The hall is at street height with an HSL machine; the next machine is at the lower end of the first bank, not a second decoration in the street hall. Inclined lift tubes are visible; there is no usable lift service or simulated accessibility path. The long lower B passage is plainer and narrower than either ticket hall.
- [Operator platform photo][platform]: wide grey island, recessed strip lights in a folded perforated Cor-Ten ceiling, warm white flanks and the orange sign ribbon. The game builds these across the whole island with the dark, thin seating units, clear walking aisles and open ends. Finishes and lighting are interpretive; advertising, electric signs and furniture are not a measured inventory.

At the preview boundary westbound trains still arrive and open on the correct side at Aalto; there is no westbound boarding beyond the implemented network. Exact-same-berth reverse-side checks do not imply Tapiola works. At the real station both sides are normally usable for service. The simulation includes the two walkable escalator lanes, with the documented third visual lane where applicable. No unsupported lift, staff-only or new door routes are included.

## Exact 16-stop archive: A campus pavement and B survey blocker

The official [HSL diagram][hsl], [Länsimetro station/accessibility notes][access], [operator maintenance notice][routing], and [Aalto campus maps][campus] agree on two labelled **public** station entrances, both step-free in the real station. At Otaniementie 12, outside campus and indoor A Bloc approaches feed the *same A vestibule* and two separate banks down through the A ticket hall. At Tietotie 4, the low copper portal is a separate street-level B ticket hall. The B descent uses a long bank with two inclined lifts, then a connecting corridor and its final bank/lift approach. The published axon also shows a technical shaft/emergency exit, not a public C. Passenger lifts, the indoor A Bloc arm and B are reference-only in this pilot.

The archive marker is SHA-256 `94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`; the city manifest in it is `8e65766c25c7d3fd07bb1ece2af05d1f5ee5e4807c45da8d596291ed87e8ff9f`. They name different files in the same archive. The loopback pilot requires both the exact city manifest and the two expected station entrance/landing geometries. The original packed tiles, service, platform, north–south street meshes, and release validation are unchanged.

| Door | Real public approach versus archived geometry | Decision |
| --- | --- | --- |
| A campus | Mapped path `w621574011` covers 2.836 m of unblocked original setts from (−6665.086, −1674.702) to door `n4050038154` at (−6665.898, −1671.985). City's loaded Ground resolves +6.690 to +6.680 m, 0.010 m below the fitted +6.69 m sill. Legacy mouth (−6666, −1673) is 1.020 m away; indoor path `w489547978` is a distinct A Bloc approach. Espoo road triangles in the same corridor give +6.914 to +6.941 m; nearby documented spots give +6.657/+6.831 m. Neither is an as-built sill measurement. | Use the unchanged walkable setts and fitted entrance floor; move only A's mouth in the localhost QA pilot. No moved road, invented ramp, unmeasured threshold level or general terrain change. |
| B Tietotie | The 1.894 m documented step-free `w489547949` runs to `n4104851062`; the nearby `w489547948` is a separate stair approach to that same portal. At the real sill near (−6946.544, −1721.102), the city yields +8.861 m and rejects the effective building/surface collision at the retained `bhsy101769295F` perimeter even though the raster itself is not blocked. The Espoo road triangles give +9.456 m, with +9.475 and +9.472 m nearby. The measured spot points +9.536 m (2016, 14.78 m away) and +8.904 m (2020, 24.63 m away) are elsewhere, not the sill. The 2025 photo shows a real level change between the paved landing and the recessed doors, with side rails; the roof/entrance is not flush with the whole pavement. | Do not notch the occupied facade or add a 0.60 m invisible jump; verify the real vestibule sill and dated walking surface before changing B. The legacy +8.89 m position is not validation for the real door. |

Keep the relative vertical design coherent: the ALA section/axon and published historical rail profile support provisional **−16.5 m platform / −17.6 m railhead**, with A's hall at −0.5 m. A 27.338 m lower run is consistent with a roughly 30° escalator; the earlier rounded −20 m deck in that same footprint would be too low and force ~35.5°. ALA's datum and roof heights are not established by the HSL passenger diagram. The modeled +7.46 m above the A hall and +4.21 m above the B hall are visual envelopes, not measured ceilings; don't raise or lower both to disguise a specific sightline mismatch.

Espoo surface probes use the [City interfaces][espoo] CityGML WFS `tran:road_lod2` and surveyed `kanta:Korkeuspiste` in ETRS-GK25 (`25489970,6674590,25490420,6674810`). OSM projected traces derive from ways [621574011][walk-a], [489547978][mall-a], [489547949][walk-b], [489547948][stairs-b] (© OpenStreetMap contributors, ODbL). No feature is inferred from a single raster pixel or an undocumented floor.

The source fit receives only an ordinary forward crossing of the true A sill from loaded, unblocked pavement; no map proxy or skip button participates. The city Stage owns the complete A gallery, banks and lower hall. At the berth the existing station, tracks, signs and dispatch-controlled Metro passengers and cars are drawn in that same native Stage camera and depth pass. The original street actors and clock continue working even when correctly occluded by the station structure. A is not allowed to silently switch to isolated B when its landing is selected during this loopback session.

Native drawing exposed two legacy geometry problems. Raycasting the actual Aalto landmark at three lateral positions and three heights found `bhsy103532949J` bisecting the upper gallery around s=11.4–12.6 m; only that owner's triangles inside the authored corridor are excluded. The rendered ground also rose through the indoor floor and the regular infinite sea drape flooded the below-grade ticket hall. Their local render exclusions are bounded by the enclosing A gallery/shafts and OSM-aligned route. The exact city's terrain samples, worksite status and contact/traffic data are untouched. The outside paving and the physically separate Tietotie door are unchanged.

The first full native browser traversal proved the geometry, clock and Stage ownership mechanically, but was rejected visually: 96.17% of a fixed floor patch showed the global water plane. The final full local 1280 px Chromium/Metal round trip reduced that patch to 0% and kept the original Stage through all 3,550 inside perspective draws: 257 at the mouth, 339 in the upper gallery, 735 at the first bank, 831 in the hall, 1,070 at the lower bank, 202 at the platform throat, and 116 on the platform. No independent Metro or second perspective pass, actor suppression or depth clear was observed. Neither camera angle changed at entrance or exit (3.67 cm / 7.03 cm observed motion, normal walking); the live city clock, Stage, traffic and identity were retained without loading. The route reached the existing −16.5 m island, then returned 2.030 m onto the same +6.69 m original setts. This is a narrow A campus witness, not a combined or public build. CPU checks on the archived tiles cover original pavement and B rejection, both stairs at 15/30/60 Hz and both directions, exact landmark ownership and the bounded water exclusion. To reproduce the separate ordinary-keyboard proof from the exact archive's loopback URL:

```sh
METRO_AALTO_CITY=/path/to/immutable/archive/city node --test tests/metro-aalto-station.test.mjs
.venv/bin/python qa/metro_keilaniemi_a_round_trip.py 'http://127.0.0.1:PORT' --station aalto --whole
```

The native dry loop also found the legacy Väre window and wall owners (`bhsy101792024N windows`, `bhsy101792024N`) directly across the public aperture, and a separate legacy platform end panel and dummy bank across the platform throat. The final matched eye-height captures show a genuine open Väre threshold on approach and the actual signed escalators visible from the platform. The A-only openings preserve the existing island collision, platform height and B art. The original square hardscape, indoor side passage and all absolute roof heights still need work. On the platform-facing capture, the two flat apron floor surfaces still overlap and a slim side opening leaks light. For a future art pass, split floor ownership exactly where the A passage intersects the station end plane, and join the non-walkable sides of the changing passage profile without narrowing the real escalators.

This pilot does not enable live B, a public accessible route, mall interiors, Safari/iPhone parity, or a production release.

## Reproduce

After the Aalto/Keilaniemi art is installed with the private preview pack and generated browser code:

```sh
node --test tests/metro-aalto-station.test.mjs
.venv/bin/python qa/metro_aalto_station.py --web web
.venv/bin/python qa/metro_walk.py --web web --hz 15 --frames 0 1
.venv/bin/python qa/metro_walk.py --web web --hz 60 --frames 0 1
```

The test samples floor/roof and signed belt motion at both graphics tiers; checks 24 door clearances across both tracks, eastbound boarding and westbound alighting, and does not synthesize a beyond-terminus boarding claim. The street walk captures actual first threshold and handoff positions instead of substituting a cinematic camera.

[hsl]: https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/aalto_yliopisto_865x1180_11082025.pdf
[operator]: https://www.lansimetro.fi/asemat/aalto-yliopisto/
[ala]: https://ala.fi/work/aalto-university-station/
[abloc]: https://verstasarkkitehdit.fi/projects/otaniemi-shopping-centre/
[aentry]: https://verstasarkkitehdit.fi/wp-content/uploads/2014/03/AM_VERSTAS_AALTO-UNIVERSITY_25-940x627.jpg
[axon]: https://ala.fi/wordpress/wp-content/uploads/2016/03/OTA_Aksonometria-2016_1_editoitu-1024x724.jpg
[section]: https://ala.fi/wordpress/wp-content/uploads/2016/03/LM-OTA_long-section_1_1000-1024x724.jpg
[ahall]: https://ala.fi/wordpress/wp-content/uploads/2016/03/TU-161104-otaniemen-metroasema-007-screen-1140x1140.jpg
[asky]: https://ala.fi/wordpress/wp-content/uploads/2016/03/TU-161104-otaniemen-metroasema-018-e-screen-1140x855.jpg
[bdoor]: https://ala.fi/wordpress/wp-content/uploads/2016/03/TU-180921-aalto-metro-029-1140x760.jpg
[bbank]: https://ala.fi/wordpress/wp-content/uploads/2016/03/TU-180921-aalto-metro-001-1140x760.jpg
[platform]: https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/24721770277_741221de90_o.jpg

[access]: https://www.lansimetro.fi/asemat/tietoa-asemista/asemien-esteettomyys/
[routing]: https://www.lansimetro.fi/uutiset/kaupunkiliikenne-tiedottaa-aalto-yliopiston-metroaseman-liukuportaat-ja-hissit-yliopiston-ja-pikaratikan-suuntaan-poissa-kaytosta-ma-14-18-10/
[campus]: https://www.aalto.fi/en/campus/campus-maps-addresses-and-opening-hours-in-otaniemi
[espoo]: https://www.espoo.fi/fi/rajapintapalvelut
[walk-a]: https://www.openstreetmap.org/way/621574011
[mall-a]: https://www.openstreetmap.org/way/489547978
[walk-b]: https://www.openstreetmap.org/way/489547949
[stairs-b]: https://www.openstreetmap.org/way/489547948

[yit]: https://www.yitgroup.com/fi/news-repository/uutiset/aalto-yliopiston-asema-toimi-edellakavijana-lansimetron-asemien-rakentamisessa
[around-a]: https://commons.wikimedia.org/wiki/File:Aalto_University_in_the_rain.jpg
[march-b]: https://commons.wikimedia.org/wiki/File:Entrance_to_Aalto_University_metro_station_on_an_afternoon_in_March_2025.jpg

## Separate native Tietotie B pilot (walking, CPU-qualified only)

B is the existing [Tietotie 4 route](https://www.lansimetro.fi/asemat/aalto-yliopisto/): its own recessed door, hall, upper bank, long lower corridor and second bank into the same −16.5 m island as A, not the same ticket hall. The [HSL plan](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/aalto_yliopisto_865x1180_11082025.pdf) and [architect's sections and photo](https://ala.fi/work/aalto-university-station/) establish that topology. Intermediate levels and widths in the authored passage remain fits, not measured as-built dimensions or a functioning lift route.

The pilot uses [the longer original paved public approach](https://www.openstreetmap.org/way/489547946) and [the short final footway natively adjoining it](https://www.openstreetmap.org/way/489547949), which stay clear across all sampled body-width lanes and join the actual recessed door n4104851062. The same section of the frozen city has +8.884 m setts at the elbow and +8.861 m at the tagged sill; the native +8.870 m fitted sill does not replace these. The ordinary city walk surface continues unchanged. The alternate [four-step shortcut](https://www.openstreetmap.org/way/489547948) remains outside this qualification: it drops 0.145 m in the frozen terrain, while the municipal ordinary-road polygon bridges that stair near +9.47 m. Modeling the photo's four risers against that conflicting alignment would require a verified upper landing. No broad terrain or road correction is applied.

The only contact edit is the narrow notch in the true packed bhsy101769295F face, applied identically to its four existing halo copies. The physical route preserves first-person yaw and pitch and hands back to original setts rather than a new scene. The B-specific indoor and waterfront masks are render-only and don't qualify realism or visual fidelity. Existing A and its entrance geometry/contacts, the old island and collision, and both full 34-stop Line 15 directions remain intact. The actual facade and island throats are CPU-raycast from side offsets. Original floor, rail and timetable are not replaced.

Local gate: exact 16-station inventory and loopback ?qa&aalto-b-street. The test metro-aalto-b-native.test.mjs takes METRO_AALTO_B_CITY pointing to the exact archive city folder after the build. This does not enable standalone local browser parity, moving lift, cold Continue, an alternate terrace/stair approach, A-to-B cross exit, or public release.
