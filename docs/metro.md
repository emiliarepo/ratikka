# Helsinki by metro

Choose **Metro** on the title screen. Pick a station, direction, day and time. **Ride** takes a window seat, **Drive** puts you at the M300 controls and **Explore** starts on the platform. You can also find a red M on the city map and walk to an entrance. Search by station name in Finnish or Swedish, entrance letter or street.

The eight stations are Ruoholahti, Kamppi, Rautatientori, Helsingin yliopisto, Hakaniemi, Sörnäinen, Kalasatama and Kulosaari. M1 and M2 use the same tracks here. Trains show their actual onward destinations. The player leaves the train at the last station of the installed section.

## A first trip

1. Start at Ruoholahti and choose Kulosaari. Look for an orange train and check the time on a platform board.
2. On foot, move with WASD or the joystick. Drag to look around. **T** waits for the next departure on the nearer track and places you beside an open door. **E** boards or steps out.
3. On the train, **C** cycles through the window, platform and cab views. In the tunnel the outside camera uses the cab. **M** shows the stops and departure times. **X** switches between normal, double and quadruple speed.
4. To drive, press **Q** at a station with the doors open. Close them with **Space** and watch the departure countdown. Hold **W** for power or **S** to brake. **F** gives an emergency stop. Automatic braking protects the platform stop. Use **Space** again to open the doors.
5. After Sörnäinen, watch the train climb out of the tunnel. Kalasatama has a [platform on each side](kalasatama.md). The doors open on the right. Stay aboard to cross the water to [Kulosaari](kulosaari-station.md), where the doors open on the left.
6. If you get off at Kalasatama, **T** waits for the next train on your side. Choose **Other platform** or press **R** to transfer by the concourse. Then press **T** for the train back. On the shorter seven-station build the eastbound track ends here and **T** takes you to the return service.
7. To return to street level, walk to a marked exit and press **E** at its landing. Kalasatama has two street doors marked A. The map distinguishes the north and south doors. At Sörnäinen the connected entrances A–E share a landing. At stations with an island platform, walk across the island to change trains.

The station names and announcements are bilingual. The voices are AI-generated. Sound settings control announcements, voices and captions. The station buskers and passing groups vary between visits.

## What the simulation covers

- The [central alignment](metro-sources.md), [first extension](metro-extension.md), [Sörnäinen](metro-east.md), [daylight section](metro-daylight.md) and [water crossing](metro-kulosaari.md) use the same local coordinates and service week as the trams. The [dispatcher](metro-service.md) holds following trains at stations behind a delayed driver. Some outer calls move by seconds so the train can brake and stop within the mapped limits.
- The [train](metro-m300.md), [islands](metro-stations.md), [outer halls](metro-outer.md) and [tunnels](metro-bore.md) use estimated details and original geometry. The [entrances](metro-entrances.md) link the two levels explicitly. Escalators are static and corridors are abbreviated.
- [Departure boards](metro-displays.md) use the journey clock. [Platform groups](metro-crowd.md) and [passengers](metro-passengers.md) are visual actors. Boarding is available at an open door even when nearby passengers are moving.
- The game keeps the previous street or tram save during an underground ride. A metro session cannot yet resume after reloading the page. A city without the optional metro pack keeps its original menu.

## Reproduce the checks

Use the [build instructions](metro-sources.md) for a city with the eight-station pack. Install the optional speech files using the [speech guide](announcements.md). Then run the following in a prepared checkout.

```sh
npm run build
METRO_FILE=web/city/metro.rc node --test tests/metro-*.test.mjs
node qa/metro_service.mjs web/city/metro.rc
.venv/bin/python qa/metro_client.py --links desktop phone short landscape
.venv/bin/python qa/metro_client.py --webkit --links phone
.venv/bin/python qa/metro_views.py
.venv/bin/python qa/metro_views.py --portals
.venv/bin/python qa/metro_views.py --underpass
.venv/bin/python qa/metro_map.py
```

The client check exercises the planner, cab controls, boarding, alighting, settings, street transfers and return to the menu. After entering from the street, it checks that City settings leave the saved clock alone and that Continue restores the same place and time. It also checks control overlap and projected instrument bounds. The four viewport sizes are emulations. They do not measure memory pressure on a physical phone.

The view check starts the actual game, fixes the random seed and follows the same through trip in both directions. Each stop has a cab, window, exterior and walking view. The camera also samples each departure, tunnel midpoint and approach. The eight-station run produced 268 matching camera pairs over Light and High. At 15 and 60 simulation steps per second, the largest mean absolute colour difference was under 0.001 on an 8-bit channel. The portal check follows the moving cab at noon and the saloon at 21:00 through the two tunnel mouths. It compares 730 matched frames, including the point where the surface first draws. Another 830 pairs follow the train through the eastern underpass. Both sequences matched at the two simulation rates on the test machine. This comparison checks the rendered scene alone. The interactive test covers the controls and overlays.

At the platform the seated camera looks out past a passenger who stays on the same seat between stops. Tunnel views from the window are dark and repetitive. Use the cab to see the changing curve, trackside lights and station approach.
