# Westbound Kulosaari ballast ribbon, held for visual review

This is a source-only **near-terrain fragment**, not an enabled flag or a
normal-menu grant. The previous westbound owner must independently match the
already signed immutable app and city, the archived paths and tiles, the actual
westbound M300 H0028 berth, the fitted rail pair and the original stage-owned
Metrosilta rail. The eastern clip is not borrowed or widened.

The ribbon follows the westbound axis from s 4904.58 to 5032.12 across
18_-12, 17_-12 and 17_-11. The shear at adjoining sections follows the signed
centreline normals rather than drawing broad overlapping rectangles over
nearby paving. Its ±1.28 m extent fits inside the existing ±1.42 m ballast,
and the vertical window is −0.137 to +0.54 m relative to the real rail: just
above the original ballast plane and narrowly above the deepest measured
loose shoulder intrusion (+0.522 m at 1.24 m from the rail axis). The shader
allows only raw packed ground categories 0/15 and requires a one-texel
neighbourhood of those same categories. Paving, its blended edge, any other
marked surface, the opposite track, the far terrain and the old covered
portal remain outside the treatment. It is intentionally not general grade
correction.

The signed CPU check measures original track coverage before/after both
approach and departure, counts all retained pavement-related samples, verifies
every discarded sample has actual metal/ballast below it, and checks identical
forward rays from the M300 cab. It also holds the existing model, exterior,
camera, packed tile material and physics bytes unchanged. These are CPU
predictions, not new GPU images. The current native Manual profile stays
**default-off**. Adoption requires an approved cumulative package and a
matched visual check of the westbound rail, the original platform/pavement,
both cut caps, unchanged neighbouring geometry and actual loaded tile
materials. If marked pavement still obscures a material part of the track, get
independent surface evidence for that specific area, rather than relaxing the
paving rejection.

## Exact CPU receipt on d9172063 / 9d188efc

- Approach: **886 → 126** running-rail obstructions (760 cleared). The
  remaining 126 samples are 107 mapped non-loose/paving texels and 19 loose
  texels in the one-texel pavement guard. The guard is intentional.
- Departure: **287 → 0** running-rail obstructions (287 cleared).
- Two fixed physical cab/steel rays: 13 → 0 and 4 → 0 sampled terrain
  intersections. No repositioning of the camera or vehicle.
- All 5,007 proposed removed fragments expose positively ray-verified original
  steel or ballast, 730 actual paving and 1,014 nearby protected samples
  remained intact, and 3,528 exterior plus 15,288 vertical negative checks
  all held. Other documented production/ambiguous-scope negatives also hold.

For visual integration, the exported function yields a fragment provider for
the **near tile material only** (nearTerrainFragment / rcLand). Do not use
the fragment with the general station or horizon cut, and do not select it in
the ordinary signed profile until the visual gate is complete. Lack of the
exact fit, rail attachment, one of the exact archived tiles, or a matching
private signature gives no fragment. No patch here changes the consumer or the
selected route.

## Source integration for one private combined inspection

The ordinary no-query signed local Stage binds the fragment after building
the original Metrosilta and before terrain streaming. A normal public,
unsigned, invalid archive or detached Stage does not select it; the signed
roles, companion schema and Manual boot guard are not broadened. The shipped
app is not changed by this source candidate.

For the three named near tile materials only, admission compares actual loaded
tile origin/index/dimensions/factor, all packed category, ground height and
collision bytes to the signed original. The existing exact Kulosaari building
shell render fit remains allowed when those surface bytes still match. The
uniform turns the existing fragment off if the material is drawn in another
scene or the original rails no longer have their actual parent/root. No
Ground, track meshes, city assets, near/far split, LOD choice, route,
or renderer ownership is changed. Two other overlap families remain separate
render-only source; no combined native Manual or cab partition is selected.

Actual Three near-material hook/pre-link CPU checks on existing signed
596c035d / 2f7b9ad2 confirmed all three positive materials, unaffected far
material, original stamped textures, real terrain LOD reuse, the three
changed-byte negatives and detached/withdrawn-owner negatives. Repeated
measurements still retain all 126 protected obstructions (107 non-loose and
19 one-texel paving neighbors) and recover 760 approach + 287 departure rail
samples. No browser, GPU shader linking, or art sign-off has occurred yet.

On the next **one** exact combined signed build, inspect this same original
Stage material at both westbound sightlines (source poses s4904.60→4958.74611
and s4966.40→5021.49611). Check that the live three near shaders compile,
same support rails/sleepers, legitimate deck/paving and neighboring east
track remain, and no black gap appears at district boundaries or the two
longitudinal cut caps. If the ordinary cab route is still held, use the
existing compatible normal world observer only for visual evidence, not a
separate runnable build or a claim that Manual can launch.
