# Service acceptance

Keep 5 and 5T in Beta on the local reference build. Weekday 5 missed the five-minute arrival budget in three of four rides. Weekend 5T had two track alignment failures and a 407-second departure adjustment elsewhere in the weekly timetable. Neither line has a complete side-street survey. No labels changed.

## Reproduce

Run from the repository root with a built client and a matching city. The CPU checks accept another city directory as their first argument. The browser test uses the local web directory, Playwright and Chromium.

```sh
npm ci
node qa/service_acceptance.mjs web/city --list
node qa/service_acceptance.mjs web/city 5 5T --transfer
node qa/service_acceptance.mjs web/city 5 5T
node qa/network.mjs web/city > /tmp/ratikka-network.json
node qa/service_acceptance.mjs web/city \
  --at 5-0=4850 --at 5-1=877 --at 5T-0=3129.091 --at 5T-1=3016.025 \
  --at 1T-0=8681.903 --at 1T-1=2447.064 --at 8-0=933.468 --at 8-1=4358.874
PYTHONPATH=qa python tests/service_acceptance.py
```

The full replay and network scan exit nonzero on this city. Run each command separately. The service tool writes JSON lines to stdout and stop progress to stderr. Omit line numbers to include all playable pairs. Use `--after 61200` for the first linked duty at or after 17:00 on the first active weekday and weekend day. The default is 40,000 service-day seconds. If no linked duty remains that late, the tool uses the first linked duty that day. Check the printed trip IDs.

- `--list` compares the timetable with the bundled service feed, checks atlas destinations and stop names and codes, and checks restricted calendars against the selector. Counts cover seven days starting on the feed's Monday. The worst start slip compares adjusted departure with published departure.
- A full ride starts on the platform eight seconds before adjusted departure. The passenger boards the assigned vehicle, exits through a working door at each stop and reboards from that landing. The simulation keeps the road fleet, shared tracks and queues live. At an ordinary terminus it checks the next route and vehicle identity. On routes with an extra non-passenger connector, the check ends on foot at the final passenger stop. Test those handoffs separately.
- The delay column measures the first observed door opening above 90% against the adjusted arrival. It includes door travel. The origin row records boarding against departure. The tool flags a frozen duty clock of 45 seconds or a 300-second delay at any stop. These screening limits adapt the road-ride check. It keeps observing up to a 180-second freeze or 900 seconds beyond planned arrival so a late finish remains visible. The 25 m/s displacement check catches jumps. It does not enforce local speed limits.
- `--transfer` starts a fresh session at the intermediate stop with the shortest scheduled change to another line. It boards, alights and waits in place for a different vehicle on that line for up to ten minutes. A skipped case provides no evidence. The reported elapsed time begins before the first departure. This does not prove a late through passenger catches the advertised trip.
- `--at` takes direction and metres along the track. It starts a fresh traffic snapshot about 60 m before the target, applies the queue at zero elapsed time and follows the car to 60 m beyond. It records that initial correction separately from section displacement in metres and yaw change in radians per step. The network scan independently checks decks, approach geometry, terrain, buildings and landings. Inspect its failures, warnings and missing spans for each direction.

## Local reference results

Client `7abf409`, week of 2026-12-14. SHA-256 prefixes for paths, timetable and traffic were `a9e1a13fe7f9`, `3f9d999e5bf9` and `94714ea37971`. These results describe a local copy of the public city. Rerun on the integration build.

The inventory selected 52 direction and day combinations across 30 directions, including 32 Beta combinations. The drive menu and live map directories agreed on labels and badges. The browser test saves 15 views under `.local/captures/service`. It also walked five short segments in both directions.

All eight full rides reached the next service with 142 stop visits. Each row gives the worst observed delay in seconds. Starts matched published times for these samples.

| Direction | Day and departure | Stops | 15 Hz | 60 Hz | Next direction |
| --- | --- | ---: | ---: | ---: | --- |
| 5-0 | Mon 11:13 | 17 | 324.07 | 324.10 | 5-1 |
| 5-1 | Mon 11:16 | 18 | 301.93 | 167.74 | 5-0 |
| 5T-0 | Sat 11:08 | 18 | 44.60 | 180.35 | 5T-1 |
| 5T-1 | Sat 11:15 | 18 | 171.39 | 47.59 | 1T-0 |

The longest continuous freeze was 32.27 seconds. On 5-0 the delay grew from about 113 seconds at H0407 to 324 seconds at H0409 near local x,z (935,272). On 5-1 at 15 Hz the last leg from H0344 to H0345 near (-2068,1883) added about 78 seconds. These locations bound the delays. The runs do not isolate which vehicle or junction caused them.

The Saturday 07:51 departure `1005T_20261211_La_1_0751` from H0238 near (-1672,2108) moved 407 seconds later during duty planning. That is a timetable finding. The full weekend replay used the 11:08 departure. Separate transfer probes succeeded at both rates from 5 to 4 at H0403 and to 2 at H0406, and from 5T to 4 at H0409 and to 6 at H0302. The H0409 change took about 319 seconds against a planned departure gap of 180 seconds.

## Track and street review

- The network scan found no hard failures on 5. Simonkatu still has rail surface warnings near (-642,130) and (-657,101). Cab frames show the curve and crossing, but a still cannot resolve millimetre-scale surface overlap.
- At Kampintori, 5T-0 changed track heading by 0.148829 radians near (-850.73,370.46) and 5T-1 by 0.110011 near (-851.40,365.29). Both exceed the scan's 0.1 limit. The Valmet bodies crossed without a displacement failure. The largest per-step section yaw there was 0.01435 radians at 15 Hz and 0.00360 at 60 Hz. The cab views show continuous rails. The two measurements use different distances and should not be compared as equivalent angles.
- The Crusellinsilta passenger views show the deck and cables through the side windows. The West Terminal view shows the shared berth. The Saukonkatu walking view shows a jagged red cycleway edge and a bare parcel. The Kampintori side street has plain block façades. The browser uses the existing line 3 Valmet camera fixture, so the interior sign and stationary road scene do not represent the sampled duties.
- The scan reported no overhead deck on 5 or 5T. The linked 1T Velodromi crossing and line 8 railway underpass near (-489,-1736) remained open in both cab views and in all 12 short weekday or weekend probes at 15 and 60 Hz. Starting mid-route on Saturday 8 reconstructed a queue about 131 m behind the nominal position outbound and 16 m behind inbound. This is a snapshot correction before movement. A fresh approach cannot substitute for a full ride.
- Other network failures include 7, 8 and 9. No other line received a full service review here. Remaining work includes manual driving, every street and platform view, door-by-door access, road contact envelopes, the full through journey on 1T, and further day and time samples. Use the [release criteria](roadmap.md#release-priorities) for the label decision.
