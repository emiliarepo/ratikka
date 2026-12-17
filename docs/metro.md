# Helsinki by metro

Open **Ride along** or **Drive** and choose **M1** or **M2** on the city map. Both lines are in Beta. Pick a station, direction, day and time. **Explore on foot** also lets you start on a platform or by a red M on the street. Search by station name in Finnish or Swedish, entrance letter or street.

Walk into the marked entrance. Follow the bends and keep right on the escalators. Let go of the controls to ride a moving step. **E** or **Skip walk** takes the short way.

The default ten-station build covers Koivusaari, Lauttasaari, Ruoholahti, Kamppi, Rautatientori, Helsingin yliopisto, Hakaniemi, Sörnäinen, Kalasatama and Kulosaari. M1 and M2 use the same tracks here. Trains show their actual onward destinations. The player leaves the train at the last station of the installed section.

The [private western previews](metro-west-next.md) add [Keilaniemi](metro-keilaniemi.md) as the eleventh station and [Aalto-yliopisto](metro-aalto-station.md) as the twelfth. These are local [rehearsal packs](metro-corridor-qa.md), not the deployed service. Aalto-yliopisto is the western limit of that preview. A train may display Tapiola as its real-world destination, but the game does not yet include a playable Tapiola station or its turnback.

## A first trip

1. Start at Ruoholahti and choose Kulosaari. Look for an orange train and check the time on a platform board.
2. On foot, move with WASD or the joystick. Drag to look around. **T** waits for the next departure on the nearer track and places you beside an open door. **E** boards or steps out.
3. On the train, **C** cycles through the window, platform and cab views. In the tunnel the outside camera uses the cab. **M** shows the stops and departure times. **X** switches between normal, double and quadruple speed in Ride.
4. To drive, press **Q** at a station with the doors open. Close them with **Space** and watch the departure countdown. Hold **W** for power or **S** to brake. **F** gives an emergency stop. Taking the controls returns to normal speed. Brake for each station yourself; protection keeps a gap to the train ahead and stops at the end of the playable section. Use **Space** again to open the doors.
5. After Sörnäinen, watch the train climb out of the tunnel. Kalasatama has a [platform on each side](kalasatama.md). The doors open on the right. Stay aboard to cross the water to [Kulosaari](kulosaari-station.md), where the doors open on the left.
6. If you get off at Kalasatama, **T** waits for the next train on your side. Choose **Other platform** or press **R** to transfer by the concourse. Then press **T** for the train back. On the shorter seven-station build the eastbound track ends here and **T** takes you to the return service.
7. To return to street level, walk through the opening at a marked exit. Use **Street exits** to choose a different door at a shared landing or **E** to skip the walk. Kalasatama has two street doors marked A. The map distinguishes the north and south doors. At Ruoholahti the two doors share one hall; turn at the signed side passage for B. At Sörnäinen (A–E) and Helsingin yliopisto (A–B), **Change exit** or **R** also lets you switch routes inside the shared hall. At Helsingin yliopisto, go back to the common landing by the escalators to reach the opposite boarding strip.

The station names and announcements are bilingual. Sound settings control announcements, voices and captions. The station buskers and passing groups vary between visits.

## What the simulation covers

- The [central alignment](metro-sources.md), [first extension](metro-extension.md), [Sörnäinen](metro-east.md), [daylight section](metro-daylight.md), [water crossing](metro-kulosaari.md) and [western extension](metro-west.md) use the same local coordinates and service week as the trams. The [dispatcher](metro-service.md) holds following trains at stations behind a delayed driver. Some outer calls move by seconds so the train can brake and stop within the mapped limits.
- The [train](metro-m300.md), [islands](metro-stations.md), [outer halls](metro-outer.md) and [tunnels](metro-bore.md) use estimated details and original geometry. The [entrances](metro-entrances.md) connect to [fitted passages](metro-passage.md) with moving steps. See the [western](metro-west-rebuild.md), [central](metro-central.md) and [eastern](metro-east-halls.md) station comparisons for the modeled routes and omissions. Intermediate bends and halls are approximate; not all entrances, shopping galleries or lifts are playable.
- [Departure boards](metro-displays.md) use the journey clock. [Platform groups](metro-crowd.md) and [passengers](metro-passengers.md) are visual actors. Boarding is available at an open door even when nearby passengers are moving.
- Continue restores a saved platform walk, Ride or Drive. While you are in a passage, the game keeps your last valid checkpoint rather than dropping you midway down an escalator. Going back outside saves the street walk instead. A city without the optional metro pack keeps its original menu.

## Reproduce the checks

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
