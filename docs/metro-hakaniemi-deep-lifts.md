# Hakaniemi's real north platform lift bank

This is the **second** part of the Porthaninkatu step-free route, not a new
street portal or an extended version of the short B lift. The journey stays
in the original city: approach the existing B threshold,
ride the street car to K1, then take one of the two public lift cars from K1
to the same native island. There is no intermediate lift stop or link through
the southern works. This is a private candidate, not an accessibility
certification or promise of the operator's day-to-day lift availability.

## Sources and fit

- [HSL, 7 November 2026](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/hakaniemi_1730x1180_07112026_10kpl.pdf)
  and the [operator's October notice](https://kaupunkiliikenne.fi/uutisartikkelit/hakaniemen-metroaseman-torin-puolen-kulkuyhteys-metron-ja-katutason-valilla-poissa-kaytosta-1-10-alkaen/)
  keep Metro access via north A/B only; D/E still serve only retail and the
  former southern passages/lifts remain closed. The cutaway shows the
  separate K1-to-island shaft beside the earlier street car; the long stair
  bank goes through a separate intermediate level.
- [OpenStreetMap change 192045177, 16 November](https://www.openstreetmap.org/changeset/192045177)
  identifies exactly two adjacent north cars: western n14384364966 at
  (222.5427, −1279.0367), eastern n3044136850 at (224.3685, −1279.1022) in
  the existing city EPSG:3879 plane. Both are −1 and −3 only. The mapped
  K1 approaches w1580250904/w1212157939 reach them from the north; the
  deeper w1580250903/w300327913 leave on the south, then join the shared
  w560325309 gallery. That paved gallery reaches the same recorded
  H0022/H0023 island ends. Neither car replaces street car n11230259883.
- The [City/HKL northern works section](https://www.hel.fi/static/public/hela/Kaupunginhallitus/Suomi/Paatos/2021/Keha_2021-02-15_Khs_8_Pk/989E2CDA-0B8B-C8F0-9729-75F437000000/Liite.pdf#page=8)
  anchors K1 at +0.660. The exact packed shared platform is −21.000 and
  cannot be raised. The [public platform sign-placement plan](https://www.jcdecaux.fi/hubfs/Kaupunkidigit%20-%20HELSINKI/metroasemahakaniemi.pdf)
  is corroborating only, not used for a metric shaft measurement.
  [January 2024 K1](https://commons.wikimedia.org/wiki/File:Hakaniemi_metro_station_(Helsinki,_Finland)_northern_entrance_R-kioski_and_K-Market_Jan_25,_2024.jpg)
  shows the pale slab and contrasting copper-toned lattice, and the
  [July 2026 platform photograph](https://commons.wikimedia.org/wiki/File:Platform_area_at_Hakaniemi_metro_station_on_an_afternoon_in_July_2026.jpg)
  corroborates the continuous island. The lower gallery lining, car
  dimensions, door clearances, sign placement and 16.65-second travel
  clock are conservative game fits, not a survey of the current hardware.

## Geometry limits and checks

The loaded native platform starts near z=−1269.4, about seven metres after
the mapped transverse link. The authored route is a bounded extension of
the **middle** of that same floor, not a newly labelled second platform.
The west/east gallery faces are kept inside the mapped platform edges
(as a deliberately conservative fit); only the documented transverse
and onward walking volume is used. The proposed broad western edge was
rejected after the rendered moving train bounds grazed its box.

The stock test moves an actual articulated M300 in both directions over
151 two-metre poses each. Conservative transformed render-mesh boxes
retain at least 0.5199 m eastbound and 0.3631 m westbound to the bounded
volumes in the exact release. Both the native foot and the one obstructing
island end wall are ray-checked with side/body/eye/clear-head offsets.
Only the small second room clip is new, applied to the island room materials
as a union with the original stair notch. It excludes the original deck
surface and does not affect any bore, rail, train, stop or city tile.
No boarding or Wait command is offered in the lower non-boarding gallery.

    npm run build
    npm run typecheck
    HAKANIEMI_PACK=/exact/pack/city/metro.rc node --test tests/metro-hakaniemi-{access,north-fit,b-street-lift,deep-lifts}.test.mjs
    node qa/hakaniemi_deep_boundary.mjs /exact/pack
    # Only while the private loopback app serves the approved archive:
    python3 qa/metro_hakaniemi_deep_lift.py http://127.0.0.1:PORT

Locally enabled only with the pinned compact city and loopback
`qa&hakaniemi-north&hakaniemi-b-street-lift&hakaniemi-north-deep-lifts`.
Do not count this toward a production release, or generalize the fitted
dimensions to other stations.

## Representative same-city runtime receipt

A fresh Chromium/Metal session used **Explore on foot**, existing entrance
B, ordinary arrow/W walking and E for the two public controls. It rode the
short street car (+5.920→+0.660, 498 frames), walked through the actual
north ticket hall to the west deep car, then rode +0.660→−21.000 over
1,147 frames. Neither car moved the traveller horizontally or changed
bearing/pitch. The player left through the physically opposing lower
doors, crossed the documented gallery and original station wall notch,
and returned to native platform footing on the same original island.
The single normal street seam advanced 3.67 cm with zero camera delta.
Original Stage, city, scene, surface camera, roads, rail service, fleet
and separation were retained; no loading, frame depth clear or page/shader
error. Both directions and the east car's empty and occupied calls are
covered by repeatable CPU tests, not another browser replay. This still
does not validate a final architectural finish or operator accessibility.


## Separate native-depth experiment, not part of the physical proof above

The physical route retained the original Stage object and traffic but did
not render the Stage continuously: its short street sightline stopped
below +4.40 m, and the lower cabin/gallery/island used the legacy Metro
perspective pass. The additional private `hakaniemi-native-depth` flag
tries the full route in the original Stage and camera, reusing one exact
station room and the existing bore/stock/passenger/sign draws. No
fallback Metro perspective or globally hidden traffic groups are allowed.
The two shaft footprints and the first descending escalator volume are
the only exclusions from the Stage's sea plane at +0.20 m. The preserved
north hall and original island itself require no sea cut. The city tiles,
ground contact, service, cabin collision, and actual rail positions are
not changed by the rendering experiment.

Its CPU gate checks original parent/draw order rollback, the exact
two-door component, no unrelated admission and scoped water samples.
The distinct browser witness requires the original camera, city depth,
and unsuppressed traffic separately at the street, mouth, upper car,
ticket hall, deep car, lower gallery and original island. It also captures
the moving cab through the former sea plane and the lower gallery and
island at eye height. CPU assertions are not a record of this browser
proof; keep the experiment outside the release until actual rendering
and visual inspection pass.

    python3 qa/metro_hakaniemi_deep_lift.py http://127.0.0.1:PORT --native-depth

### Exact native-depth browser witness

The experimental source `65d73ae1` passed one ordinary 1320 px High
Chromium/Metal walk from B Porthaninkatu through both public lifts and
the original −21.000 m island on the frozen archive. Its app overlays
and both original city/Metro role hashes passed localhost preflight;
this is not the public build.

| Observed phase | Original perspective draws with Stage depth | Metro groups in that same draw |
|---|---:|---:|
| Street | 66 | 0 |
| Door and upper vestibule | 582 | 582 |
| Street car | 224 | 224 |
| K1 ticket hall | 602 | 602 |
| West deep car | 885 | 885 |
| Lower gallery | 581 | 581 |
| Original island | 204 | 204 |

No separately rendered Metro perspective, hidden road/fleet/signal
group, default framebuffer depth clear, clock mismatch, reconstructed
Stage, or recorded page/shader error. The B crossing was 3.667 cm
with zero heading/pitch change. The car travel records include 498 upper
and 1,146 deep pose samples without horizontal or view drift. Captured
viewpoints show an enclosed moving cab just above the +0.20 m sea plane
(foot +.249→+.208 m during the capture), an opaque dry lower gallery,
and the original island ceiling, rails, and passengers. The selected
island still did not coincide with a passing train; retained stock
clearance is the separate CPU sweep, not a train visibility claim.

This qualifies the private inbound west car representative for native
render continuity. Reverse/east car remain CPU proofs, and the same
does not qualify all market access, every weather/tier/device, finish,
accessibility, or production.
