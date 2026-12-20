# Public Metro lift contacts, 20 December 2026

Run from the repository root with Node 20 and the original geometry20
directory containing release.json. The audit reads the archive and builds
the light rooms in memory. It needs no server, GPU or city bake.

```sh
npm ci
node qa/metro-lift-access.mjs /path/to/geometry20
```

[The audit](../tooling/qa/metro-lift-access.mts) checks the released app
and city pair, public admission, prepared room owners, east atlas and
assembled station contacts. It uses a canvas stub for artwork. It seeds a
walker at a landing with the car away, tests the closed approach, calls,
waits, walks in, requests a destination twice, rides the moving support,
exits, re-enters and returns. Each pair of floors runs at 15 and 60 Hz.
The second run normally calls from the opposite end. A failed ride,
missing floor control, changed car count, missing direction, missing required
transfer or missing archive fails the command.

**78 cars, 98 floor pairs, 196 round trips.** All returned to the starting
landing. All 32 directions had a walk from a lift lobby to a nominal M300
door position and back. The two columns below give example zero-based
door indices at the scheduled stop alignment. A terminal arrival edge
counts as a physical position only. The audit does not board a train.

| Station | Cars | Direction 0 | Direction 1 | Bank used for the edge and remaining checks |
| --- | ---: | ---: | ---: | --- |
| Tapiola | 10 | 1 | 11 | West 1, T–M. Door A interior reached. H connects to the east car and both west cars via L. |
| Aalto-yliopisto | 8 | 11 | 1 | A platform 1. Change to A street 1 and A interior reached. Both B platform cars reach B street incline 1. |
| Keilaniemi | 10 | 11 | 0 | A/F 1. Change to A 1 and A interior reached. Both B/G cars reach B 1. |
| Koivusaari | 4 | 11 | 0 | Sotkatie 1 incline and A interior. |
| Lauttasaari | 6 | 10 | 1 | Otavantie B incline and B interior. A has a separate change at Gyldénintie. |
| Ruoholahti | 2 | 0 | 6 | West lift 1 and A interior. |
| Kamppi | 6 | 11 | 2 | D, H72153 from E to M. Both D cars also reach K. West A/B/C rides alone do not prove an edge connection. |
| Rautatientori | 7 | 8 | 8 | Kompassitaso to Laituritaso. Both deep cars connect to the Kaivotalo B incline. |
| Helsingin yliopisto | 5 | 0 | 11 | Incline 1 to B lift at the hall. A interior reached separately. |
| Hakaniemi | 3 | 11 | 0 | North platform 1 to B street lift and B interior. D is market hall only. |
| Sörnäinen | 4 | 11 | 0 | Incline 1 to Vaasanpuistikko B 2. B has street-facing car doors. |
| Kalasatama | 5 | 4 | 7 | South and north A cars respectively. REDI A floor 2 has no edge proof in this run. |
| Kulosaari | 1 | 0 | 11 | A lift and A interior. |
| Herttoniemi | 2 | 11 | 0 | AB lift. C also reached both edges. Door interiors unresolved. |
| Siilitie | 1 | 11 | 0 | B street to ticket hall and B interior. |
| Itäkeskus | 4 | 11 | 0 | D and C respectively. Both A/B cars also reached their own deck. |

## Six required changes

The 110-point search missed these routes. The audit now walks each named
route out and back with the same player pose. The turns are fitted to the
game. HSL diagrams establish the connections. The photographs show bank
approaches and obstacles but do not locate the exact lift sills.

- [Tapiola](metro-tapiola-passenger-route.md) uses the 11 August 2025 map.
  Both west cars lead around the casing and along the L gallery. The east
  car joins the approach to H beyond the short bank. Compare the
  [west lobby and Elo approach photos](metro-station-references.md#tapiola--hagalund--ainoa-exterior).
- [Aalto](metro-aalto-station.md) uses the 11 August 2025 map and ALA's
  Tietotie bank and hall photos. Leave B platform car 2 across the landing,
  then follow the bend in the long gallery to B street incline 1.
- [Keilaniemi](metro-keilaniemi.md) uses the June 2024 map. Both B/G
  platform cars lead around the north bank to B street car 1. Compare
  ALA's [side view](https://ala.fi/wordpress/wp-content/uploads/2016/05/TU-161026-keilaniemi-metro-010-screen-1140x760.jpg) and [hall view](https://ala.fi/wordpress/wp-content/uploads/2016/05/TU-171013-keilaniemi-metroasema-016-screen-1140x760.jpg).
  This walk stays in the B/G hall and does not test the G street car.

## Floor controls

All ten three-stop cars offered both destinations at the cabin centre.
The audit selects each floor by label through the primary **E** or alternate
**L** action. It checks arrival and rejects duplicate requests.

Previously both Kamppi D cars required moving toward the panel for the
second destination. That left 12 round trips without an alternate control
at the centre. Both now share the common cabin controls. The audit fails
if either destination is missing. The Geometry 20 run reported
`6 of 6 required transfers returned, 0 round trips missing a control`.

## Evidence limits

The log identifies each public entrance by label and ID, each car by name
and position, and each floor by its actual prompt. Fixed shutters locate
candidate cars. Custom cars use surveyed contact positions. A sign, shaft,
escalator, unmounted factory or prompt alone earns no ride. Finnoo and
Soukka are absent from this archive.

The walking probes run separately from timed rides. They replay short
moves in both directions, reject belt carry and require level support.
The edge probe runs with the 15 Hz sample. The bounded search stops at
one reachable target per query. An unverified link can mean the search
missed a turn or another candidate won. The interior target is 40 cm
inside a public threshold. A set of passing segments cannot certify an
uninterrupted walk from pavement through the selector and back. Street
handoffs, phone layout, touch and keyboard input, visual interlocks and
live boarding remain untested.
