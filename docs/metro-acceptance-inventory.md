# Metro walking acceptance inventory

The paired loopback city inventory checked for this work has 16 Metro
stations (Tapiola to Itäkeskus) and 38 unique packed entrance IDs.
This is the game's inventory, not a census of real entrances or evidence
that the game provides a correct walk. Some release notes describe sampled
journeys, not a pass at every door. IDs below are the packed keys; tests
must not use the display letter as the identity of a door.

| Station | Packed doors | Count |
| --- | --- | ---: |
| Tapiola | H | 1 |
| Aalto-yliopisto | A, B | 2 |
| Keilaniemi | A, B, F, G | 4 |
| Koivusaari | A | 1 |
| Lauttasaari | A, B | 2 |
| Ruoholahti | A, B | 2 |
| Kamppi | A, D | 2 |
| Rautatientori | A, Kaivopiha approach to B | 2 |
| Helsingin yliopisto | A, B | 2 |
| Hakaniemi | A, D | 2 |
| Sörnäinen | A, B, C, D, E | 5 |
| Kalasatama | Two distinct doors labeled A | 2 |
| Kulosaari | A | 1 |
| Herttoniemi | A, B, C1, C2 | 4 |
| Siilitie | A, B | 2 |
| Itäkeskus | A, B, C, D | 4 |

Rautatientori's frozen asset labels the Kaivopiha approach I, while the
app presents it as Via B; it is **not** the real B door on Kaivokatu.
The combined eastern admission contract binds 18 directional paths to
10 doors: Itäkeskus C serves the westbound deck, Itäkeskus D the eastbound
deck, and the other eight eastern doors serve both. A slice of platform
matching is not evidence that every branch in the hall is walkable.

## Lift-only routes and controls

For each station, record a step-free trip from the street to each boarding
edge and back. Identify the door, lift bank and floor names at every change.
Keep isolated tests separate from trips through the public selector.
A working escalator cannot qualify the lift route.

| Entrance | Required route | What to check on the return |
| --- | --- | --- |
| [Finnoo C](metro-finnoo-access.md), Finnoonsilta | Take the street lift to V. Walk to the common lifts and descend to M. | At V follow C to the street lifts. The Meritie incline leads to A/B. |
| [Soukka A](https://www.lansimetro.fi/asemat/soukka/), Soukantori | Use one of four direct lifts from floor 2 to M. | The deep cars stop at A and skip B. |
| [Soukka B](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/soukka_865x1180_12082024.pdf), Soukantie | Ride the local lift up from 1 to 2, then change at A for M. | Change at A and descend one floor. Verify the whole trip without stairs. |

At 15 and 60 Hz, repeat with keyboard and touchscreen. Start with the car
away. Check that the call prompt names the lift, waiting is visible and
the landing stays closed until arrival. Walk in and select each destination
without having to discover a hidden position in the cabin. Verify that
the buttons stay legible on a phone and that pressing twice cannot send
the car back. Check the arrival floor, the side that opens and the next
connection. Walk out, then call the empty car from the other end.
Record a failed or unavailable connection even if another exit works.

## Different scopes of passing tests

- `metro_entrances.py` draws signs and street approaches at selected
  poses. `metro_passage.py` probes older 8–12-station mesh fixtures and
  isolated escalator tracks, without the streaming city or ordinary input.
- `metro_walk.py` seeds a location and uses the legacy constrained passage
  adapter; it is a useful branch, lift-belt and street handoff regression,
  not a connected-world qualification.
- `metro_release_browser.py doors` covers the ten eastern Explore admissions
  and compatible cold Continue at two viewport/input profiles; `access`
  adds a representative Siilitie B real lift and Itäkeskus C boarding.
  This does not certify the other 28 doors or every complete trip.
- `metro_central_bank_local.py` starts by seeding a platform position
  and checks the central bank, Kompassitaso, the Asematunneli landing and
  three Continue poses. It deliberately omits the upper flight and
  does not decide the pavement/door seam.
- `metro_street_threshold.py` starts at the real Explore menu, walks
  outside, turns, descends with the W key, then backs into the square
  without an instant transfer. It logs contact-adjacent pose changes,
  a render depth-clear witness, and optional screenshots at real poses.
  The strict test rejects the old frame-depth clear. It does not assert
  arrival at the platform or preservation of the live tram world.

## Qualification order and gate

1. **Central A**: walk from real pavement through the open leaf, fit the
   upper bank, Asematunneli and Kompassitaso, then reach the platform.
   Return on foot, try off-axis entry and backing out part way, and test a
   closed neighboring panel with the same inputs. Qualify camera, motion,
   real floor and door identity on both sides; no teleport, route steering,
   global depth clear, substitute portal or reliance on an E skip. Test
   Continue on the upper stair, on Kompassitaso and near the lower bank.
   See the [street-world witness](metro-continuity.md#a-street-world-witness-after-the-street-geometry-passes)
   for the separate outdoor-traffic and tram-state gate.
2. **Cheap extension**: use Central's own Kaivopiha approach next to check
   the second real mesh connection without changing the route ID, but
   record it as an approach only. For the first distinct station, use
   Koivusaari A (single door and no alternate hall identity). Require
   the same walking and Continue checks, not a reuse of Central scenery.
3. **West stress case**: Tapiola H tests a higher outdoor deck, lift,
   doors and lower platform; compare Aalto A and B before widening the
   rollout because their entrances meet different levels/rooms. Keilaniemi
   G is an additional perpendicular branch check.
4. **East stress case**: Siilitie B must use the actual lift, including
   reopening and the same street level. Itäkeskus D must land on the
   supported deck; test that the opposite path is refused and compare
   A/B for legitimate cross-hall routing. Do not turn either into a
   flat corridor merely to share an interface.
5. For all 38, record entrance, tested deck and build/city pair. Record
   the inward and outward journeys separately, plus pose continuity,
   loading, contact, render and Continue evidence. Route counts and green
   asset contracts do not replace these rows. Recheck station-specific
   HSL plans and operator images separately; the reference does not
   prove centimetre accuracy or that every physical door is present.

## Reproduce the narrow Central gate

In the ordinary UI: **Explore on foot → Rautatientori, entrance A →
Start walking**. The baseline spawns facing out at the top. Walk a couple
of metres into Asema-aukio, turn towards the same door and walk in until
the floor is visibly below street level. Without selecting a menu
transfer, back out to the square, looking at the same opening. Use the
left or right edge as a second check rather than asking the game to
recenter. The playable win is not the appearance of an entry prompt.

For automation, serve the paired 16-station package on loopback and run
`python qa/metro_street_threshold.py http://127.0.0.1:PORT --require-depth`.
The harness uses the real UI for both desktop and narrow viewports.
Pass `--out DIRECTORY` to capture start, descent and returned street
frames. On the old passage the strict assertion is **known red** even
when player-pose deltas are small: it observes depth clears on the
default render target near the door, not on offscreen shadows or
fullscreen effects elsewhere. It separately tallies the known legacy
passage call site. Use `--preview` on a loopback integration with
`?qa&central-street`; use `--require-state` to add the checks for
separation state replacement and hidden street actors. Those render
flags do not prove an individually tracked tram was visible.

When the new entrance's route is available, pass `--waypoints` a JSON
array of objects with `name`, `point: [x,y,z]`, and optional `radius`,
`heightTolerance` and `capture`. It must include the actual `platform`
target below −20 m and end back outside Asema-aukio. Set regular
intermediate centres in narrow moving-belt lanes instead of aiming
at a single point 38 metres away. The helper steers with real arrow and
W keys and checks the floor height reached, without setting player
variables. This is a harness option, not proof the full path currently
works.

After the new upper link reaches the square-side stair, useful provisional
lower anchors are: the square-stair head and foot with the fitted apron
offsets; bank-local `(s,h,d)=(31.25,17.8,-7.5)` then
`(41.3,17.8,-7.5)` to clear the hall furniture; `(41.3,17.8,-.9)`
to line up with the main bank lane; and `(-2.2,0,-.9)` at the bottom,
with intermediate grade checkpoints. These coordinates describe the
current private mesh and need to be authenticated against the integrated
game, not used to fit the real station to the test.

## Real public entrance registry, checked 17 December 2026

**A letter in the HSL plan is not a verified game door.** The current
[HSL station-map index](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat)
links the editions below. The diagrams were visually checked against each
station's public door symbols and the existing paired game data. For game
paths, “modeled” is presence in the packed scene/access list, not acceptance.
Dated operator notices override positive access suggested by a map; mall
opening hours, live lift outages and ambiguous or historical access are
marked separately rather than assumed. Do not copy HSL imagery into assets.

| Station | Official map date | Labels/connections in audit | Labels with any non-retail pack match |
| --- | --- | --- | --- |
| Tapiola | [2025-08-11](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_11082025.pdf) | A, B, C, D, E, F, G, H, I | H |
| Aalto-yliopisto | [2025-08-11](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/aalto_yliopisto_865x1180_11082025.pdf) | A, B | A, B |
| Keilaniemi | [2024-06-17](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/keilaniemi_865x1180_62024.pdf) | A, B, F, G | A, B, F, G |
| Koivusaari | [2026-08-10](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/koivusaari_865x1180_10.8.2026.pdf) | A | A |
| Lauttasaari | [2026-08-10](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/lauttasaari_865x1180_10.8.2026.pdf) | A, B | A, B |
| Ruoholahti | [2026-08-31](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/ruoholahti_865x1180_31082026.pdf) | A, B | A, B |
| Kamppi | [2026-10-01](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kamppi_1730x1180_01102026.pdf) | A, B, C, D | A, D |
| Rautatientori | [2026-11-07](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/rautatientori_1730x1180_7.11.2026.pdf) | A, B, D, E, F, G, H, I, J, K, L, O, P, Q, R, S | A |
| Helsingin yliopisto | [2026-11-07](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/helsingin_yliopisto_865x1180_07112026.pdf) | A, B, C, D, E, F, G | A, B |
| Hakaniemi | [2026-11-07](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/hakaniemi_1730x1180_07112026_10kpl.pdf) | A–F; market-hall link | A |
| Sörnäinen | [2026-08-31](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/sornainen_1730x1180_31082026.pdf) | A, B, C, D, E | A, B, C, D, E |
| Kalasatama | [2026-11-07](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kalasatama_865x1180_07112026.pdf) | A, B, C, D | A |
| Kulosaari | [2026-08-10](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kulosaari_865x1180_10.8.2026.pdf) | A | A |
| Herttoniemi | [2026-03](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/herttoniemi_865x1180_03_2026.pdf) | A, B, C | A, B, C |
| Siilitie | [2026-02](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/siilitie_865x1180_02_2026.pdf) | A, B | A, B |
| Itäkeskus | [2026-02](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/itakeskus_865x1180_02_2026.pdf) | A, B, C, D | A, B, C, D |

Central is 15 current street pins plus the named Forum shared connection
I, not 16 separate street doors. The single A label itself has two
mapped pavilion contacts and an independent public lift, which must
not share one test result. No green check for Central B based on
the game’s Kaivopiha route. Older M/N captions need reconciliation with
the current plan, not a fictional new pavement mouth. At Hakaniemi the
[dated operator bulletin](https://kaupunkiliikenne.fi/uutisartikkelit/hakaniemen-metroaseman-torin-puolen-kulkuyhteys-metron-ja-katutason-valilla-poissa-kaytosta-1-10-alkaen/)
confirms A/B are the Metro entrances, D/E are retail-only, and C, F and
the market-hall link are closed. The plan crosses out the closed group. Kalasatama’s A north/south game variants count
as two approaches, not a separately verified HSL B; its B closure
requires up-to-date confirmation because the public map still labels it.
The December reference treats unavailable links differently from a station
that has never opened a planned door. [Länsimetro lists Koivusaari A at
Sotkatie 11 and keeps the future west entrance for later development](https://www.lansimetro.fi/asemat/koivusaari/).
The future branch is not included in the public route count. Check it is
not shown or walkable as an operating station entrance. This is separate
from any additional access on the Sotkatie pavilion itself. Keep both
this distinction and Hakaniemi's closures in the December reference;
an explicitly different operating-date snapshot needs fresh evidence.

Access variants for Itis and other malls do not require fabricating a
passage beyond the real building, or giving each shared lobby a new label.

`qa/fixtures/metro-public-entrances.json` records each door/connection,
its exact packed keys (including variants), real access caveats and
lift/direction work. Treat all generated rows as **untested** until
a build-specific runtime receipt proves the case. Typical triage:

```sh
python3 qa/metro_entrance_registry.py --pack path/to/metro.rc
python3 qa/metro_entrance_registry.py --write-checklist /tmp/metro-cases.json
python3 qa/metro_entrance_registry.py --pack path/to/metro.rc \
  --app-html path/to/index.html --city-release path/to/release.json \
  --receipts /tmp/metro-receipts.json --require-complete
```

For a positive case, follow the normal city pavement or authentic
public concourse to the correct opening. Cross and return via ordinary
walking and the applicable real lift, without stage restarts, shortcuts
or assigned poses. Record each direction separately with the correct
platform identity, actual floor/render optical continuity and a valid
cold Continue. Check an adjacent solid surface as a negative control.
For a closed passage test that its currently legal path is accurately
restricted; for a retail-only path admit the retail access but not
platform travel. Conflicting evidence and game-only proxies have
explicit evidence/negative entries, not an automatic green row.
For each named label with multiple actual approaches, prove each
before considering the shared route complete.

The receipt validator checks case coverage, required attestations, and
the exact browser app and city release identifiers. Use the HTML and
release manifest from the actual tested address; the validator also
checks that the Metro file matches the release manifest. Observe
actual player movement, rendered frames and save/reload before
recording a pass; a structurally valid JSON receipt cannot prove a walk.
