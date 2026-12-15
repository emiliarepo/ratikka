# Helsinki by metro

Choose **Metro** on the title screen. Pick a station, direction, day and time. **Ride** takes a window seat, **Drive** puts you at the M300 controls and **Explore** starts on the platform. You can also find a red M on the city map and walk to an entrance. Search by station name in Finnish or Swedish, entrance letter or street.

The five stations are Ruoholahti, Kamppi, Rautatientori, Helsingin yliopisto and Hakaniemi. M1 and M2 use the same tracks here. Trains show their actual onward destinations. The player leaves the train at the last station of the installed section.

## A first trip

1. Start at Ruoholahti and choose Hakaniemi. Look for an orange train and check the time on a platform board.
2. On foot, move with WASD or the joystick. Drag to look around. **T** waits for the next departure on the nearer track and places you beside an open door. **E** boards or steps out.
3. On the train, **C** cycles through the window, platform and cab views. In the tunnel the outside camera uses the cab. **M** shows the stops and departure times. **X** switches between normal, double and quadruple speed.
4. To drive, press **Q** at a station with the doors open. Close them with **Space** and watch the departure countdown. Hold **W** for power or **S** to brake. **F** gives an emergency stop. Automatic braking protects the platform stop. Use **Space** again to open the doors.
5. At Rautatientori, get off and walk to a marked exit. Press **E** at the landing to reappear on the corresponding street. Or cross the island and wait for a westbound train.

The station names and announcements are bilingual. The voices are AI-generated. Sound settings control announcements, voices and captions. The station buskers and passing groups vary between visits.

## What the simulation covers

- The [central alignment](metro-sources.md) and [two outer stations](metro-extension.md) use the same local coordinates and service week as the trams. The [dispatcher](metro-service.md) holds following trains at stations behind a delayed driver. Some outer calls move by seconds so the train can brake and stop within the mapped limits.
- The [train](metro-m300.md), [islands](metro-stations.md), [outer halls](metro-outer.md) and [tunnels](metro-bore.md) use estimated details and original geometry. The [entrances](metro-entrances.md) link the two levels explicitly. Escalators are static and corridors are abbreviated.
- [Departure boards](metro-displays.md) use the journey clock. [Platform groups](metro-crowd.md) and [passengers](metro-passengers.md) are visual actors. Boarding is available at an open door even when nearby passengers are moving.
- The game keeps the previous street or tram save during an underground ride. A metro session cannot yet resume after reloading the page. A city without the optional metro pack keeps its original menu.

## Reproduce the checks

Use the [build instructions](metro-sources.md) for a city with the five-station pack. Install the optional speech files using the [speech guide](announcements.md). Then run the following in a prepared checkout.

```sh
npm run build
METRO_FILE=web/city/metro.rc node --test tests/metro-*.test.mjs
node qa/metro_service.mjs web/city/metro.rc
.venv/bin/python qa/metro_client.py --links desktop phone short landscape
.venv/bin/python qa/metro_client.py --webkit --links phone
.venv/bin/python qa/metro_views.py
```

The client check exercises the planner, cab controls, boarding, alighting, settings, street transfers and return to the menu. After entering from the street, it checks that City settings leave the saved clock alone and that Continue restores the same place and time. It also checks control overlap and projected instrument bounds. The four viewport sizes are emulations. They do not measure memory pressure on a physical phone.

The view check starts the actual game, fixes the random seed and follows the same through trip in both directions. Each stop has a cab, window, exterior and walking view. The camera also samples each departure, tunnel midpoint and approach. The five-station run produced 160 matching camera pairs over Light and High. All 320 frames matched pixel for pixel at 15 and 60 simulation steps per second on the test machine. This comparison checks the rendered scene alone. The interactive test covers the controls and overlays.

At the platform the seated camera looks out past a passenger who stays on the same seat between stops. Tunnel views from the window are dark and repetitive. Use the cab to see the changing curve, trackside lights and station approach.
