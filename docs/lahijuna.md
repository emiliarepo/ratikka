# Sm5 at Helsinki Central

Local implementation and isolated GPU checks, 13 December 2026. The station request calls for an original four-section electric unit with an economical distance version. Acceptance covers both ends, a readable destination, reversible white and red lamps, side-selective sliding doors, the roof silhouette, rail contact and six units at fewer than nine colour draws each. Yard integration, scene performance and release remain separate.

## Placing the train

Import `createTrain` from [the module](../src/lahijuna/index.ts) in the browser. Add its `group` to the scene and call `dispose()` on removal. Each detail level shares immutable geometry until its last user goes away. One generated 1024 × 512 sheet and one Phong material per train serve all five meshes. The four moving meshes each collect six leaves travelling in the same direction on one side.

```js
const train = createTrain({ line: 'I', destination: 'Lentoasema', number: 36, detail: 1 })
scene.add(train.group)
train.update({ night: 0.7, time: 12, leading: true, doors: 1, side: 1 })
```

Local +Y is up. The centre of the unit is at railhead height. The B cab faces −Z and shows white when leading, the A cab faces +Z. Positive side selects +X. The first eighth of the opening fraction plugs the doors out before they slide. The caller supplies door timing, so elapsed seconds alone do nothing. Both signs retain the destination. Night controls saloon illumination and window reflections. The lamps are emissive and cast no beams.

The module exports metre values for LENGTH, WIDTH, HEIGHT, FLOOR, GAUGE, DOOR_WIDTH and PANTOGRAPH_HEIGHT. DOORS gives the six signed local Z centres. Reserve 1.768 m from the centreline at mirror height and 1.705 m beside moving leaves. The platform test used a 1.78 m offset and a 0.55 m top. No track, wire, platform or collision surface is part of the asset.

## Evidence and interpretation

- [HSL, Sm5 trains and maintenance, slide 4](https://www.hsl.fi/sites/default/files/uploads/sm5_trains_and_maintenance_0.pdf#page=4) provides the B–C–D–A elevation and data table. The model uses the tabulated 75.200 m over couplers, 3.200 m body, 4.400 m nominal roof equipment envelope, 1.524 m gauge, 0.600 m low floor and 1.300 m clear door. The bogie wheelbases are 2.700 m powered and 2.750 m trailing. Local PDF SHA-256 `98e128141206535cadf93769562b6881a408e2ace75cc26312b93063ccf37c9b`.
- [Stadler, Electric low-floor multiple unit FLIRT, page 2](https://junakalusto.fi/documents/sm5-flirt-brochure.pdf#page=2) gives 0.860 m powered wheels against HSL's 0.870 m. This model uses Stadler's value and 0.800 m trailing wheels. The indexed brochure was readable, but a direct download returned HTML. [Junakalusto's Finnish depot study, section 4.3](https://junakalusto.fi/documents/alustava-varikkoselvitys-raportti-2023-01-31-v1.1.pdf#page=18) identifies the fleet and its low-floor service in Helsinki.
- Door centres at ±4.95, ±12.45 and ±27.55 m, articulated bogies at 0 and ±17.55 m and motor bogies at ±32.36 m are estimates scaled from the elevation. The 5.98 m collector height is a placement assumption. One collector folds down. Neither tracks a wire dynamically.
- [Helsinki cab lineup](https://photrain.net/photos/photo/16628), [unit 67 at the platform](https://www.bahnbilder.de/1200/s-bahn-helsinki-vr-sm5-67-1356839.jpg) and [side and roof view](https://bahnbilder.ch/photos/original/41880.jpg) informed the sculpted shoulders, curved purple band, red face, glass, door hardware and roof vents. All geometry and print are procedural. The operator names are plain typesetting. No reference photograph, proprietary logo or extracted mesh ships with the model.

## Repeating the isolated check

Use the project's Three.js build with antialiasing and Neutral tone mapping at 1080 × 600, vertical FOV 42°, near 0.05 and far 300. Set the directional light to (6,7,−4) at intensity 2.86 by day or 0.22 at night. Use hemisphere fill at 1.75 or 0.68 respectively. Keep the train at the origin. Local scratch includes the camera script and captures.

| View | Eye | Target | State |
| --- | --- | --- | --- |
| B cab | 5,2,−42 | 0,2.2,−35 | Day |
| A cab | −4,2.2,42 | 0,2.2,35 | Day |
| Reverse lamps | 4,2,−42 | 0,2,−35 | Night, leading false |
| Platform | 7,2.1,−34 | 0,2,−31 | Closed |
| Vestibule | 4.75,2,−27.5 | 1,1.8,−27.55 | Night, open +X |
| Roof | 12,10,−22 | 0,3,−15 | Raised collector |
| Whole unit | 30,19,−49 | 0,2,−7 | Day |
| Approach | 11,4,−66 | 0,1.9,−28 | Detail 0 |

Chromium WebGL 2 on Apple M1 Max via ANGLE Metal measured 5 draws and 24,412 triangles at detail 1, 5 draws and 10,460 triangles at detail 0. Two near and four distant units together took 30 draws and 90,664 triangles, excluding five fixture boxes. Disposal left only those five geometries and zero textures. Both levels reached Y = 0 and 5.98 and Z = ±37.6 within float precision. Attribute values were finite. State sweeps at 15 and 60 steps per second opened the requested side only. These are geometry and state checks, with no measured integrated frame times.

The close pass corrected stepped paint, detached trim, hard windshield facets and blocked vestibules. The glass still uses painted seat backs and a synthetic skyline, which repeat in long side views. Vestibules stop at partitions. The distant version loses mirrors, fine roof grilles, wipers, rounded side windows and suspension detail. Inspect the contact height and moving leaf clearance again against the compiled yard.

## Local Ring Rail corridor

After [extracting the week](sources.md#ring-rail), run
`python -m compiler.ring_city BASE NEW_CITY .local/ring.json .local/sources/osm/Helsinki.osm.pbf`.
BASE must contain the existing Central yard and Pasila railway for the same
week. Use an empty worktree with no existing `web/city` and choose that path
as NEW_CITY. The command copies unchanged assets and writes four local RC
files. It leaves the original city alone.

Each run supplies two separate journeys. I leaves Helsinki on track 1
for Pasila 2 and returns from 10 to 18. P leaves 17 for 11 and returns
from 1 to 2. Helsinki tracks follow the OSM relation ends within the HSL
platform groups. The existing yard markers reserve 42 m from the buffers.
The compiler uses the [rail height fit](../compiler/rata.py) and the lower
adjacent posted speed on untagged links. At Pasila it adds OSM ways
688162493 and 733305103 for platform 11 and fits each served edge to the
yard's 1.8 m clearance. This is a simulation fit, not a platform survey.

Run `python -m pytest -q tests/test_ring_rail.py` to check the packed
berths, grades and all six door centres on each Pasila track. The northern
loop, including the airport tunnel, has horizontal source geometry only.
No public coverage changes.

The shared session selects Sm5 for scheduled and manual journeys. The
cab uses HSL's continuous 2,000 kW rating and 160 km/h design speed with
the 132 t tare mass in the Stadler brochure. It retains the shared braking and door
timings. Centre separation is 80 m for a single 75.2 m unit. Unit numbers
1 to 81 are simulated. The seat layout is a subset for interaction and
does not represent passenger capacity. Run
`node --test tests/{interior,separation,ring-rail}.test.mjs` after the build.

Run `python qa/ring_rail.py` against the local overlay for a WebGL check of
line 12 and all four I/P departures at 15 and 60 Hz. It captures the cab,
exterior, chase, seat, aisle and platform in `.local/captures/ring` and
checks the return to the train. These are departure checks. The Pasila
platforms still need street access and furniture. Door transfers cut between views on this stock.

### Sm5 driving desk

The [wide photograph](https://vaunut.org/kuva/59729) and [instrument
detail](https://vaunut.org/kuva/59738) at Leppävaara on 18 November 2009
show the centre seat, sloping instrument faces, speedometer, air gauges,
radio, left handset and right-hand controller. Both ends use original
geometry and generated graphics based on these views. Drag the master
controller, click the reverser or door button, or hold the emergency stop.
The other key banks are scenery. The screens show the game's stop,
distance, clock, door side and traction data. The brake pressure needles
use illustrative values calculated from brake demand. The JKV panel
shows the current track limit. No train protection logic is simulated.

### Passenger layout

The [vestibule and accessible WC](https://vaunut.org/kuva/115944) and
[seat and luggage rack view](https://www.globalphotos.org/helsinki/20180705/IMG_2402.jpg)
show an early interior with dark upholstery, burgundy headrests, glazed
windbreaks and stainless handrails. The [manufacturer's data](https://junakalusto.fi/documents/sm5-flirt-brochure.pdf#page=2)
give the low and raised floor heights of 600 and 1,120 mm. The three
risers between them follow the vestibule photograph. The [2+3 seating
arrangement](https://en.wikipedia.org/wiki/JKOY_Class_Sm5) shifts the
aisle toward the smaller bank. These references stay outside the game.

The four sections share a floor profile for steps, riders and seated
passengers. The exact stair positions, berth of the accessible WC,
folding seats and 202 selectable seats are estimates. The WC and folding
seats are scenery. This is a reconstruction of one interior finish and
does not reproduce every fleet variant. The operator's passenger count
cannot be inferred from this layout. To inspect, start an I or P ride,
stand up and walk through the train. Check the first lower seating bay,
each gangway, the WC and the door landings in both directions.

### Local extension via Pasila

Append `--north` to the overlay command to build I between Helsinki and
Käpylä and from Ilmala back to Helsinki, and P over the opposite arms.
Use a fresh output directory. This option also fits the branch beds in
the copied tiles. At Ilmala and Käpylä the station code serves both tracks.
The scheduler reserves each platform separately and allows at least
14 seconds to board at Pasila. Timings can slip when a service cannot
reach the next station at the modelled speed.

The north ends are local survey builds. Terrain cuts, overpasses, adjacent
tracks, station shelters, signs and routes to the street need more work.
The remaining loop lacks compiled grades and passenger platforms.

### Oulunkylä and Huopalahti

Use `--outer` instead of `--north` for the six-station local build.
I departs Helsinki for Oulunkylä and Huopalahti for Helsinki. P runs
the opposite way on each arm. The two services remain clipped before
the unbuilt parts of the loop. Each run has four stops. Both outer
stations have fitted train platforms. The buildings by the underpasses,
vertical access and line 15 walking transfers still need work.

Run `qa/ring_rail.py` against that build to check each scheduled
boarding position and all 96 train door landings. The check restores
individual calls. It does not drive each journey from end to end.
