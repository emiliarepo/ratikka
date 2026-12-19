# Central L, University F and Ruoholahti lifts: private joined build

This app overlay starts from verified joint tip `9de0ee3` and takes
only Central L `ab6da0d`, University F `dc22e17` and Ruoholahti
lifts `50d674e`. It keeps the original 23-door browser scenario and
the separate new flags. The extended scenario has 25 real registered
street-door IDs across the previously fitted stations; the two
Ruoholahti lift shafts are **not** additional street-door IDs.

- Central L (railway east pavilion) shares K1 with K, without
  suppressing any adjacent packed building. It requires the K/A upper
  balcony branch; both retain their original independent thresholds.
  J remains closed in this build.
- University F is the upper Vuorikatu stair. It joins the existing
  A/B hall and existing packed platform. The F roof splice requires
  exactly the 17 identified old cover pieces; B's exact source recess
  owner and both directions' boarding split remain. No University D
  or optional B visual clipping work is included.
- Ruoholahti's two true cabins require `ruoholahti-lifts` as well as the
  station flag. A/B stay the same two door thresholds, and the ordinary
  stairs/escalators remain available. No change to lifts at Tapiola or
  elsewhere. Engaging the support actually moves the walking player
  with the cabin, not from one separate scene to another.

The tested city is still the local-only 16-station archive
`94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
The original city/metro/track bytes and the archive's HTML are
unchanged. Release checks, loopback guards and the exact manifest
condition still apply. Do not treat results here as full street
coverage or approval to publish.

```sh
# ORIGIN is the exact local archive relay, not a public domain.
python qa/metro_ruoholahti_lifts.py "$ORIGIN" B --width 1320 --extended-pilots
python qa/metro_university_shared.py "$ORIGIN" --route f-b --extended-pilots
python qa/metro_street_threshold.py "$ORIGIN" --extended-pilots --width 1320 \
  --door n189440704 --waypoints qa/central-asematunneli-l-waypoints.json \
  --require-depth --require-state
python qa/metro_ruoholahti_public.py "$ORIGIN" A --width 1320 --extended-pilots
```

Build, strict typechecking and all 80 exact regressions passed with no
skips. They include the archived University coverage/owner negatives,
exact Ruoholahti shell + lift gate, L/K sharing one physical owner, and
frozen stock controls. An additional 19 journey, manual-control and city
route checks passed unchanged on both the previous client and the
extended one, using the different ordinary stock eight-station service
archive (`3766b8a113af66479459b350cbf6e7176a3cce17cfbd9474df528fbc69ee97ee`).
The separate 16-station archive uses released-service admission rather
than that ordinary parser. Seven stride/camera-motion regressions also
passed.


## Combined reverse lift proof

With all 25 expected street doors mounted, ordinary Explore entered
from Itämerenkuja B, called lift 2 at a stationary pose, travelled down,
walked around the original platform bench on the packed −22 m island,
called lift 1, travelled back up, and left via Itämerenkatu A. There
were 44 walking waypoints and 417 sampled near-door draws. Both real
cabins moved 25.733 m. Lift 2 down recorded 1,750 actual poses; lift 1
up recorded 1,753. Total horizontal cabin-rider drift was below 2 mm,
yaw/pitch stayed fixed, and the surface separation object was retained.
Neither street crossing changed yaw/pitch or cleared depth; max step
was 3.665 cm. No street actor suppression, shader error or page error.

The first attempt exposed a QA timing bug: the after-call sample
included the final 2.08 cm of normal horizontal walking coast after
releasing the key. The observer now verifies eight identical stationary
poses before demanding exact equality during a call. No game logic
changed for the successful rerun, and the untouched archive was reused.

## Other combined routes and controls

| Normal desktop Explore route | Verified result | Waypoints | Near-door draws | Biggest seam step |
| --- | --- | ---: | ---: | ---: |
| University F → Vilhonkatu B | F's actual stair → shared hall → existing −22 m island → B sidewalk | 30 | 441 | 3.667 cm |
| Railway station L → L | L street pavilion → common K1 and A gallery → Central's −22 m platform → original L sidewalk | 43 | 500 | 4.052 cm |
| Ruoholahti A → B without using lifts | Walking stairs/escalators and existing −22 m deck still work with both lift systems on | 30 | 398 | 3.666 cm |

All four browser routes used Chromium/Metal at 1320px and the same
compiled app (main.js SHA-256
`8e695b461d07ac7eca60fd66414250d3e1a9a4e93393714a000e8c82b1241ba2`).
Each first verified the exact list of 25 registered entrances and
independent shared hall ownership, then preserved the surface separation
object throughout. There were no threshold camera angle changes,
main-frame depth clears, total street actor suppressions, or shader/page
errors. The ordinary stairs run logged only the expected 404 for the
optional local `vehicle-mark.json` trademark contour, an intentional
negative covered by the published city-route test. No other relay
errors were recorded.

This demonstrates functional movement and continuity for these exact
routes, not complete accessibility, all 16 stations, visual approval,
physical mobile or Safari behavior. J, University D and the other
not-yet-integrated doors remain unavailable in this build. The verified
previous checkout, main, GitHub, R2, production and the test archive
were not modified.
