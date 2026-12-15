# Mixed fleet journey checks

The scheduled trip determines the next line. At Maistraatintori and Arabianranta the scheduled trip can use a different line from a manual cab. The check verifies the new trip, vehicle identity, shared platform and registered route pairing together.

Run from the repository root with Node 20 and the compiled city available locally. Keep a second copy of the original 1.3.0 city for the legacy check. The two directories must contain different platform data.

```sh
npm ci
FLEET_CITY=web/city FLEET_LEGACY_CITY=/path/to/1.3.0/web/city node --test tests/fleet-acceptance.test.mjs
```

Without the environment variables the two generated-city tests skip. The two small capability tests always run. To isolate either city and see the replay counts or the failing trip, run these commands after building.

```sh
node qa/fleet_acceptance.mjs web/city
node qa/fleet_acceptance.mjs /path/to/1.3.0/web/city --legacy
```

The current city must admit X54 on both directions of 4 and 5. The old city must reject those choices and saves. Both must reject 5T. A synthetic pair also tests the case where only one direction has been refreshed.

The CPU replay selects the first linked forward trip after 10 am in timetable order for each eligible X34 direction. It repeats 4 and 5 with X54. Each replay starts just before the final chart arrival and allows a minute for a held car to change duties. It checks the successor trip, route, physical car and saved identity at 15 and 60 Hz. Additional routes can join without changing a network size constant.

On 4 and 5 the test also starts eight seconds before departure. It positions the rider at each of five doors, checks the actual landing, walks a frame, reloads the JSON save and boards through the same door. It switches seats, stands, takes the cab, parks, continues and reclaims the car. Map transfers use live entries and the finder’s ride options. A separate one-second traction check starts on sloping track beside a hydrated road surface and continues the saved cab.

These are focused session checks. They omit full-route driving, road actors, rendered clearance and UI input dispatch. The integration review covers the browser separately.
