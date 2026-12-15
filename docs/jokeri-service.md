# Line 15 service checks

Local experiment on the first 32-direction city, week of 14 December 2026.
The comparison replaces only the two speed arrays in a private copy of
`paths.rc`. The geometry, stop positions, heights and departure times stay
fixed. This does not describe the public edition.

## Source and integration

After both line 15 alignments have finished, call
`jokeri_speeds.apply(self.jokeri)` in place of their street speed calculation.
Keep the street calculation for the other routes. The input is the OSM
Helsinki extract pinned by `compiler/jokeri.py`, its matched directed walks
and the rail network in the source cache. The existing span matcher checks
way changes at common nodes. Station zero on each walk excludes the lead.
The lead and tail use the checked limits of the extension ways. Where a
sample covers two limits the smaller one wins.

Of 278 spans, 277 have simple rail speed tags. The remaining 240.69 m on
w1303065069 towards Itäkeskus use 45 km/h, the limit of both adjoining
ways and the existing street ceiling. Changes to that evidence require
review. These are mapped limits, without independent verification of
operating instructions. The chart separately limits curvature, grade,
acceleration and braking. The street profile capped 9,514 samples towards
Keilaniemi and 9,467 towards Itäkeskus below mapped speeds above 45 km/h.
Conversely 11,222 and 11,297 samples needed lower limits.

## Repeat with a locally compiled city

```sh
.venv/bin/python -m pytest -q tests/test_jokeri_speeds.py
npm run build
npm run typecheck
node qa/jokeri_service.mjs web/city
node qa/jokeri_boarding.mjs web/city
```

Append `--numbers` after the city directory for the weekly audit without
frame replays. The audit uses the full duty table, including its berth
reservations. Its minimum adds 14 seconds at each of 32 intermediate
stops to the sum of the chart leg minima. The general chart summary uses
12 seconds, while the actual trip binder uses 14. Slack compares this
minimum to the published terminal arrival minus the published start.
Service-day departure bands split at 10 and 18 hours and retain trips
after midnight on their original service day.

The full journeys use the game's Session, packed surfaces and both line
15 duties with rail separation. They omit roads and unrelated tram lines.
From the first Monday departures after 40,000 seconds with a return duty,
they board at origin, alight and reboard at intermediate calls, stay aboard
through reversal, then change to the following vehicle at the next stop.
No other line shares a boarding code. The nearest other tram boarding
point is about 802 m away at Korppaanmäki. This test covers a same-line
transfer. It does not validate a cross-line walk. The separate boarding
check uses all directions at every call. The cab check uses the real fixed
clock, door interlock, traction and service brake for a short departure.

## Local measurements

| Direction | Early / middle / late trips | Street minimum (s) | Mapped minimum (s) | Least mapped slack (s) | Paired turns |
| --- | --- | ---: | ---: | ---: | ---: |
| 15-0 to Keilaniemi | 261 / 439 / 214 | 3048.53 | 3341.06 | 78.94 | 895 |
| 15-1 to Itäkeskus | 225 / 430 / 271 | 3037.19 | 3341.76 | 78.24 | 777 |

All 1,840 trips fit end to end. Independently bound trips ran up to
5.20 and 23.72 seconds late respectively with mapped speeds. Duty pairing
and berth holds delayed 136 and 148 arrivals beyond those independent
charts. In both profiles 70 and 72 trips arrived over one minute late.
Mapped worst delays were 135 and 125.10 seconds. This is a remaining
single-berth scheduling issue. Speeding up open track did not resolve it.

All 1,672 linked arrivals switched to exactly one departing car with
the same physical identity, reversed orientation and at least 25 seconds
to departure. The two terminal ID pairs remain E0777 to E0776 and H0710
to H0711. The remaining 168 arrivals have no onward assignment.

At 15 and 60 Hz the four mapped rides reached 69.37 km/h and doors
opened past 90% within 1.73 seconds of chart arrival. All chart velocity
nodes obeyed the limits. Between nodes the continuous interpolation
briefly exceeded discrete limits by up to 1.12 km/h, compared with
1.01 km/h on the street profile. This remains a shared chart sampling
issue. The measurements do not establish that a human driver can match
the automatic chart.
