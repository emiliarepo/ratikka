# University D, Central J and Kalasatama A/south: private joined build

This isolated client starts at jointly verified `d99e9436` while
keeping the same read-only 16-station archive:
`94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
The HTML and original city/metro assets stay unchanged; only compiled
JS is overlaid in an expressly unpublishable loopback browser. The
existing 23- and 25-door QA profiles still mount their original flags.

- University D connects Opintoputki into the existing A/B/F hall.
  This takes only `8243456`, `bc53a5b` and `a69b135` from that
  donor, not B's optional floor clip `70b8ec3` or D's later art.
  The Vilhonkatu B recess uses the previous single, verified box.
  D's exact pavilion/owner and sloped sightline remain separately gated.
- Central J takes the functional `6684193` checkpoint. Two distinct
  true Kaivokatu leaves share the K1 corridor and stair. This does not
  include the optional later `973a6a4` art, and the route replay
  below goes via the East leaf only, not a full West platform trip.
- Kalasatama A/south takes `8effb0f` only. Both known A street doors
  reach the existing southern/eastbound deck **H0027** (stop ID `1100601`) using the
  true mid-level route; the north/westbound deck **H0026** (stop ID `1100602`) is not opened from this stair, and no later
  north platform or art is mounted. Moving Metro actors are drawn in
  the original City Stage depth pass with the same camera and surface
  traffic, even with High optics. Its below-deck floor admission is
  limited to Kalasatama, leaving existing signed floor and lift rules
  unchanged elsewhere.

Use automated geometry, threshold, and stock-owner checks for all
authored leaves first, then replay one representative for each of the
three *different physical paths*. Do not replay a shared hall merely
because it has another way out.

```sh
sh qa/metro_joined_components.sh "$PRIVATE_PACK" "$FORUM_STOCK_CITY" "$ORDINARY_METRO_RC"
# ORIGIN comes from the exact private local relay.
python qa/metro_kalasatama_street_a.py "$ORIGIN" north --quality 2 --joined-pilots
python qa/metro_university_shared.py "$ORIGIN" --route d-a --joined-pilots
python qa/metro_railway_hall.py "$ORIGIN" east --joined-pilots
```

The browser flag checks all 30 actual portal IDs and shared contact
ownership before each ordinary Explore route. It records the original
Stage, city, camera reference, traffic, timetable, fleet, and Metro
service at street, the hallway or intermediate level, the platform, and
open street again. This proves identity across the route, distinct from
the native High scene/depth proof specifically for above-ground REDI. The argument "north" in
the first command denotes the **street door**, not the unbuilt north
platform route. Test results here do not qualify lifts, phone/Safari,
every station, release or approval to publish.

Build and strict TypeScript passed. All 97 focused CPU tests passed on
the frozen exact/private and separate stock fixtures, with no skips.
The joined owner test compares B's rendered fragments bit-for-bit with
and without D, proves that both J leaves share K1 without replacing
neighboring buildings, and exercises the exact two native-depth A
doors. The standard journey, driving, walking and city-route regressions
also passed 26/26 using their original frozen 8-station service.

## Joined ordinary Explore receipts

All three different paths passed on the same 30-door client, with the
original archive and JS SHA-256
`176593279561cb8a4161e7f768dd65f99a745a5ed6d6f8f35fef822fec11ba47`.

| Route | Actual levels sampled (street → intermediate → platform → street) | Waypoints | Max threshold step |
| --- | --- | ---: | ---: |
| Kalasatama A north → south/eastbound H0027 → A south | 3.666 → 8.521 → 13.300 → 3.714 m | 52 | 3.666 cm |
| University D → platform → A | 5.077 → 1.560 → −22.000 → 6.340 m | 39 | 3.667 cm |
| Railway J East → Central platform → J East/Kaivokatu | 4.150 → −0.800 → −22.000 → 4.150 m | 48 | 3.682 cm |

The Kalasatama browser observed direction 0. The immutable service
identifies that direction as Tapiola → Itäkeskus and stop H0027
(`1100601`). Direction 1 is north/westbound H0026 (`1100602`).
Street A “north” is a different distinction from the two deck directions.

For all four phases of each route, the original Stage, City, scene and
surface camera reference, road controller, timetable, fleet, Metro
service and separation objects remained identical, while the live
world clock advanced. No threshold yaw/pitch change, full buffer
clear, total street-group suppression, shader or page error was
observed. This verifies the same retained world, not continuous
outdoor rendering at every buried viewpoint.

The separate native-depth gate at REDI ran High with Optics enabled on
Apple M1 Max Metal: all 4,451 sampled street/intermediate/platform draws
used the native Stage camera with original street actors visible;
moving Metro actors were in that depth pass at each level. Headless
Chromium at 1320 px is not physical touch or Safari. No redundant
Ruoholahti route was replayed: the ordinary controls use the frozen
26-case CPU layer, and its two lift directions/stair route had their
own earlier verified paths in the parent checkout.

Only D **inward** and A outward are proven here; a separate D
outbound corner issue requires its later fix. Both real J leaves
share the same verified gate/CPUs, but J West is not a new full
browser proof and later railway art is out of scope. Kalasatama's
north stair/lift are not included. Nothing was pushed, deployed,
or changed in the previous verified checkout or on the public site.
