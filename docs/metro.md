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
- Use **Continue** to resume your last saved journey.

## Reproduce the checks

For the 16-station city, use the [entrance inventory](metro-acceptance-inventory.md) and [open journey checks](issues.md#metro-section). Walk each route in both directions with the surrounding streets loaded. Check that the same walker crosses the physical threshold without a jump. Test boarding, stepping off at a connected platform and resuming the trip. A map marker alone does not establish a usable route.

For the shared scene, run the regional journeys against a staged city. They walk every entrance, resume old saves and ride both Metro lines:

```sh
npm run build
python -m qa.regional_selector STAGED_CITY --rooms --legacy
python -m qa.regional_selector STAGED_CITY --ring
```

`METRO_FILE=PATH/metro.rc node --test tests/metro-*.test.mjs` and `node qa/metro_service.mjs PATH/metro.rc` check the timetable, train motion and boarding of a shorter rail pack. The game itself opens the Metro only in a city with its shared rail network.
