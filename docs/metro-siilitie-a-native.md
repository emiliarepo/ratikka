# Siilitie: station-owned A walk, not a whole-station or release claim

The [February 2026 HSL passenger map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/siilitie_865x1180_02_2026.pdf)
shows two public modes at two physical entrances: A is the recessed
Siilitie lobby and three escalators; B next to park-and-ride is the lower
public lift. Both lead to one glazed upper hall and one above-ground shared
island on the original rail, with separate H0033/H0032 boarding edges.
[City as-built description and photos](https://www.hel.fi/static/rakvv/julkaisut/Rakentamisen_Ruusu_2012-2016.pdf#page=44),
the [A door photograph](https://api.hel.fi/servicemap/v2/unit/27394/picture/),
and the [operator's island photo](https://kaupunkiliikenne.fi/content/uploads/2021/10/Siilitie_metroasema-1013x675.jpg)
separately confirm the lowered bridge approach, three belts, separate lift,
skylights, open site and split walls. The [operator FAQ](https://kaupunkiliikenne.fi/info/usein-kysytyt-kysymykset/)
does not identify Siilitie's emergency stair as a normal entry. No fixture
qualifies an emergency route, or any B/lift mode as part of A.

The compiled OSM references are A n2118430349, outdoor path
w201824108, vestibule w559435522, belts w201823786 / w1255031415 /
w1255031416, lower B n13070295133, and B-side passages w1255031421 /
w1422231207. Game axis s increases toward the Siilitie roadway. A's stock
OSM pin is at s=47.431, 1.461 m outside the fitted **glass** at s=45.970,
near world (5498.183, +6.110, −4032.821) on the body-clear lane center.
An arrow or platform destination at the outer pin does not authorize entry.
The stock closed panels on each side fail real collision rays. The
native route requires a physically successful swept crossing through the
actual opening and both-sided floor contact measured on the original
CityView atlas geometry, never a second model or generated route.

## Measurement boundaries

- [2010 City agenda's original 2009 drawings](https://www.hel.fi/static/helsinki/paatosasiakirjat/Kvsto2010/Esityslista17/liitteet/Aseman_muutostyon_arkkitehtisuunnitelmat.pdf#page=2)
  call out +5.400 A entrance-hall, +5.300 A outside, +5.800 at the
  separate B lift wing and +12.950 upper floor. Original A rise is
  7.550 m vs the stock fitted 7.145 m, and B differs by about 15 mm
  if the [Helsinki NN→N2000 0.305 m conversion](https://kartta.hel.fi/avoindata/dokumentit/N2000_NN_korkeudet_Helsingissa.pdf)
  applies. The current HSL drawing and completed project validate the
  layout, not the current surveyed A height. Keep that 0.405 m historic
  A-floor discrepancy open: use the paired archive for mechanical
  testing, not a claim of as-built levels. At the stock A pin the exact
  terrain is +6.088 vs +6.110 fitted, and the public outward tie slopes
  naturally to +5.722. Do not lower the live pavement or move the
  certified original +13.255 platform to fit an old schematic.
- Stock raw ground flags the glass plane as blocked; at the same XZ the
  old raw surface is around +6.4 and the low hidden render slab around
  +5.47 is not a public entrance. Its world level is rejected. Exact
  original atlas's bounded terrain fit supplies the real contact seams
  while keeping roads, rails, scenery and ground materials untouched.
  The named b755883 blocks the **separate** B leaf in raw geometry;
  this lane does not change its existing legacy access.
- The nearest packed car/bus lane centerline is about 5.72 m from the
  tested outdoor walking route (Siilitie w159919211). Its road isn't
  moved; the real station lies under the Metro tracks, not under
  a single new fake plane masking the Itäväylä bridges. Centerline
  separations are not full vehicle or visual clearance certification.
- Exact-archive tests cover raw-fit tile hash guards, A's finite real
  aperture and wrong-floor/jamb refusal, preserving B as a distinct
  lift route, three ordinary Ground lanes from outside with return in
  both simulated input cadences, both body-clear edge entries into the
  vestibule, hall and belt contact at 15/60 Hz, and the existing common
  island at +13.255. Rendering evidence belongs to the ordinary-input
  canary below.

The pilot is active only on localhost with `/?qa&siilitie-a-same-world`
and the matching compact world. The live route uses normal shared
Stage rendering and unchanged original station atlas. A finite,
same-direction return hands the exact player to the existing street
session. A private key holds its checkpoint, never the public slot;
cold Continue requires the matching route and supported pose.
Neither a passed CPU contact replay nor this local flag deploys anything.

The first High pass did not enter: a duplicate call site supplied the old
outer marker, which the physical glass check rejected as intended. The
original on-foot world reached the visible belt toe and stopped, with no
fallback scene. The single route-owned constructor now supplies the exact
glass threshold, and the browser asserts that its real mounted plane
matches before starting the walk. The original center belt is signed
closed. The final pilot uses the documented upward w1255031416 / local
+0.066 band and downward w1255031415 / local +2.226 band with existing
green arrows and unchanged geometry. Its doorway-to-landing support was
tested in both directions/rates against moved belt steps. The canary
also checks the actual observed lateral lane in each direction.

## Exact paired-pack High browser check

`/metro-world.rc` was matched by its raw-byte hash, not just the city
revision label. The private build from `a22ed9903e3361ab541911e438de33f3871957d5`
used ordinary Explore, a mouse turn, and held movement/arrow keys to
follow 20 route marks in Chromium on the Mac. It started on normal
paving, crossed the recessed A glass, went up the signed outer belt to
the original upper hall and shared island, and rode the opposite signed
outer path back through A onto normal paving. At the belt midpoints it
was within 4.8 cm of the inbound lane and 5.6 cm of the outbound lane.

All 3,613 gameplay frames reused the existing Stage, city atlas and
depth texture, with native Metro actors in 3,009 frames. Scene, surface
camera, roads, fleet, timetable, service and advancing clock retained
their identities throughout. Zero foreign/isolated scenes, loading
frames, legacy depth clears, clock resets or browser errors were
observed. Across the two logical walker handoffs, position advanced
3.66 cm inward and 1.87 cm outward with no bearing/pitch change; both
were within 7.3 cm of the same physical glass plane. The private browser
session closed successfully. Three inspection stills show the single
three-belt bank with directional signs, glazed hall, and unbroken shared
island with the original surface outside; they do not certify surveyed
levels or exact wall, trim, paving or ceiling finishes.

This is one private, exact-build A proof only. It did not exercise the
separate B lift, automatic escalator assist for an idle passenger,
refreshing Continue in an ordinary browser, training the player to use
the route without test waypoints, every signed direction/boarding aisle
combination, other browser/device tiers, or any combined production
build. No release receipt is asserted.

```sh
npm run build
SIILI_CITY=/path/to/exact/city node --test tests/metro-siilitie-native-a.test.mjs
python qa/metro_siilitie_a_native.py http://127.0.0.1:PORT
```
