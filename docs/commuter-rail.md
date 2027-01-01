# Commuter rail

Use this when you work on the I and P trains, the railway they run on, or their stations. For the steps of finishing one station, follow the [station skill](../.agents/skills/station-work/SKILL.md). The HSL diagrams and layout notes for all 24 Ring Rail stations are in [Ring Rail stations](ring-stations.md).

## Where things are

| Part | Client | Compiler |
| --- | --- | --- |
| Railway geometry, stations, lifts and platform boards | `src/stations/rail` | `compiler/rata.py`, `compiler/regional_rail.py`, `compiler/ring_*.py` |
| The Sm2, Sm4, Sm5 and Sm7 trains, their cabs and saloons | `src/vehicles/commuter` | |
| Which type runs on a line, and its length | `src/vehicles/train-type.ts` | |
| Helsinki Central tracks and platforms | `src/town/landmarks/yard` | `compiler/yard.py` |
| Helsinki Central platform signs and clocks | `src/town/landmarks/central-tracks` | |
| Helsinki Central halls: plan, shell and inside | `src/town/landmarks/asema/hall-plan.ts`, `asema/index.ts`, `src/stations/rail/central-hall.ts` | |
| People in the Central halls and on the platforms | `src/life/central-passengers` | |
| Ilmala depot | `src/stations/rail/depot.ts` | `compiler/rail_depot.py` |

I and P trains run in the tram session as stock `sm5`, so they share its clock, saves and controls. The railway is added to an existing city with `python -m compiler.ring_city BASE NEW_CITY .local/ring.json PBF`. See [rebuilding](rebuilding.md).

## Service

The two lines circle Helsinki–Airport–Helsinki in opposite directions.

- **Helsinki.** I leaves from track 1 and P from 17. They arrive at 2 and 18. HSL's feed gives only a range here, so these are assigned berths in the right group of tracks.
- **Pasila.** I uses platform 2 out and 10 back. P uses 11 out and 1 back. The exact fit is a simulation choice.
- Trains keep their own length and 4.8 m apart and have fleet numbers 1–81.

A fresh drive takes the place of a train already at the same berth. At a
through station, two services can use different stop codes and numbers for
one track. At Leppävaara the L train calls at 4 and the A train can wait
on the same rails under 3–4. The session checks the distance between the
stopping marks along the track and across it, including the height.

The Sm5 has 2,000 kW, weighs 132 t and is limited to 160 km/h by design and to the mapped limit on the track. Door centres are at ±4.95, ±12.45 and ±27.55 m. The game has no train protection system, and the JKV panel only shows the current limit.

## Train types

Route data says `vehicle: "sm5"` for every commuter train. The type of each run comes from the table in `coupling.ts`, so a new type needs no city build. `run.stock` holds it, and `stockOf(route, train)` reads it. `lineStocks(line)` lists the types of a line: Sm4, Sm7 and Sm2 on R and Z, Sm4 on D and T, and Sm5 on the rest. `unitLength(stock)` gives the length over couplers.

One builder draws every type. A type is data plus three drawing functions:

| File | Holds |
| --- | --- |
| `interior.ts` | Car lengths, doors, windows, stairs, seats and aisle. Walking, seats, the camera and the drawing all read it |
| `sm2.ts`, `sm4.ts`, `sm5.ts`, `sm7.ts` | Bogies, bellows, doors and saloon colours, and how the car sides and roof are painted |
| `sm2-face.ts`, `sm4-face.ts`, `sm5-face.ts`, `sm7-face.ts` | The shape of the nose, and the face drawn on it |
| `finish.ts`, `sm2-print.ts`, `sm4-print.ts`, `sm7-print.ts` | The print sheet: signs, marks, stripes and the view through the windows |

To add a type, write those four, add it to `trains`, `lineStocks` and `trainTypes`, and name its trains in `coupling.ts`. A type can have any number of cars.

| Type | Meshes, seen from outside | Triangles far away and close up |
| --- | --- | --- |
| Sm2 | 10 | 6,000 and 15,700 |
| Sm4 | 10 | 7,000 and 16,000 |
| Sm5 | 20 | 10,500 and 24,400 |
| Sm7 | 20 | 8,200 and 22,200 |

### Trains of several units

`src/vehicles/commuter/coupling.ts` holds the type and the length of the trains. Its table says which train left Helsinki, or came in, on each line at each time from Tuesday 15 to Sunday 20 December 2026. The source is Fintraffic's [train compositions](sources.md#commuter-train-lengths).

- Sm5 trains mostly have two units in the weekday rush and one at other times. U has two at weekends too, and one U each weekday has three. A has one long train out and one in.
- Every Sm7 ran alone. On weekdays 14 of the 80 or so R trains and a third of the Z trains are Sm7s, always at the same departures.
- R mostly has two Sm4 units, and three or four in the rush. Z has one to three, and D has three. T has one on weekdays. It has two at weekends, but its platforms are too short for them.
- Eight weekday trains in the rush are three Sm2 units: R into Helsinki at 7:19, 8:04 and 8:29 and out at 15:30, 16:10 and 16:26, and Z in at 8:24 and out at 16:35. They were the same on every weekday from 15 to 23 December, but Z at 8:24 had two units on two of those days. An Sm2 goes to the depot after its trip and comes from there, so the game does not join it to the next departure.
- The compiler guesses which train goes out again from Helsinki. For 16 of the 124 weekday R, Z, D and T trains the next real one is of another type. Those stay as they came, so that no train changes its type at the platform.
- A train gets its units for a whole trip from Helsinki and back. They join and leave at the platform there when the next trip begins, and the game does not show the shunting.

A train is only as long as every platform on its way. `measureDecks` in `src/core/decks.ts` measures the platforms on the map when the game starts, which takes about 40 ms, and gives each stop its `deck`: metres of platform behind the stopping place and ahead of it. A coupled train may draw up or stop short so that all its doors have a platform. `shiftAt` says how far. At Helsinki the first unit stands where a single one does.

A, E, H, L, U and Y have room for two units everywhere, and R, Z and D for four Sm4 units. I, K, P and T do not in the map of version 2.12, which has only about 40 m of platform on each side of the stopping place at Kannelmäki, Vantaankoski, Malmi and Pukinmäki. `compiler/ring_north.py` now moves the edge to the track along the whole mapped platform, so they get two units with the next map. Many platforms are mapped in several pieces: list every piece in `PLATFORMS`, except those that stairs go down through, as at Louhela.

`s` is always the place of the whole train in the timetable. `unitsAt(route, train)` gives each unit a place, a number and lamps of its own, and everything that is drawn or bumped into uses that. `Session.car` is the unit that the player is in. Each unit is a separate vehicle, so it costs what a single train did.

Prams and wheelchairs still wait where the doors of a single unit open, so they do not board a coupled train.

## Fixed numbers

Changing one of these moves something else.

| Item | Value | Why |
| --- | --- | --- |
| Platform edge from track centre | 1.78 m in the Sm5 model, 1.80 m in the Central platforms | Clears moving door leaves, which reach 1.705 m |
| Central platform and track bed | +4.10 m and +3.55 m | Fits the street doors |
| Train centre at Central | 42 m north of the buffer | Leaves 4.4 m for the coupler |
| Station frame | (−200, 0, −100), turned 0.052 rad | Everything in the yard is local to it. Travellers attach to the world-aligned group instead, or they turn twice |
| Municipal buildings | `b739969` is replaced. Keep `b740047` and `b880513` | Platform 19 stops at x −147, in front of them |
| Extra sign post | (0.46, −270) in the station frame | The only support the signs add |

### Switches and crossings

The client makes them all from the track lines in the city, in `src/stations/rail/turnouts.ts`. New railways get them without extra data. The compiler may cut a branch up to 1.15 m short of a running line, and the client continues it to where the two would meet.

- A branch leaves on a 300 m curve, as in the Finnish [1:9 turnout](https://aineistot.vayla.fi/api/file/ava/Julkaisut/Liikennevirasto/lo_2012-22_rato_4_web.pdf), with at most 16.7 m on each side of the mapped point.
- A track that a timetable train uses keeps its mapped shape, so trains stay on the rails. Other branches bend towards it.
- Blades, crossings, check rails and sleepers follow from how far the two tracks stand apart. The blades are always set for the main track and do not move.

Railheads are fitted through terrain samples and interpolated under bridges and roofs. All railway heights are estimates.

### Track and platforms from close by

Ultra draws this, and the other levels keep plain shapes and one small picture of the stones.

- **One heap of stones.** `src/render/broken-stone.ts` pours stones of 3 to 6 cm. The relief of the bed is a picture of that heap, and within 4.4 m of the eye `near-track.ts` puts the same stones in the same places as real shapes, the nearest first, as there is room for 13,200. Change the heap, never one of the two alone. They are left out above 3.5 m/s and for an eye more than 2.9 m above the bed, so a ride does not pay for them, and they are laid a little with each picture. The open Metro stretches read the same picture.
- **What lies where.** `HEAPED` in `src/stations/rail/bed.ts` is the height of the bed across a track. It has to stay below the tops of the sleepers. Dust browns the stones beside the rails, and oil blackens them where trains stand at a platform. Welds and fishplates come from the trackbed that the wheels sound on, so a joint is seen where it is heard.
- **Rain and snow.** `exposed` in `exposure.ts` says how much of them reaches a place. It reads the map of roofs that also keeps the platforms dry (`rainFalls`). That map holds no ground and ends 36 m from the eye, so tunnels come from `trainTunnels`: `depthUnder` says how many metres inside a mouth a place lies, `underSky` writes it to each corner of the bed and rails, and `depthMark` adds it to the colour of a sleeper. Snow blows some metres in and thins out. Give new track the same marks, or it is wet in tunnels.
- **Helsinki Central.** On Ultra the railway also draws the tracks of the yard: `withYard` in `central-yard.ts` adds them to the plan of the main line, so they get its switches, welds and near stones. `yardOf` decides it in one place, and the yard then leaves out its own plain rails and sleepers. The stones reach from wall to wall (`FILLED`). `belowGlass` tells how deep below the glass roof a place lies. Tracks there and in tunnels stay dry and keep their dust.
- **Platforms.** `src/render/gpu/paving.ts` lays the slabs, puddles and winter grit, and `platform-edge.ts` the ribs of the guide strip.

## On phones

On a phone that starts at Light quality, the Central platforms, wires and trains are built on approach. They are prepared 48 m before they appear and dropped 192 m after, so a small reversal does not rebuild them. The signs share one texture.

## Checks

| Need | Command |
| --- | --- |
| I and P through a staged regional city | `python -m qa.regional_selector STAGED_CITY --ring`, or the `mac` suite in [city checks](city-checks.md) |
| Ring geometry and service | `.venv/bin/python qa/ring_rail.py` |
| Compiler | `.venv/bin/python -m pytest -q tests/test_ring_rail.py tests/test_rata.py tests/test_yard.py` |
| Client | `node --test tests/{raide,rata,turnouts,yard,matkustajat}.test.mjs` |
| Central views | `.venv/bin/python qa/stage.py platforms platform7 western hall` |
| Building and dropping the station on a phone | `.venv/bin/python qa/kiikari.py` |

## Known gaps

- Teollisuuskatu and the passage south of Pasila lack their own lower street. Wing walls end abruptly and some overhead wires are missing.
- Slab thickness, pier positions and mast positions are approximate.
- Travellers on the Central platforms do not board trains. They turn back at the doors, can sidestep suddenly and disappear beyond 96 m.
- The two tram signals at the Hopealaakso junction hold trams. The city register marks that junction as under construction.
- Depot walls have no collision of their own except where halls are open.

## Sources

### Sm5

- [HSL, Sm5 trains and maintenance, slide 4](https://www.hsl.fi/sites/default/files/uploads/sm5_trains_and_maintenance_0.pdf#page=4) provides the B–C–D–A elevation and data table. The model uses the tabulated 75.200 m over couplers, 3.200 m body, 4.400 m nominal roof equipment envelope, 1.524 m gauge, 0.600 m low floor and 1.300 m clear door. The bogie wheelbases are 2.700 m powered and 2.750 m trailing. Local PDF SHA-256 `98e128141206535cadf93769562b6881a408e2ace75cc26312b93063ccf37c9b`.
- [Stadler, Electric low-floor multiple unit FLIRT, page 2](https://junakalusto.fi/documents/sm5-flirt-brochure.pdf#page=2) gives 0.860 m powered wheels against HSL's 0.870 m. This model uses Stadler's value and 0.800 m trailing wheels. The indexed brochure was readable, but a direct download returned HTML. [Junakalusto's Finnish depot study, section 4.3](https://junakalusto.fi/documents/alustava-varikkoselvitys-raportti-2023-01-31-v1.1.pdf#page=18) identifies the fleet and its low-floor service in Helsinki.
- [Helsinki cab lineup](https://photrain.net/photos/photo/16628), [unit 67 at the platform](https://www.bahnbilder.de/1200/s-bahn-helsinki-vr-sm5-67-1356839.jpg) and [side and roof view](https://bahnbilder.ch/photos/original/41880.jpg) informed the sculpted shoulders, curved purple band, red face, glass, door hardware and roof vents. All geometry and print are procedural. The operator names are plain typesetting. No reference photograph, proprietary logo or extracted mesh ships with the model.
- The [wide photograph](https://vaunut.org/kuva/59729) and [instrument detail](https://vaunut.org/kuva/59738) at Leppävaara on 18 November 2009 show the centre seat, sloping instrument faces, speedometer, air gauges, radio, left handset and right-hand controller. Both ends use original geometry and generated graphics based on these views: a red readout between small keys, four lit keys on each side of the speedometer, two gauges over two narrow meters, two fields of keys beside the right screen, and the controller in a broad padded rest. Drag the master controller, click the reverser or door button, or hold the emergency stop. The other key banks are scenery. The screens show the game's stop, distance, clock, door side and traction data. The brake pressure needles use illustrative values calculated from brake demand. The JKV panel shows the current track limit. No train protection logic is simulated.
- The [vestibule and accessible WC](https://vaunut.org/kuva/115944) and [seat and luggage rack view](https://www.globalphotos.org/helsinki/20180705/IMG_2402.jpg) show an early interior with dark upholstery, burgundy headrests, glazed windbreaks and stainless handrails. The [manufacturer's data](https://junakalusto.fi/documents/sm5-flirt-brochure.pdf#page=2) give the low and raised floor heights of 600 and 1,120 mm. The three risers between them follow the vestibule photograph. The [2+3 seating arrangement](https://en.wikipedia.org/wiki/JKOY_Class_Sm5) shifts the aisle toward the smaller bank. These references stay outside the game.

### Sm2

Checked on 25 December 2026.

- **Trips.** Fintraffic's [train compositions](sources.md#commuter-train-lengths) show Sm2 units in traffic until at least 23 December 2026, on weekdays only. They also run on M, O and G and on a few R trains north of Riihimäki, which are not in the game.
- **Length and layout.** [Finnish](https://fi.wikipedia.org/wiki/Sm2) and [English Wikipedia](https://en.wikipedia.org/wiki/VR_Class_Sm2) give two cars of 26.625 m, 53.25 m in all, 3.2 m wide and 3.9 m high, bogie centres 18.9 m apart, 0.92 m wheels, 620 kW, about 76 t, 120 km/h, 200 seats and the numbers 6051 to 6100 and 6251 to 6300. Only the motor car has motors and a collector.
- **Positions.** There is no open drawing with measurements. Doors and windows were fitted from two photographs with known lengths, so expect errors of 0.2 to 0.5 m. Heights were judged by eye.
- **Colours and details.** Photographs on Wikimedia Commons at [Riihimäki](https://commons.wikimedia.org/wiki/File:SM2Riihimaella.jpg) and [Kouvola](https://commons.wikimedia.org/wiki/File:VR_Sm2s_in_Kouvola_20260404.jpg) (CC BY 4.0), [Helsinki](https://commons.wikimedia.org/wiki/File:Helsinki_train_station,_20250207_-_04.jpg), [Kuusankoski](https://commons.wikimedia.org/wiki/File:VR_SM2_6061_Kuusankoski.jpg) and [inside](https://commons.wikimedia.org/wiki/File:VR_Class_Sm2_(Finland_commuter_train)_interior_Nov_18,_2025.jpg) (CC BY-SA 4.0). They show the green band, the grey roof, folding doors with narrow windows, the letter of the line in the middle window, and green seats, three and two. We only looked at them. The letters in the game are plain type.
- **Simplified.** The doors slide like those of the other types. The floor by the doors is as low as theirs, with three steps on both sides, where the real train has steps in the doorway. That is why it has no place for prams and wheelchairs. The toilet is missing and there are 170 seats.
- **Cab.** A [workshop photograph](https://vaunut.org/kuva/2707) shows the black power wheel, pale cabinet, left handset, speed recorder, pressure dial and lamp strip. The pictured unit was out of service. The working lamps, control travel and exact dimensions are estimates.

### Sm4

- **Length and layout.** [Finnish](https://fi.wikipedia.org/wiki/Sm4) and [English Wikipedia](https://en.wikipedia.org/wiki/VR_Class_Sm4) give two cars, 54.37 m over couplers, 4.4 m high, a floor at 0.58 m between the bogies, bogie centres 19.0 m apart, wheel arrangement 2′Bo′+Bo′2′, 1,200 kW, 114 t, 160 km/h, 192 seats and the numbers 6301 to 6330. The game gives the floor the 0.60 m of the other types.
- **Positions.** There is no open drawing with measurements. Doors, windows and stairs were placed by eye from photographs, between the known bogies. Expect errors of about half a metre. Two doors per car side, four windows between them and three beside each door are certain.
- **Colours and details.** Photographs on Wikimedia Commons (CC BY-SA) show the white and green livery: a stripe below the windows, green doors with an oval window, large slanted letters at the ends of the cars, smoked panels along the edge of the roof, buffers beside the coupler, and green seats, three and two. We only looked at them. The letters in the game are plain type.
- **Not confirmed.** The place of the accessible toilet, the row of seats by the inner end of each car. The game has 162 seats.
- **Cab.** [The view from the seat](https://yle.fi/a/3-8585636) shows two displays with yellow keys to the left of the speedometer, a loudspeaker, a telephone and air gauges on the right, three levers with green scales on the left, a central tablet cradle with its cable, and a controller on its own grey box. The displays in the photograph are off. Their contents, the size of the cradle and most marks on the keys are estimates.

### Sm7

Checked on 22 December 2026.

- **Length and layout.** [Finnish Wikipedia](https://fi.wikipedia.org/wiki/Sm7) gives 106.4 m, 160 km/h and the axle arrangement Bo′2′+2′2′+2′2′+2′Bo′, citing the European register of vehicle types (13-211-0006-5-001-001). We could not open the register itself. [Yle](https://yle.fi/a/74-20227217) says 106 m. There are four cars, each on two bogies of its own, and two doors per car side.
- **Lines.** [VR](https://www.vr.fi/en/new-commuter-train) and the press of 30 November 2026 say R, M, D, Z and T from 14 December 2026. The Sm4 leaves in stages until 2028, so many departures on these lines are still Sm4s. The game follows the real departures of 15 to 20 December 2026.
- **Positions.** Doors, windows, bogies, stripes and roof boxes were measured from the [side drawing on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Stadler_Flirt3_VR_Class_Sm7.svg) (CC BY-SA 4.0), scaled to 106.4 m. That scale gives a bogie wheelbase of 2.70 m, the same as the Sm5. Expect errors of about 0.1 m.
- **Colours and details.** Photographs on Wikimedia Commons at [Tampere](https://commons.wikimedia.org/wiki/File:Sm7-juna_Tampereen_asemalla.jpg) (CC BY 4.0), [Riihimäki](https://commons.wikimedia.org/wiki/File:VR_Sm7_07_Riihimäki_2026-12-14.jpg) and [Pasila](https://commons.wikimedia.org/wiki/File:VR_Sm7_at_Pasila_station.jpg) (CC BY-SA 4.0), and six [interior views](https://commons.wikimedia.org/wiki/File:Sm7_interior_2026-06-13_1.jpg) (CC BY 4.0). They show green ends and doors, slanted stripes, slanted lamps with a red rear edge, orange signs, green seats with tan headrests in pairs, and two light strips. All geometry and print are original. The operator's initials are plain type.
- **Not confirmed.** Width, height, floor heights and door width are taken from the Sm5, which the same maker built. The exact paint codes, the seat plan, the places of the toilets, the motor power and which end carries the collector were not found. The game has 238 seats. The published figures disagree, at 320 to 356. The exact Finnish cab layout is also unconfirmed.
- **Cab.** The [new commuter train](https://www.vr.fi/en/new-commuter-train) has a separate desk in the game. The curved blue shelf and bank of screens are an interpretation of a [manufacturer’s cab photograph](https://www.stadlerrail.com/solutions/signalling/train-control-etcs), which is where the keys around the screens and the round lit buttons in steel rings come from. It shows a cab for another railway. No picture from the seat of an Sm7 was found, so the number, positions and contents of the displays and the layout of the shelf are estimates.

### Central platform roof

- [Teräselementti's project description and photograph](https://teraselementti.fi/hankkeet/helsingin-rautatieasema/) establish the 165 m length, painted steel, tempered glass and the contrast between clear arches and closed service strips. See also [the manufacturer's catalogue, page 7](https://teraselementti.fi/wp-content/uploads/2024/11/Teraselementti-referenssit.pdf#page=7). [Helsinki's 2026 orthophoto](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi) and the project platform survey informed orientation, footprint and bay spacing. Credit © Helsingin kaupunki, kaupunkimittauspalvelut. All geometry and shading are procedural. The section, steel sizes, bay rhythm, louvres, fittings and lighting are artistic estimates.

| Input | SHA-256 |
| --- | --- |
| Project photograph | `47e48dc24a4837ce944a3f81908b8e29a35f3e1b17d6dbf644bb78b3206cfaaa` |
| Catalogue | `443433373795a989237246457968abe3695c173c35891546efcbcec8c0a63900` |
| Ortoilmakuva_2026_5cm south | `dfa6e6ba92b695ea50f1d86ee91c9b6e9b61aac975118b9a0b3db2d14e12533b` |
| Ortoilmakuva_2026_5cm north | `023253f643d59536073b85f462d741e0b5a834fb55032703b72129f5df6b6fc2` |

### Central halls

One plan holds every room, door, kiosk and screen: `hall-plan.ts`, with the west wing in `wing-plan.ts`. The drawing, the walkers, the travellers, the rain and the sound all read it, so a wall moves for all of them at once. It shows the station after the renovation that ended in June 2026.

| Part | Drawn in | Built from, drawn within |
| --- | --- | --- |
| Entrance hall, long hall, west and east ends | `central-hall.ts` | 240 m, 120 m |
| The two restaurants beside the entrance hall | `hall-dining.ts`, after the tables in `asema/dining-plan.ts` | with the halls, and shown to somebody who is near the halls |
| West wing: Postihalli, the gateway, the hallway and its rooms, west hall, north hall | `west-wing.ts` | 170 m, 75 m. Lit panes stand in its windows farther away |

`hall-furniture.ts` holds the furniture, `hall-things.ts` what people bring, use and leave, `hall-floor.ts` what stands on the open floors of the long hall and the west end (`loose` in the plan, and nothing of it on phones: `furnished`), `hall-art.ts` the pictures and `hall-kit.ts` the walls and the baked light. The lamps of the wing and of the restaurants are left in the colours of the walls once (`lightUp`), so they cost phones nothing. Every guest in `flow.ts` takes a seat from the dining plan, so tables and people cannot part. `parts/passage/goods.ts` fills the shelves of all shops, in the tunnels too. `hall-wet.ts` lays tracks inside the outer doors. They show while `surfaceWater` or `lying` is up, and are not drawn when it is dry.

By day `easeDay` in `hall-light.ts` takes more light from bright surfaces than from dark ones, so that no lamp burns a white patch into the plaster. The halls stand in no map of the sun, so the light pass keeps the shade of clouds, of the street and of what stands close by out of them (`under` in `steps.ts`), and the eye opens no further there in the rain than in the sun.

The sun that street windows throw back (`optics/thrown.ts`) and the sunbeams in the mist know nothing of the walls of the halls. Both are off for an eye inside, and so are the shadows of the lamps, or patches lie on the walls. A floor that shows the mirror (`polishedStone`) must stay out of `polishedHall().objects`: the graphics card refuses a picture that reads itself, and the mirror then keeps an old one. The underpass and its stairs in the north hall belong to the tunnels: the plan leaves `underpassWay` open and hands people over at its south edge.

| | |
| --- | --- |
| From maps | Outline, street doors, and the three lobbies: OpenStreetMap ([ODbL](https://www.openstreetmap.org/copyright)) and the city model of the building. |
| From the owner | [Advertising screens](https://paarautatieasema.fi/info/mainonta) over the doors to the platforms. [Ways without steps](https://paarautatieasema.fi/info/esteettomyys). The [letting plan](https://paarautatieasema.fi/toimitilat) of the west wing gives its walls and doors between the gateway and the north hall. |
| From photographs | The vault with its ribs, the arched windows, ring lamps, tiles, beams, the dark band with the board, the shops under bronze, the glass lobbies, the arches to the restaurants. They were looked at only. No photograph is in the game. [The list](sources.md#halls-of-helsinki-central) has their licences. |
| Fitted to photographs | The stairwell of exit J and the row of main doors. The camera of four photographs from 2020 to 2025 was solved from the door row and the arch. The well lies on the middle line of the hall, 6.05 m from the doors, 11.7 m long and 7 m wide inside its parapet. The stairs are in the middle with one escalator on each side. OpenStreetMap draws the stairs 1.25 m to the east of that. The five double doors are equal, and the second and fourth stand open in the game. |
| Colours of the floor and stairs | The dark grey floor, the bluish steps and the dark bronze escalator sides follow the photographs in neutral light, April 2020 and May 2022. The shine of the window and the lamps is worked out in the floor's own material (`stoneGloss`), without another pass. |
| Estimated | Heights inside, sizes of the kiosks, restaurants and screens, the walls between the long hall and the gateway, and the slopes at the ends. The doors of the north hall follow the bays of the front and lie about a metre off the map. |
| Moved | Toilets, lockers and lost property are in the basement of the real station. Here they stand on the ground floor, beside the real way down. The travel desk stands in the former service point, which is empty until spring 2027. The car hire desk is in the wing; its room is a guess. |
| Invented | Names, goods and pictures of all shops, restaurants, the museum and the pharmacy. The painting in the eastern restaurant is our own and only recalls the kind of landscape that hangs there. |

### Ways beneath the tracks

`central-tunnel-plan.ts` holds both tunnels, their stairs, lifts and ramps. The drawing, the walkers, the light, the rain, the sea and `tests/central-tunnels.test.mts` read it. Heights are N2000. The yard frame has u to the east and v to the south.

| | |
| --- | --- |
| Certain | The outlines, stairs and lifts of the station underpass (w16759161, open since 2000) and of Kaisantunneli (w753384651, open since 4 May 2024), and the way between them (w1148057152): OpenStreetMap of 31 December 2026. The [HSL map of 7 November 2026](ring-stations.md) shows the same two ways and the lifts. The underpass is 185 m long and 7 m wide. Kaisantunneli is 220 m long, 8 m wide and 3 m high. The east stair has 31 steps and the west stair 30. |
| Which platforms | The stairs and lifts of the underpass reach tracks 5–6, 7–8 and 9–10. Finnish Wikipedia says all platforms. HSL's map and OpenStreetMap agree on three, and the game follows them. Kaisantunneli has no stair to a platform. |
| From photographs | Underpass: beige glazed tiles of 20 cm, a dark foot, fine pale slats with three rows of round lights, small beige pavers, upright air slots, tube handrails, blue signs. Kaisantunneli: large pale stone panels, light along the tops of the walls, long lamps in three rows, a red-brown cycle lane with a broken line, a slot drain, a granite kerb, grey paving with a dark band. |
| Estimated | The floor of both at +0.10: thirty risers of 13 cm below the platform at +4.10. The ceiling of the underpass at +2.70. The ceiling of Kaisantunneli at +3.02, under the track bed at +3.14. Heights of the walls beside the ramps. |
| Moved | The stairs to the platforms keep clear of masts and edge markings. The west stair and the west lift stand a few metres from their real places, to clear the front of the building. |
| Invented | Where the posters, bins, screens, clocks, cabinets and grilles hang. Wear: some joints are gone, a few tiles are whiter than the rest, and a dark line runs at the height of shoes. The coloured glass in the real underpass is a protected work and is left out. |
| Left out | Service tunnels for deliveries. They are closed to the public. People see the bicycle garage through its glass and do not enter. The ten steps w895813863 lead from the street to platform 19 and not from the tunnel. The ground slopes up there. |

Beside the west ramp of Kaisantunneli steps (w1270004819) and a lift (w1570456565) lead up to the paving at the end of platform 19.

The ground of the city opens only where a face of the station that never moves lies below it. The treads of a moving stair do not count, so a fixed pan runs under them. Without it a block of ground stood on the stair.

The round lamps have a bright beam and a wide skirt, so they make pools on the floor and arcs on the tiles. One in five is old and yellow, and one is out. Posters light the floor before them. In rain and snow, prints, water and slush reach about 15 m in from the mouths and stairs. The fourth channel of the floor pictures says where people tread.

The hallway of the west wing hands people over at the head of its stairs, u −97.2 to −92.9 and v −169.6. The foundations of its north wall end at +3.00, above the way through. A test walks from the hallway to the underpass and back and looks along the whole way.

The floors lie below the sea of the game, which runs on under the city, so `tunnelSea` cuts it. Lamps and sky are worked out for each corner when the station is built. A phone keeps that light in the colours of the corners. Other devices also show the lamps in tiles and wet floors.

For the map, when the compiler is next changed: the height survey saw the west end while it was a building site. There it has a pit between u −166 and −148, v −246 and −231, where a paved square lies today. The client covers it. Kaisantunneli and its two ramps are missing in `compiler/tunnel_mouths.py`: the note there names `kaisa.py`, which is the ramp at Vuorikatu.

### Ilmala depot

- [OSM way 25542109](https://www.openstreetmap.org/way/25542109) bounds the service roads and fences. Their centre lines follow the local Helsinki PBF and sample the packed one-metre terrain triangles. Rail crossings through walls cut 4.9 m wide bays centred on the supplied tracks. The renderer aims for 7 m above each rail, capped below the roof. Only halls with openings lose the original building collision. Solid wall segments do not acquire individual walking collisions.
- [Rautatietekniikka 2/2026, p. 16](https://bin.yhdistysavain.fi/1605615/8zmbQAZqtQ55Ei9b1li90e0OuM/Rautatietekniikka_2_2026_harva.pdf#page=16) describes the workshops. The [yard panorama](https://vaunut.org/kuva/171616) and [maintenance siding](https://vaunut.org/kuva/173903) provide context. Colours, glazing, framing, roof vents, service lane widths and fence construction are illustrative. No photo assets are included. This work does not change the passenger station.

### Tram signals at Hopealaakso

- [Finnish Road Traffic Act, annex 2 item 8](https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2018/729) and [Traficom drawing 12-5](https://www.finlex.fi/api/media/authority-regulation/535793/media/LIITE%2012%20Liikennevalojen%20mitoitus.pdf?timestamp=2025-04-16T17%3A36%3A48.000Z&typeDiscriminator=traficom-transport-rail#page=6) informed the white S, bar and forward arrow. The 210 mm aperture, 25 mm strokes and 150 mm bar follow the drawing. The procedural masks approximate the contours. [Helsinki photo pair in Lantto](https://www.theseus.fi/bitstream/handle/10024/159384/ON_Lantto.pdf?sequence=1#page=72) confirms the vertical order. Reviewed through the indexed photo descriptions after direct PDF download returned HTTP 403. No photographs are shipped.
- [City of Helsinki, Urban Environment Division, junction register](https://avoindata.suomi.fi/data/en_GB/dataset/helsingin-liikenne-ja-varoitusvaloliittymat/resource/d869cd3e-adfb-43a0-abe8-a919a8e068dc), [regional attribution and CC BY 4.0](https://avoindata.suomi.fi/data/fi/dataset/helsingin-espoon-ja-vantaan-liikennevaloristeykset). WFS Liikennevalot_piste.533, number 655, updated 2026-12-10, says **Rakenteilla** (under construction). The register corroborates the junction only. Its point is not a lamp position. No pole-level WFS layer was found. The compiler joins this record to the two reviewed upstream OSM nodes on the actual rail walks, rejects drift and records SHA-256 for the manifest, paths, local tile, rail walks, register and active OSM extract.
