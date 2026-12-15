# Helsinki M300

The first central metro uses a four-car CAF M300. The model generates its own geometry, finishes and bilingual displays. The host owns the route, service, camera, door timing and boarding decisions.

## Host contract

Import `createM300` from `src/metro/m300/index.ts` through its emitted `.js` path. Add `train.group` to an identity parent in the route's coordinate system. Call `update` before reading the camera or door positions.

```ts
const train = createM300({ detail: 'near', line: 'M1', fi: 'Kivenlahti', sv: 'Stensvik' });
scene.add(train.group);
train.update(route, centreMetres, 0.5, 'left');
train.desk({ speed: 0, limit: 20, distance: 0, doors: 0.5, power: 0, brake: 1,
  clock: 43200, stop: 'Kamppi', ready: false });
const eye = train.cab();
const passenger = train.seat('right');
const sill = train.door(11, 'left');
train.setDestination('M2', 'Mellunmäki', 'Mellungsbacka');
// When the train leaves the scene
train.dispose();
```

- `route.pose(s)` returns `{x,y,z,tx,tz}` at rail level in metres with Y up. Increasing distance points forward. Each car spans two bogie samples 15.7 m apart. Supply route positions through at least 40.96 m either side of the centre.
- `cab()`, `seat(side)` and `door(index, side)` return that same shape in route coordinates. The unit horizontal tangent follows the car. Right is `(-tz, tx)` in XZ. The driver and seated passenger eyes sit 2.52 m and 2.31 m above rail on level track. The door point is the outer sill at floor level.
- `M300_DOORS` lists twelve estimated centres per side in metres from the train centre, ordered rear to front. The outlying pair sit 39.31 m from the centre. Use `door()` for boarding on curves. The rigid car can overhang the track. Opening ranges from 0 to 1 on one selected side. The default is closed on the right.
- Use `detail: 'near'` for boarding and first-person views. The far model keeps the moving doors, lamp faces and cab signs. Opaque panes hide the omitted interior. Both variants batch by finish and drive the leaves with two morph weights per door mesh. Each train owns one destination texture and shares gangway geometry across the three joints. Dispose the train once when removing it.

- Call `desk(state)` on the driven train. Speed and limit are in m/s, distance in metres and clock in seconds from the start of the week. Doors, power and brake range from 0 to 1. The left display converts to km/h. The right shows the stop, remaining metres and local 24-hour time. Open doors override the departure interlock. With doors shut, `ready` selects VALMIS or SEIS.
- The near model creates its instrument atlas and controller on the first desk call. Station changes repaint the atlas. Digits and interlock changes update texture coordinates. Far trains ignore the call.

The left display centres the speed and the limit in separate fields. The full station name, distance, clock and door or running status share the right display. A change in the number of digits shifts the visible quads. Unused digit slots collapse to zero width. The cab has no second speed strip. The toolbar shows the playback rate. Cycle it with X or by tapping the rate.

## Dimensions and references

[Kaupunkiliikenne’s fleet data and photograph](https://kaupunkiliikenne.fi/liikennointi/metrolla/metrokalusto/) give the 88.22 m length, 3.2 m width, 3.7 m height and 228 seats. The photograph guided the orange shell, raked windscreen, black lamp apron and two-line display. [Raitio’s M300 technical table](https://www.raitio.org/vanhasivusto/metro/kalusto/m300/m300.htm) gives 22 m driving cars, 22.11 m intermediate cars, 15.7 m bogie centres, 2 m axle spacing and 850 mm new wheels.

[HKL’s M300 brochure](https://www.hel.fi/static/hkl/m300_v2.pdf#page=2) and [interior photographs](https://commons.wikimedia.org/wiki/Category:Interior_of_HKL_Class_M300) informed the orange seating, handrails, lighting and desk. The seat layout is an approximation with 192 seats between the doors, 32 at intermediate car ends and four beside the driving-car gangways. The instruments are an original gameplay layout. The controller pivots with traction and braking. The other switches are decorative. The floor height of 1.1 m, 1.3 m clear door width, 7 m door pitch, eye heights, nose profile and joint clearances are modelling estimates. The open leaves project about 8 cm beyond the closed body. The bellows use overlapping ends aligned between neighbouring cars.

## Repeat the checks

Run `npm ci` in a fresh checkout. After editing, run `npm run build && npm run typecheck`, then `node --test tests/metro-m300.test.mjs`. The tests check both envelopes, selected-side clearance by raycasting, rigid poses on a rising 200 m curve and resource disposal.

Run `.venv/bin/python qa/m300.py` with Playwright Chromium installed. It serves the compiled client module in isolation and saves 1080 × 640 frames under `.local/captures/m300/`. The fixture moves at 8 m/s on a 2.5% ascent in daylight and a 2.5% descent underground. It compares matching 15 and 60 Hz frames at one second in all views and at 0.4 and 0.8 seconds for the front and both door sides. Door travel during motion exercises the geometry independently of the service interlock. These captures cover the vehicle fixture only. Platform clearance and boarding still require the host route.

Run `.venv/bin/python qa/m300_desk.py` after building the client with a prepared `web/city/metro.rc`. It renders a station and tunnel with day and night lighting at 54°, 66° and 78° vertical fields of view. Four frames per view must match between 15 and 60 Hz. Inspect the controller throw, instrument text and upper windscreen in `.local/captures/m300-desk/`. The fixture supplies sample readings independently of the service simulation.
