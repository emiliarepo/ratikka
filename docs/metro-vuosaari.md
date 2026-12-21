# Local Vuosaari branch

Run the supplement against the pinned source directory and the decoded geometry20 service via the command below. Keep the output outside the public city.

```sh
python -m compiler.metro_vuosaari .local/sources .local/geometry20/metro.rc /tmp/vuosaari.json
python -m pytest -q tests/test_metro_vuosaari.py
```

The two tracks follow OSM relations 2390282 and 2390310. The fork uses the last eastbound and first westbound samples of geometry20. The supplement overlaps the trunk through Itäkeskus. Splice at those exact samples and match the original HSL date and trip ID. The first and last covered sections include the overlap. Use the existing trunk for junction rendering. The source hashes and week come from [central.json](../sources/metro/central.json). See [source inventory](sources.md) for licences.

The rail profile interpolates provisional levels in N2000. The open track anchors use the L4133F 2 m terrain samples near both portals, the bridge abutments and the station approaches. Water samples under the bridge do not describe the deck. Puotila's buried rail height is an estimate allowing a hall above the platform. No surveyed rail levels, structural clearances or terrain cuts are certified here. The terminal has staggered H0040 and H0041 stopping centres. The local island extends both edges to a common end plane for the station frame. Verify its end barriers against site evidence before release.

The local service uses the original GTFS times. The shared motion model can lengthen the short first interval to fit acceleration, braking and dwell. A through service needs one common clock for that adjustment.

## Play and verify

After `npm ci`, run `python qa/metro_vuosaari.py /tmp/vuosaari.json` and open the printed loopback address. Choose a station with 1 to 4, walk with WASD, turn with arrows or click for mouse look. T waits for the next train and places you beside a door. E calls or rides a lift, boards or alights. C starts driving on the nearer departing side. Space controls doors, W applies power, S brakes and V switches saloon and cab views.

Run `VUOSAARI_FILE=/tmp/vuosaari.json node --test tests/metro-vuosaari.test.mjs` after compilation. The fixture tests physical boarding and alighting on each leg. It also starts aboard an arriving train and walks from the alighting position through the lifts to each mapped threshold, then back to the island for a return departure at both rates. T positions the passenger beside the departing train. The tests additionally climb and descend each platform stair or escalator bank. They exercise MetroJourney and the shared timetable. They do not prove the route beyond the local aprons.

## Station evidence

On 20 December 2026 I followed the station links from [HSL’s map index](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat). All four diagrams were available. The branch PDFs match the links from the [operator](https://kaupunkiliikenne.fi/liikennointi/metrolla/metroasemat/). The HSL drawings determine entrances, accessible connections, transfers and platform labels. OSM positions and the north arrows set the orientation. Photos guide the finishes. All dimensions above the Rastila and Vuosaari tracks remain provisional because the ground raster samples the cutting below the ticket halls.

The [Itäkeskus diagram, February 2026](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/itakeskus_865x1180_02_2026.pdf) shows step-free A/B at the bus terminal and C/D at Itis. A serves light rail 15 at bays 31 and 32. B serves bus 98 at bay 14. The shared station owner controls these entrances. This supplement uses the existing island geometry at the join.

The branch diagrams mark all eight entrances as step-free. The local signs use the daytime transfer table. The numbers below are bus bays or stop codes. HSL gives no Metro face numbers at these three stations. The GTFS stop codes identify calls internally.

| Station | A | B | C |
| --- | --- | --- | --- |
| Puotila | H4299 | H4298 and H4343 | — |
| Rastila | 1 | 2 and replacement bay 4 | No daytime transfer listed |
| Vuosaari | 11–16 | No daytime transfer listed | No daytime transfer listed |

Rastila’s drawing still names Tapiola and Matinkylä westbound. Vuosaari’s drawing shows westbound arrows at both faces. The pinned timetable uses H0041 for arrivals and H0040 for departures on the retained trips. The branch keeps the dated service and does not infer extra departures from the arrows. The transfer signs do not claim service beyond the diagrams or assign the night stops without an explicit exit.

### Puotila

[HSL, 11 August 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/puotila_865x1180_11082025.pdf). East A opens to Puotilan metrotori. West B opens to Vanhanlinnantori. Both descend from level 0 to −1 by lift and stairs with an escalator. The dark ceiling, edge lighting, concrete pavilions and daylight bands follow the photos. The coloured glazing and artwork remain incomplete.

Compare [A](https://commons.wikimedia.org/wiki/File:Puotila_metro_station_%28Helsinki%29_eastern_entrance_April_2023.jpg), [B](https://commons.wikimedia.org/wiki/File:Puotila_metro_station_%28Helsinki%29_western_entrance_April_2023.jpg), [ticket hall](https://commons.wikimedia.org/wiki/File:Puotila_metro_station_%28Helsinki%29_upper_level_April_2023.jpg), [stair, lift and escalator](https://commons.wikimedia.org/wiki/File:Puotila_metro_station_escalators_April_2022.jpg), [daylight openings](https://commons.wikimedia.org/wiki/File:Platform_area_at_Puotila_metro_station_on_an_evening_in_August_2024.jpg), [reverse platform view](https://commons.wikimedia.org/wiki/File:Puotila_metro_station_platform_level_%28Helsinki%2C_Finland%29_Feb_11%2C_2026.jpg).

### Rastila

[HSL, 10 August 2020](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/rastila_865x1180_082020.pdf). West A and B share the upper hall and escalator approach. East C has a stair and lift tower. Both ends link level 1 to 0. The west lift group needs field confirmation. OSM shows two nearby nodes, 3215374587 and 12616301323, with different level tagging. The local model has one west car. Check the actual number before release.

Compare [west entrance](https://commons.wikimedia.org/wiki/File:Rastila_metro_station_%28Helsinki%29_western_entrance_April_2023.jpg), [hall](https://commons.wikimedia.org/wiki/File:Rastila_metro_station_%28Helsinki%29_upper_level_April_2023.jpg), [escalator approach](https://commons.wikimedia.org/wiki/File:Entrance_to_escalators_at_Rastila_metro_station_in_July_2023.jpg), [C](https://commons.wikimedia.org/wiki/File:Rastila_metro_station_%28Helsinki%29_eastern_entrance_April_2023.jpg), [east stairs and lift](https://commons.wikimedia.org/wiki/File:Rastila_metro_station_%28Helsinki%29_stairs_and_elevator_April_2023.jpg), [platform](https://commons.wikimedia.org/wiki/File:Platform_at_Rastila_metro_station.jpg), [canopy and train](https://commons.wikimedia.org/wiki/File:Rastila_metro_station_April_2022.jpg).

### Vuosaari

[HSL, 6 February 2023](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/vuosaari_865x1180_06022023.pdf). East A faces the bus connection and B the north side. West C opens onto the bridge. Both halls connect level 1 to 0. The eastern pair of lifts and west car use approximate clearances. The [city escalator plan](https://www.hel.fi/static/public/hela/vipaU75001VH1_Toimitusjohtaja/Suomi/Paatos/2020/Kymp_2020-12-29_159_Pk/D3059873-4290-C62F-9696-76A910000000/Liite.pdf) identifies two escalators at A/B and one at C. OSM node 13619968695 connects the level 1 corridor 45877278 to the level 0 footway 45875933. B needs that separate street lift in addition to the pair serving the platform. Its lower threshold uses the nearby ground level of 8.1 m. Confirm the exact vestibule shape and the exterior stair link on site.

Compare [east entrance](https://commons.wikimedia.org/wiki/File:Vuosaari_metro_station_eastern_entrance_%28Helsinki%29_April_2023.jpg), [east escalators](https://commons.wikimedia.org/wiki/File:Vuosaari_metro_station_eastern_escalators_%28Helsinki%29_April_2023.jpg), [east ticket hall](https://commons.wikimedia.org/wiki/File:Vuosaari_metro_station_eastern_ticket_hall_%28Helsinki%29_April_2023.jpg), [C approach](https://commons.wikimedia.org/wiki/File:Vuosaari_metro_station_western_entrance_%28Helsinki%29_April_2023.jpg), [west lift and stairs](https://commons.wikimedia.org/wiki/File:Vuosaari_metro_station_western_escalators_%28Helsinki%29_April_2023.jpg), [platform trusses](https://commons.wikimedia.org/wiki/File:Platform_area_at_Vuosaari_metro_station_on_an_afternoon_in_August_2022.jpg), [reverse direction](https://commons.wikimedia.org/wiki/File:Vuosaari_metro_station_April_2022.jpg), [roof exterior](https://commons.wikimedia.org/wiki/File:Vuosaari_metro_station_outside_%28Helsinki%29_April_2023.jpg).

## Local terrain check

The command-line supplement adds `surroundings` to the branch data. The parent can still call `compile_vuosaari` without scenery. The local mesh samples MML L4133F at 5 m spacing and clips the cells crossing the rail envelope. The first Puotila cab inspection found a triangle spanning the tunnel mouth even though its vertices cleared both rails. The ground test now checks the full height range of the cell containing each rail sample. The raster hash is in [base.sha256](../sources/extent/base.sha256).

The surrounding OSM ways retain their IDs. The local renderer approximates building heights from levels and uses a two-storey fallback. It draws nearby roads as strips and omits the station cores to avoid placing roads through the halls. Street widths, building finishes, bridge decks and connections beyond the aprons still need the full city fit. These local meshes are separate from the public city.

## Street decks and hall finishes

[approaches.ts](../src/metro/vuosaari/approaches.ts) lists the paving, bridges and open canopies around each hall. Widths, piers and railings are approximate. The [Mellunmäki notes](metro-mellunmaki.md#street-decks-and-hall-finishes) explain the shared parts and the walking check.

| Station | Mapped ways |
| --- | --- |
| Puotila | squares at A and B, canopies 239050576 and 485832229 |
| Rastila | footbridges 23278958 and 34843852, paths 23278963 and 34843851, Matkailijansilta 34843863, canopy 621758868 |
| Vuosaari | Ulappasilta 110982526 and 23278248, footway 110449396, steps 95032070, canopy 95094232 |

Rastila's west hall floor is at 13.1 m, not the 14.2 m estimated by the supplement. The surveyed streets around it lie between 12.4 and 13.4 m, and photographs show level doors. The hall floor has no published survey. Collision for the packed canopy at Puotila B still blocks walking under it. Bridge abutments, Rastila's bicycle parking and Vuosaari's kiosk remain unmodelled.

## Thresholds and local verification

The approach slabs follow the first stretches of these OSM ways. Their rectangular widths, support positions and paving remain approximate.

| Station | A | B | C |
| --- | --- | --- | --- |
| Puotila | 1010509367 | 981878382, 1010508824 | — |
| Rastila | 480348768 | 92663798 | 92663810 |
| Vuosaari | 48509370 | 45875933 | 167534468 |

At Vuosaari the 42 steps on way 40126431 rise from the B approach to the bridge by A. The local fit straightens the flight between its mapped ends. The 15 Hz walk initially caught on the last tread. The regression route now crosses the upper landing, enters A and returns to B at both rates. The movement model treats each stair flight as an incline.

The local tests exercise cab power with the doors open, departure after closing, rejection of a door command at speed and braking at all six departures at 15 and 60 Hz. The WebGL check on Apple M1 Max covered the eight exterior approaches, the platform approaches and cab and saloon views on all three legs in both directions. Two cold starts after increasing the loopback server backlog reached the playable scene. Keyboard checks covered boarding at Puotila and Vuosaari and closing the doors in the Rastila cab.

The second WebGL pass checked the view from each hall toward the stairs and back toward each exit. It exposed an open end wall and a tunnel cap flush with the Puotila floor. The rear glazing, concrete walls and recessed cap now close those gaps. The Rastila rock cut follows the north side shown by HSL.

Remaining visual work includes the bridge surroundings and cut faces near the portals. The local scene omits street traffic. It cannot verify the shared city terrain, through trains or the selector. No public activation or city build was part of this check.
