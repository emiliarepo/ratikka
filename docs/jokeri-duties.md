# Line 15 duties

Local core verification only. The compiler supplies both full routes, the HSL
week and the two reversing links from `profile.turns()`. Pass these through
`routesFrom`, `dutyRoutes` and `DutyTable` as for the central network.
No extra connector stop, line flag or clock conversion is needed. Retain the
20 m origin at H0711 and the full lead at E0776. Supply line 15 speed limits
before exporting production routes.

## What changes at the ends

The fitted Keilaniemi switch starts 164.81 m before E0777 and joins the
opposing rail 142.13 m from E0776. Itäkeskus measures 57.91 m and 31.38 m.
Search within 200 m and the adjacent service leg. After the crossover, sample
the departure rail toward its origin. Keep the incoming call's code and ID on
a pair of reciprocal reversing services. The door side is relative to travel.
The same car changes orientation on the departure chart at arrival, with no
extra passenger call. Manual drivers use the existing change-ends command.

`Route.turnbackLength` is the distance from the switch join to the departure
berth. Where that distance plus car spacing exceeds the normal 70 m protection,
hold an approaching car clear of the shared rail until the departure clears it.
Apply the same range to the traffic index and first-of-day admission.

## Repeat the private check

Use the [line 15 sources](jokeri.md) and grade inputs from [the height fit](jokeri-grade.md).
From the project root with Python dependencies installed, run the following.

```sh
mkdir -p .cache
python - <<'PY'
import json
from compiler import jokeri, jokeri_platforms, jokeri_grade

profile = jokeri.load()
jokeri_platforms.fit(profile)
jokeri_grade.fit(profile)
for route in profile.routes.values():
    route.finish()
with open('.cache/jokeri.json', 'w') as f:
    json.dump(dict(version=1, turns=profile.turns(),
                   routes={k: r.export() for k, r in profile.routes.items()},
                   schedule=dict(week=profile.week, routes=profile.schedule)), f)
PY
npm run build
JOKERI_DUTIES=.cache/jokeri.json node --test tests/jokeri-duties.test.mjs
```

This checks 1,840 trips, all 68 codes, both physical body orientations, parked
cab restore and door operation, complete chart movement and live session
handoffs at 15 and 60 Hz. The fixture uses the inherited speed profile from
`finish()`, so its running times and pairing counts are provisional. Platform
surfaces are simulated. Terrain, actual door landings, visuals and interaction
with street traffic need the integrated city.
