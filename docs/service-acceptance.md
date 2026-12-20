# Service acceptance

The [selector](../src/linjat/model.ts) lists tram lines 1, 1T, 4 and 10
as Beta. The [expanded-city journeys](full-replays.md) and [Line 8 review](line-8-review.md)
record the checks for 5, 5T, 7 and 8. [Line 6](line-6-review.md) and
[Line 9](line-9-review.md) each passed eight local geometry20 rides.
Both services have left Beta. Their reviews cover road traffic, clearance and street access.

## Reproduce

Run from the repository root with a built client and a matching city. The CPU checks accept another city directory as their first argument. The browser test uses the local web directory, Playwright and Chromium.

```sh
npm ci
node qa/service_acceptance.mjs web/city --list
node qa/service_acceptance.mjs web/city 5 5T 7 8 9 --transfer
node qa/service_acceptance.mjs web/city 5 5T 7 8 9
node qa/service_acceptance.mjs web/city 8 --origin
node qa/service_acceptance.mjs web/city 8 9 --connector
node qa/network.mjs web/city > /tmp/ratikka-network.json
node qa/service_acceptance.mjs web/city \
  --at 5-0=4850 --at 5-1=877 --at 5T-0=3129.091 --at 5T-1=3016.025 \
  --at 1T-0=8681.903 --at 1T-1=2447.064 --at 8-0=933.468 --at 8-1=4358.874
PYTHONPATH=qa python tests/service_acceptance.py
```

The original reference city below failed the network scan. The central audit includes expected ride failures. Run each command separately. The service tool writes JSON lines to stdout and stop progress to stderr. Omit line numbers to include all playable pairs. Use `--after 61200` for the first linked duty at or after 17:00 on the first active weekday and weekend day. The default is 40,000 service-day seconds. If no linked duty remains that late, the tool uses the first linked duty that day. Check the printed trip IDs.

- `--list` compares the timetable with the bundled service feed, checks atlas destinations and stop names and codes, and checks restricted calendars against the selector. Counts cover seven days starting on the feed's Monday. The worst start slip compares adjusted departure with published departure.
- A full ride starts on the platform eight seconds before adjusted departure. The passenger boards the assigned vehicle, exits through a working door at each stop and reboards from that landing. The simulation keeps the road fleet, shared tracks and queues live. At an ordinary terminus it checks the next route and vehicle identity. On routes with an extra non-passenger connector, the check ends on foot at the final passenger stop. Test those handoffs separately.
- The delay column measures the first observed door opening above 90% against the adjusted arrival. It includes door travel. The origin row records boarding against departure. The tool flags a frozen duty clock of 45 seconds or a 300-second delay at any stop. These screening limits adapt the road-ride check. It keeps observing up to a 180-second freeze or 900 seconds beyond planned arrival so a late finish remains visible. The 25 m/s displacement check catches jumps. It does not enforce local speed limits.
- `--origin` checks the assigned vehicle eight seconds before adjusted departure. A miss fails the check even if the tram arrives during the next minute of observation.
- `--connector` checks only directions with an extra non-passenger stop. It follows the vehicle across the handoff from a fresh terminal approach.
- `--transfer` starts a fresh session at the intermediate stop with the shortest scheduled change to another line. It boards, alights and waits in place for a different vehicle on that line for up to ten minutes. A skipped case provides no evidence. The reported elapsed time begins before the first departure. This does not prove a late through passenger catches the advertised trip.
- `--at` takes direction and metres along the track. It starts a fresh traffic snapshot about 60 m before the target, applies the queue at zero elapsed time and follows the car to 60 m beyond. It records that initial correction separately from section displacement in metres and yaw change in radians per step. The network scan independently checks decks, approach geometry, terrain, buildings and landings. Inspect its failures, warnings and missing spans for each direction.

## Central release audit

The results and label recommendations below belong to earlier builds. The route reviews above supersede them for the sampled departures.

The recovered rides used client `c68b766` for the week of 14 December
2026. Its package still said 1.2.0. The only changes under `src` through
1.3.0 (`cdfed9d`) were in neighbourhood encounters, street encounters
and release text. The service simulation was unchanged. QA revision
`8ad5093` added origin, connector and camera checks without changing
the runtime. SHA-256 prefixes for
`paths.rc`, `timetable.rc` and `traffic.rc` were `42937d35bf14`,
`3f9d999e5bf9` and `3359dd5e71ac`. These recommendations apply only to
this combination. The audit changed no labels or public files.

The saved network scan (`5aa184d6f95a`) passed all 30 directions
and 1,462,848 samples across 2,171 cells. All ten directions below had
zero missing spans. The 189 network warnings include coarse ground and
individual door misses. Each flagged platform below admitted three of
five door probes. The full rides test the passenger's actual landing.
They do not test every door.

### Full rides and transfers

Each pair of delays gives the maximum seconds behind the adjusted chart
at 15 and 60 Hz. Each row covers one departure at both rates. Monday and Saturday
are the first active weekday and weekend dates. The two transfer runs per
row start separately at the listed platform.

| Direction | Day | Departure | Calls per ride | Delay at 15 Hz | Delay at 60 Hz | Planned next duty | Change |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| 5-0 | Mon | 11:13 | 17 | 91.35 | 91.18 | 5-1 | H0403 to 4-1 |
| 5-1 | Mon | 11:16 | 18 | 37.16 | 37.08 | 5-0 | H0406 to 2-0 |
| 5T-0 | Sat | 11:08 | 18 | 71.53 | 71.44 | 5T-1 | H0409 to 4-1 |
| 5T-1 | Sat | 11:15 | 18 | 84.79 | 84.68 | 1T-0 | H0302 to 6-1 |
| 7-0 | Mon | 11:14 | 30 | 52.73 | 52.71 | 7-1 | H0664 to 9-0 |
| 7-0 | Sat | 11:09 | 30 | 33.90 | 33.72 | 7-1 | H0113 to 4-0 |
| 7-1 | Mon | 11:13 | 29 | 33.20 | 33.08 | 9-0 | H0302 to 6-1 |
| 7-1 | Sat | 11:17 | 29 | 6.92 | 6.94 | 9-0 | H0302 to 3-1 |
| 8-0 | Mon | 11:13 | 15 | 63.93 | 63.87 | 8-1 | H0313 to 7-0 |
| 8-0 | Sat | 11:16 | 15 | 94.60 | 94.45 | 8-1 | H0313 to 7-0 |
| 8-1 | Mon | 11:04 | 0 | No boarding | No boarding | 8-0 | H0314 to 1-1 |
| 8-1 | Sat | 11:12 | 0 | No boarding | No boarding | 8-0 | H0250 to 9-1 |
| 9-0 | Mon | 11:07 | 27 | 120.44 | 84.34 | 9-1 | H0664 to 2-1 |
| 9-0 | Sat | 11:13 | 27 | 14.39 | 14.34 | 9-1 | H0824 to 7-0 |
| 9-1 | Mon | 11:14 | 27 | 89.89 | 90.57 | 7-0 | H0665 to 7-1 |
| 9-1 | Sat | 11:17 | 27 | 133.66 | 134.70 | 7-0 | H0665 to 7-1 |

### Street checks and recommendations

All 80 short approach runs passed. The separate timetable check covered
16,987 trips and 16,303 handoffs. The drive menu and map matched for all 52 service
samples. The extended
browser fixture captured 77 views. All 34 walks passed in both directions,
including 29 platform paths that start at the game's boarding point and
run back 12 m. Some directions share a platform. The cab and seat views use
the stationary line 3 Valmet fixture. Its signs and other trams in the
scene cannot establish the live duty or vehicle separation. The local
menu music request returned HTTP 404. No page error occurred.

- **5. Retire Beta.** All 70 visits and four transfers passed. The longest
  hold was 30.07 s. The passenger windows show the Crusellinsilta deck and
  cables, and both approaches are walkable. Simonkatu and Kanariankatu
  retain coarse ground warnings. H0232 has two missed door probes.
  The red cycleway edge near Saukonkatu is jagged.
- **5T. Retire Beta.** All 72 visits and four transfers passed. The longest
  hold was 30.07 s. Both inbound runs continued as 1T. The H0409 change
  took up to 246.28 s. The Kampintori turn peaks were 0.094241 and
  0.088244 rad. Both cab views show continuous rails across the zebra
  crossing. The side walk passed 153 steps each way. Plain façades,
  Simonkatu coarse ground warnings and the two H0232 misses remain.
  The separate Saturday 07:30 staged passenger issue in `qa/road-ride`
  remains outside this sample. The 11:08 platform start cannot clear it.
- **7. Retire Beta.** All 236 visits and eight transfers passed. The
  longest hold was 30.07 s. All four inbound rides became 9 at the West
  Terminal. Both directions show the curves at Kampintori, Snellmaninkatu
  and Asemapäällikönkatu. The Pasila seat views include the station
  frontage, partly hidden by the car interior. H0232 and H0131 retain
  door warnings. Coarse ground warnings include Velodromi, Simonkatu,
  Asemapäällikönkatu, Snellmaninkatu and Länsilinkki.
- **8. Keep Beta.** All four inbound rides failed before boarding at
  Arabianranta. The four outbound rides passed 60 visits and all eight
  independent transfers worked. The railway underpass and the lower
  line 13 route beneath Hämeentie are open in both directions. The
  stationary camera tram overlaps another car in the two Ruusulankatu
  tail views. These views cannot confirm live clearance there. H0128,
  H0129, H0320, H0321 and H0330 retain door warnings. There is also a
  coarse ground warning near Ruusulankatu.
- **9. Keep Beta.** All eight rides reached the final passenger stop
  (216 calls) and all eight transfers worked. Both Saturday inbound
  rides exceeded the hold limit. The cab and seat fixtures reported
  no blocked cameras. Door warnings remain at H0232, H0257 and H0652.
  The coarse ground checks flagged Simonkatu, Sturenkatu, Esterinportti,
  Asemapäällikönkatu, Eevanmäki and Länsilinkki.

### Origin and connector checks

All eight independent connector probes passed at 15 and 60 Hz on Monday
and Saturday. They start eight seconds before the last passenger arrival,
follow the same vehicle to the next service and test alighting and
reboarding. Peak delay was 23.03 s on 8-1 → 8-0 and 1.67 s on 9-0 → 9-1.
These probes do not cover the trip to the terminal.

On 8-1 at H0327 the incoming 8-0 was still moving with closed doors
eight seconds before adjusted departure. The preceding 6-1 was scheduled
to depart 22 s before the incoming arrival on both days. The assigned
tram first became boardable 0.80 s after adjusted departure on Monday
and 11.40/11.37 s after it on Saturday. The adjusted starts already
included 347 and 467 s of slip respectively. The shared berth schedule
identifies the preceding duty but does not isolate a cause.

### Saturday 9-1

On trip `1009_20261211_La_2_1117` the duty clock froze for 45.40 s at
15 Hz and 45.48 s at 60 Hz. The limit is strictly below 45 s. The 15 Hz
trace put the hold at 4,200.602 m between H0250 and H0256 near local
(x, z) = (302.22, −1890.79). At 11:35:39 the trace showed no other
tram projected within 65 m ahead. That check cannot identify a road
blocker. Both rides reached H0239 and turned into 7-0.

A private build of runtime `1f9081c` still failed both rates on the
same city. I used the `8ad5093` service replay with a Saturday 9-1
filter and logged holds above 44.9 s. The original freeze did not recur
at 4,200.602 m. Instead, between H0344 and H0239 at 9,886.500 m the
clock froze for **153.53 s at 15 Hz and 153.67 s at 60 Hz**. Both rides
completed all 27 calls and the 7-0 handoff. Peak delays were 177.39
and 177.34 s, below the 300 s limit. The hold alone failed the check.
The runtime includes multiple traffic and separation changes since the
baseline. These two runs do not isolate the effect of the last commit.

## Local scheduling follow-up

Client `6ff1923` replayed the same eight trips on the same city files.
All eight reached the next service after 142 platform visits. Peak delays below are in simulated seconds. The
longest continuous hold was 30.07 seconds. The road fleet, tram separation,
door cycles and screening limits remained enabled.

| Direction | 15 Hz | 60 Hz |
| --- | ---: | ---: |
| 5-0 | 89.68 | 89.51 |
| 5-1 | 97.16 | 97.10 |
| 5T-0 | 70.93 | 70.79 |
| 5T-1 | 74.67 | 234.52 |

On the original Monday 15 Hz run, the same stopped car blocked 5-0 at
650 m and again at 676 m. A different car ahead near 4917 m gained only
about 12 m in two minutes. Waiting trams kept all that delay at later
stops, even when the timetable allowed 36 seconds for boarding. Late
cars can now use [spare dwell](separation.md) while doors are fully open.
The 5-0 tram recovered by H0424 at both rates. Traffic still varies.
Saturday 5T-1 reached H0823 about 235 seconds late at 60 Hz and finished
about 160 seconds late. Its original 60 Hz peak was 47.59 seconds.

The [West Harbour order](viikonloppu.md#local-west-harbour-dispatch)
reduced Saturday's 07:51 adjustment from 407 to 25 seconds. The weekly
maximum fell from 407 to 85 seconds on 5T-0 and from 407 to 36.5 seconds
on 1T-0. The path-only service check covered 16,987 trips and 16,303
handoffs. The 07:51 and 07:57 departures both admitted the expected
vehicle at both rates with shared rails enabled. The eight transfer
probes passed, including the 319-second H0409 change.

### Kampintori fixture

The [compiler correction](viikonloppu.md#geometry-and-open-checks) reduced
the peak turn to 0.094241 radians on 5T-0 and 0.088244 on 5T-1. Run
`python -m pytest -q tests/test_viikonloppu.py` with the matched sources.
All eight checks passed, including platform jambs, the OSM crossing scan
and the joins at the ends of the route.

For a local render without a city build, replace only the 5T horizontal
points, lengths and stop chainages in a temporary copy of the reference
paths with the output of `viikonloppu.routes(service, True)`. Keep the old
heights, speed samples, sharing and tiles. At 3129.091 and 3016.025 m
the four 120 m approach probes passed. Maximum section yaw per frame
was 0.01361 radians at 15 Hz and 0.00342 at 60 Hz. Both cab shots
(`kamp0`, `kamp1`) showed continuous rails through the zebra crossing.
The `kamp-side` walk covered 153 steps in each direction. The blank walls
beside the crossing and repetitive windows still stand out. The fixture
keeps the line 3 cab setup. Repeat on the integrated city after the next
grade fit and rail export. The complete rides above used the original
city, including the original Kampintori chords.

## Original local reference results

Client `7abf409`, week of 2026-12-14. SHA-256 prefixes for paths, timetable and traffic were `a9e1a13fe7f9`, `3f9d999e5bf9` and `94714ea37971`. These results describe a local copy of the public city. Rerun on the integration build.

The inventory selected 52 direction and day combinations across 30 directions, including 32 Beta combinations. The drive menu and live map directories agreed on labels and badges. The original browser test saved 15 views under `.local/captures/service`. It also walked five short segments in both directions.

All eight full rides reached the next service with 142 stop visits. Each row gives the worst observed delay in seconds. Starts matched published times for these samples.

| Direction | Day and departure | Stops | 15 Hz | 60 Hz | Next direction |
| --- | --- | ---: | ---: | ---: | --- |
| 5-0 | Mon 11:13 | 17 | 324.07 | 324.10 | 5-1 |
| 5-1 | Mon 11:16 | 18 | 301.93 | 167.74 | 5-0 |
| 5T-0 | Sat 11:08 | 18 | 44.60 | 180.35 | 5T-1 |
| 5T-1 | Sat 11:15 | 18 | 171.39 | 47.59 | 1T-0 |

The longest continuous freeze was 32.27 seconds. On 5-0 the delay grew from about 113 seconds at H0407 to 324 seconds at H0409 near local x,z (935,272). On 5-1 at 15 Hz the last leg from H0344 to H0345 near (-2068,1883) added about 78 seconds. These locations bound the delays. The runs do not isolate which vehicle or junction caused them.

The Saturday 07:51 departure `1005T_20261211_La_1_0751` from H0238 near (-1672,2108) moved 407 seconds later during duty planning. That is a timetable finding. The full weekend replay used the 11:08 departure. Separate transfer probes succeeded at both rates from 5 to 4 at H0403 and to 2 at H0406, and from 5T to 4 at H0409 and to 6 at H0302. The H0409 change took about 319 seconds against a planned departure gap of 180 seconds.

### Track and street review

- The network scan found no hard failures on 5. Simonkatu still has rail surface warnings near (-642,130) and (-657,101). Cab frames show the curve and crossing, but a still cannot resolve millimetre-scale surface overlap.
- At Kampintori, 5T-0 changed track heading by 0.148829 radians near (-850.73,370.46) and 5T-1 by 0.110011 near (-851.40,365.29). Both exceed the scan's 0.1 limit. The Valmet bodies crossed without a displacement failure. The largest per-step section yaw there was 0.01435 radians at 15 Hz and 0.00360 at 60 Hz. The cab views show continuous rails. The two measurements use different distances and should not be compared as equivalent angles.
- The Crusellinsilta passenger views show the deck and cables through the side windows. The West Terminal view shows the shared berth. The Saukonkatu walking view shows a jagged red cycleway edge and a bare parcel. The Kampintori side street has plain block façades. The browser uses the existing line 3 Valmet camera fixture, so the interior sign and stationary road scene do not represent the sampled duties.
- The scan reported no overhead deck on 5 or 5T. The linked 1T Velodromi crossing and line 8 railway underpass near (-489,-1736) remained open in both cab views and in all 12 short weekday or weekend probes at 15 and 60 Hz. Starting mid-route on Saturday 8 reconstructed a queue about 131 m behind the nominal position outbound and 16 m behind inbound. This is a snapshot correction before movement. A fresh approach cannot substitute for a full ride.
- The original network scan also flagged 7, 8 and 9. The review of 5 and 5T left several checks open, including manual driving, every street and platform view, door-by-door access, road contact envelopes, the full through journey on 1T, and further day and time samples. Use the [release criteria](roadmap.md#release-priorities) for the label decision.
