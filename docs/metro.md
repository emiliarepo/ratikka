# Helsinki by metro

The 16-station city covers **Tapiola to Itäkeskus** on M1 and M2. Check the last playable station in the planner. The train may show a destination beyond the installed section.

Choose **Ride along** or **Drive** for a scheduled trip. Pick a station, direction, day and time. You can drive an M100, M200 or M300. In **Explore on foot**, follow a marked entrance through the ticket hall to the platform. At stations with several street doors, check the street name as well as the letter.

## A first trip

1. Start at Ruoholahti and choose Kulosaari. Look for an orange train and check the time on a platform board.
2. Walk with WASD or the joystick. Drag to look around. At the platform, wait for the doors to open and press **E** to board.
3. Press **M** to check the stops and departure times. After Sörnäinen, watch the train climb out of the tunnel.
4. At Kalasatama the doors open on the right. To return west, follow the signs through the concourse to the [other platform](kalasatama.md). For the water crossing, stay aboard to [Kulosaari](kulosaari-station.md), where the doors open on the left.
5. Press **E** at an open door to step off. Follow the exit signs back to the street.

In **Drive**, use **Space** to close the doors. Hold **W** for power or **S** to brake. Press **F** for emergency braking. Stop at each platform and use **Space** to open the doors.

The station names and announcements are bilingual. Sound settings control announcements, voices and captions. The station buskers and passing groups vary between visits.

## What the simulation covers

- The [central alignment](metro-sources.md), [first extension](metro-extension.md), [Sörnäinen](metro-east.md), [daylight section](metro-daylight.md), [water crossing](metro-kulosaari.md) and [western extension](metro-west.md) use the same local coordinates and service week as the trams. The [dispatcher](metro-service.md) holds following trains at stations behind a delayed driver. Some outer calls move by seconds so the train can brake and stop within the mapped limits.
- The [train](metro-m300.md), [islands](metro-stations.md), [outer halls](metro-outer.md) and [tunnels](metro-bore.md) use estimated details and original geometry. The [entrances](metro-entrances.md) connect to [fitted passages](metro-passage.md) with moving steps. See the [western](metro-west-rebuild.md), [central](metro-central.md) and [eastern](metro-east-halls.md) station comparisons for the modeled routes and omissions. Intermediate bends and halls are approximate; not all entrances, shopping galleries or lifts are playable.
- [Departure boards](metro-displays.md) use the journey clock. [Platform groups](metro-crowd.md) and [passengers](metro-passengers.md) are visual actors. Boarding is available at an open door even when nearby passengers are moving.
- Use **Continue** to resume your last saved journey. The [Metro client](../src/metro/client.ts) offers separate Cab Practice on the 16-stop eastern pack only when the city lacks the shared Metro network.

## Reproduce the checks

For the 16-station city, use the [entrance inventory](metro-acceptance-inventory.md) and [open journey checks](issues.md#metro-section). Walk each route in both directions with the surrounding streets loaded. Check that the same walker crosses the physical threshold without a jump. Test boarding, stepping off at a connected platform and resuming the trip. A map marker alone does not establish a usable route.

### Shorter local builds

The following checks use the ten-station Koivusaari to Kulosaari build. The [client replay](metro-client-replay.md) checks a fixed set of shorter routes and rejects the 16-station city.

Use the [build instructions](metro-sources.md) for a city with the ten-station pack. Install the optional speech files using the [speech guide](announcements.md). Then run the following in a prepared checkout.

```sh
npm run build
METRO_FILE=web/city/metro.rc node --test tests/metro-*.test.mjs
node qa/metro_service.mjs web/city/metro.rc
.venv/bin/python qa/metro_walk.py --hz 15
.venv/bin/python qa/metro_walk.py --hz 60
.venv/bin/python qa/metro_hall_routes.py
.venv/bin/python qa/metro_harbour.py
.venv/bin/python qa/metro_passage.py  # optionally --legacy-city PATH_TO_EIGHT_STOP_CITY
.venv/bin/python qa/metro_checkpoint.py  # optionally --previous-city PATH_TO_PRIOR_CITY
.venv/bin/python qa/metro_client.py --links desktop phone short landscape
.venv/bin/python qa/metro_client.py --webkit --links phone
.venv/bin/python qa/metro_views.py
.venv/bin/python qa/metro_views.py --portals
.venv/bin/python qa/metro_views.py --underpass
.venv/bin/python qa/metro_map.py
```

The client check exercises the planner, cab controls, boarding, alighting, settings, street transfers and return to the menu. It verifies street Continue before entering, then Resume and Continue on the same train after entering. The checkpoint replay opens a fresh browser context with persisted storage captured while moving, before any unload event. It also checks returning to the street and, when provided, upgrading from a previous pack. It also checks control overlap and projected instrument bounds. The four viewport sizes are emulations. They do not measure memory pressure on a physical phone.

The view check starts the actual game, fixes the random seed and follows the same through trip in both directions. Each stop has a cab, window, exterior and walking view. The camera also samples each departure, tunnel midpoint and approach. The eight-station run produced 268 matching camera pairs over Light and High. At 15 and 60 simulation steps per second, the largest mean absolute colour difference was under 0.001 on an 8-bit channel. The portal check follows the moving cab at noon and the saloon at 21:00 through the two tunnel mouths. It compares 730 matched frames, including the point where the surface first draws. Another 830 pairs follow the train through the eastern underpass. Both sequences matched at the two simulation rates on the test machine. This comparison checks the rendered scene alone. The interactive test covers the controls and overlays.

At the platform the seated camera looks out past a passenger who stays on the same seat between stops. Tunnel views from the window are dark and repetitive. Use the cab to see the changing curve, trackside lights and station approach.
