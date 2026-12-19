# Keilaniemi G: Keilaranta entrance, private same-city experiment

G is the map’s entrance for Line 15. G and B share the northern ticket
hall and island end, but the low G glass entrance joins by fixed stairs
and an underpass; B is the separate main pavilion. See the
[HSL entrance diagram](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/keilaniemi_865x1180_62024.pdf)
and the [station owner](https://www.lansimetro.fi/asemat/keilaniemi/).
No lift, B doorway, A/F passage, or release is proposed here.

- Real [G mouth](https://www.openstreetmap.org/node/4107581091) is at
  local (−6390.143, −741.960). The public footway
  [489569064](https://www.openstreetmap.org/way/489569064) reaches it
  from a point on the existing walkway 3.21 m away. The archived
  paving point is +5.36017 m, so the experiment retains the old
  fitted +5.37 m sill. It is not a new field survey or a grade change.
- The original capsule encounters the facade even where the raw
  height map says pavement. The G-only change notches the straight
  edge of archived wall bw408848206 between the authored jambs,
  rather than masking the station, raising the tile or changing the
  standard body width. The existing glass shell still defines its
  other walls; the neighboring road and paths are unchanged.
- The G stair, hall, and station service are drawn in the actual
  city scene. The sea mask only addresses the actual fitted volumes
  that cross the sea plane; the threshold terrain mask is render
  only. The G pavilion keeps its level apron and both shoulders, but
  no flat decorative slab sits over the actual stairs. The one G
  bilingual fascia is unobstructed rather than doubled with a generic
  sign. Source-ground contact and the other three pavilions stay put.
- The loopback, explicit QA and known city revision checks are
  mandatory. The G return uses its actual physical mouth; neither the B
  label nor a platform button starts a separate surface session. Inside-G
  cold Continue is withheld rather than quietly restoring a legacy
  session. Passenger riding and lifts are outside the on-foot pilot.

## Exact private gate

Build and typecheck, then run the focused Node suite with the exact
immutable 94502ad0… archive tile tiles/-34_-4.rc in METRO_KEILA_TILE.
The actual ground and moving capsule are used for the doorway test;
neighboring jamb sweeps must still block. The ordinary-input geometry
tests cover both G directions and the existing shared island at 15/60 Hz.

Only once the private loopback package passes stamp/role/vendor
checks, use qa/metro_keila_g_native.py with the loopback URL and
--whole. The test operates the normal Explore UI and keyboard, captures each
physical phase, and requires original traffic, view and surface on return.
Keep the release frozen until all distinct doors and paths are verified
and the exact non-QA package is reviewed.

The original High/Metal browser attempt at af1f831 crossed 1.380 m
behind the actual G threshold but never admitted the player to the
stairs. G was the only pilot enabled and the old street-motion latch
was conditional on A or Aalto A. The client regression now exercises
G-only actual admission and rejects the jamb, reverse and wrong-floor
sweeps. The initial screenshot separately revealed the stock slab and
overlapping signage. Neither finding is a pass for the full walk.
