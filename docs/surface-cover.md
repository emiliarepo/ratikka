# When the ground hides a street

Local investigation for the Korkeasaari east approach, 15 December 2026.
The compiler hook is pending integration. No public release or full rebake.

Run from the repository root with the matching normalized OSM extract.

```sh
python3 -m qa.surface_cover web/city --area w1095162581 --area w4263832 --osm .local/sources/kaari/osm/features.jsonl > .local/cover.json
python3 -m unittest tests.test_surface_cover tests.test_packed_lanes tests.test_path_gaps
```

## Korkeasaari control view

The shoreline path called Mieritzinranta changes from concrete (w1451413933)
to compacted gravel (w1463956633) at local (2592.322, −732.495). The connector
joins w1315670050 at (2603.411, −728.372). All three are unlayered footways.
Their materials are painted on the DEM. At quarter-metre spacing east of
x = 2500, 387 of 389 concrete samples were pavement. The two nearest the join
were gravel, as were all 49 connector samples and 630 samples on w1315670050.
All 1,068 were dry and unblocked in the packed base grid. This does not prove
that the steep descent by the underpass is comfortable to walk.

The separate pale bridge top begins at the Palosaari axis (2636.59, −709.91).
Its walk and cycle bands clear the packed terrain by at least 29 mm. Track and
divider meshes are outside this check. A city-only pass omits running rails.
These checks do not diagnose the fallback material spill on the approach.
That issue is tracked separately.

## How to read the report

- **decks** compares the triangles of secondary crossings and non-rail travel
  bands on the main bridges with the two DEM triangles in every metre square.
  A linear height difference reaches its maximum at a vertex of the overlay.
  Test face corners, enclosed lattice points and edge intersections with all
  three grid-line families. Positive depth means terrain above that face.
  Each peak identifies a material, source, tile and local x/y/z. A lower
  surface under another level may be intentional. Missing witnesses include
  cells omitted over open water. Counts include shared edges more than once.
- **lanes** checks every packed actor path at half-metre spacing. Its straight
  chords may dip below a convex slope. A peak over 10 cm is a review lead.
  It cannot establish that an independently rendered road is buried.
- **ordinary** optionally follows normalized ground ways at up to one metre
  spacing even where actors are absent. It reports the lowest wet sample per
  contiguous tile visit using the walking water threshold. The check uses
  base occupancy and materials, before wall and custom level providers.
  A quay, untagged jetty or mismatched shoreline can trigger this screen.
  Other materials include valid trails. No terrain correction uses these flags.

Local Kaari 1.3.0 covered 2,171 tiles, 2,422 road and 8,840 pedestrian
actor lanes. Ten road and 367 pedestrian chords exceeded 10 cm. Two samples
fell outside coverage. Of 3,221,194 ground-way samples in 2,007 cells, 2,554
were wet across 259 tile visits. The extract also extended outside the build.
Ten of 126 secondary crossings exceeded 10 cm, including Isoisänsilta (3.89 m),
Hakaniemensilta (0.25 m) and Santasilta (0.34 m). No sampled main bridge band
had a positive peak. The wider 3,632-cell comparison found 16 of 218 crossing
and bridge models above 10 cm and reproduced Santasilta within 1 mm.

## Conservative compiler replay

Call `compiler.surface_cover.repair(city)` after the last approach pass and
before `safety(city)` in the bake. The result maps bridge IDs to changed
integer (x,z) nodes and N2000 metre targets. The function only lowers dry
vertices beneath a source-backed lane by the measured intrusion plus 2 cm,
rounded down to centimetres. The 3 cm trigger avoids chasing packing noise.
A conflict above 35 cm on a member vertex sends the deck to manual review.
The whole six-triangle fan must fit inside the compiled outline, packed top
faces (1 mm rounding allowance) and one YLRE bridge polygon. Also require
the original OSM outline or, for a road with an estimated edge, the mapped
layer-one bridge centreline with a lane count and a matching YLRE roadway
face by ID covering the whole fan inside the unextended road width.
Layered meshes, nearby rail, stops, buildings, other paths
and park boundaries can veto the change. A park enclosing an entire canal
and bridge is allowed only with the same independent bridge evidence.

A reduced replay on packed heights lowered five nodes under Santasilta
(w1095162581, YLRE s162902 and s162993, tile -9_4). Repeating it changed
nothing. North lane peak fell from 337 to 242 mm and south from 181 to 58 mm.
The production WebGL views still show isolated setts and grass through the
cycle lane and strips at the edges. The adjacent lower footway w139420071
and the surveyed limits constrain further cuts.

Seven more nodes changed on Väylänsuu (w4263832, s60642, tile 29_-12).
Its peak remains 216 mm near the edge. The eastern view shows a narrower
band of setts over the road. Grass remains visible. The western camera
shows a broad pale patch on Johan Sederholmin tie, left intact near the
crossing cycleway. No other deck changed on replay.

For each model, sampling the centres of 10 cm squares in the local grid
and counting terrain more than 10 cm above a top face gave approximately
5.36 → 0.63 m² at Santasilta and 35.44 → 30.14 m² at Väylänsuu.
These figures measure geometry. Camera visibility varies.
The replay used packed platform axes, rail sources, OSM and municipal street
geometry, a wet-height proxy and no full building index. The nearest packed
wall in each affected cell was over 19 m from every modified fan. Confirm
on the next full bake.

Matched local production captures used clear summer at 13:00, quality 2,
960 × 640, 54° vertical field of view, 2/15 s at 15 and 60 Hz. In routebook
TAKE use 12-0 at 2901.85 m and 12-1 at 4799.119 m. Fixed eye → aim in x/y/z:

| View | 12-0 | 12-1 |
| --- | --- | --- |
| Road pair | (5659,9,−2236) → (5665,4,−2236) | (5690,9,−2237) → (5683,4,−2237) |
| Santasilta | (−1577.2,6,880) → (−1577,3.2,886) | (−1574.7,6,918) → (−1575,3.2,912) |
| Palosaari | (2622,11,−724) → (2640,7,−710) | (2658,12,−709) → (2602,6,−728) |
