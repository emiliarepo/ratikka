# Full tram replays on city F

The 5T and 7 checks used [RATIKKA 1.4.0 at 0a701ae](https://github.com/emiliarepo/ratikka/commit/0a701ae43357e31f969d7ffd4cedddd0feb836ea)
and a copy of the prepared F city. The SHA-256 of `city.json` was
`56fc76f040446547b3fc99fb39cffca836837dd51b2a82bc51dbaa874e9517c8`.
The manifest of all 3,648 files hashed to
`42d706e1c295d4e1e3de2eeb435777a04dc8a7690970df9b86e9e117b2240bcc`.

```sh
(cd web/city && find . -type f | LC_ALL=C sort | xargs shasum -a 256) | shasum -a 256
nice -n 16 npm ci
nice -n 16 node qa/service_acceptance.mjs web/city 5T 7 --list
nice -n 16 node qa/flow_sweep.mjs --case=5T-1,5,11:15,0,3,board --hz=15
nice -n 16 node qa/service_acceptance.mjs web/city 5T --transfer
nice -n 16 node qa/flow_sweep.mjs --case=7-0,0,11:14,0,5,board --case=7-1,0,11:13,0,5,board --hz=15
nice -n 16 node qa/service_acceptance.mjs web/city 5T
nice -n 16 node qa/service_acceptance.mjs web/city 7
nice -n 16 node qa/service_acceptance.mjs web/city 7 --transfer
```

All six departures matched the earlier D sample. The 15 Hz walk-on probes
continued past H0410 on 5T-1, H0822 on 7-0 and H0629 on 7-1.

## Weekend 5T and line 7

Each pair gives simulated seconds at 15 / 60 Hz. Delay is the largest
difference between observed door opening and planned arrival. Transfer
time runs from the separate platform scenario's start to boarding the
selected connection. It includes the initial boarding and alighting.

| Day in December 2026 | Trip | Calls | Longest hold | Max delay | Change at | Transfer time |
| --- | --- | ---: | ---: | ---: | --- | ---: |
| Sat 19 | 5T-0 11:08 | 18 | 0 / 0 | 2.03 / 1.96 | H0409 to 4-1 | 174.53 / 174.50 |
| Sat 19 | 5T-1 11:15 | 18 | 24.80 / 25.22 | 28.93 / 28.88 | H0302 to 6-1 | 78.47 / 78.47 |
| Mon 14 | 7-0 11:14 | 30 | 0 / 0 | 2.41 / 2.21 | H0664 to 9-0 | 33.87 / 33.77 |
| Sat 19 | 7-0 11:09 | 30 | 9.67 / 9.70 | 18.01 / 17.97 | H0113 to 4-0 | 47.60 / 47.60 |
| Mon 14 | 7-1 11:13 | 29 | 3.87 / 3.85 | 12.00 / 11.95 | H0302 to 6-1 | 32.93 / 32.83 |
| Sat 19 | 7-1 11:17 | 29 | 0 / 0.02 | 12.00 / 11.95 | H0302 to 3-1 | 32.93 / 32.87 |

All 12 journeys (308 stop calls) and 12 transfers passed without skips.
The 5T-1 return reached H0239 about 29 seconds late at both rates.
The ride limits were under 45 seconds held and under 300 seconds late.
The earlier H0409 timeout did not recur within the ten-minute transfer test.

## Weekday 5 and the separate 5T start

The following checks used the same expanded city with the 1.4 controller.
The web edition stores the same heights in a different lossless representation.
The tests board at the scheduled platform, visit all stops and continue
on the return duty. A separate run tests each selected connection.

```sh
node qa/service_acceptance.mjs web/city 5 --transfer
node qa/service_acceptance.mjs web/city 5
node qa/road-ride.mjs web/city 5T-0 15 --first-leg --time=07:30
node qa/road-ride.mjs web/city 5T-0 60 --first-leg --time=07:30
node qa/flow_sweep.mjs --case=5T-0,5,07:30,0,1,board --hz=15
node qa/flow_sweep.mjs --case=5T-0,5,07:30,0,1,board --hz=60
PYTHONPATH=qa .venv/bin/python tests/service_acceptance.py --central
```

| Mon 14 December | Calls | Longest hold | Max delay | Change at | Transfer time |
| --- | ---: | ---: | ---: | --- | ---: |
| 5-0 11:13 | 17 | 0 / 0 | 5.30 / 5.20 | H0403 to 4-1 | 37.47 / 37.40 |
| 5-1 11:16 | 18 | 0 / 0 | 4.36 / 4.30 | H0406 to 2-0 | 31.73 / 31.67 |

Both Saturday 07:30 starts found the actual 5T tram and reached its
next stop without a hold. This checks the earlier staging failure
independently of the 11:08 ride.

## Stops and side streets

The drive selector and live map agreed on 56 timetable samples after
the change. The 77 views include the Crusellinsilta deck and cables,
the West Terminal berth, the Kampintori turn and side street, Pasila,
Meilahti and both approaches to Katajanokka. All 29 sampled platform
walks passed in both directions. The cable and kerb details remain
simplified. The [earlier street review](service-acceptance.md) records
the uneven cycleway edge near Saukonkatu and static door warnings.

Together with the [line 8 check](line-8-review.md), the four services
passed 24 journeys, 498 calls and 24 transfers. The tests sample one
connection per departure and do not cover every duty. The handoff to Line 9 tested the connection only.
See the [Line 9 review](line-9-review.md) for the later full rides.
The public 1.4.0 client still displayed the old labels at the time of this review.
