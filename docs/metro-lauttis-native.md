# Lauttasaari B: use the same city through Lauttis

Private exact-archive walk, not a release admission. This keeps the two real
Lauttis public sill paths distinct while following the common B ticket hall
and lower bank once. It does not add another station entrance label. The
[Länsimetro station page](https://www.lansimetro.fi/asemat/lauttasaari/)
identifies both the mall connection and its shared B hall. The earlier
standalone Otavantie incline stays separate, and this combination does not
verify the operation of both variants together or add any other door.

## Physical witness: source 476617d

Loopback archive `94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`,
with static application modules from the private overlay. Exact archive
role hashes and offline Three.js checked first; no release package.
Ordinary Explore, no forced camera or position, fixed noon, 1280 × 820
Chromium High on M1 Max Metal:

| Physical trip | Waypoints | Original Stage depth frames with Metro actor group | Door motion in/out |
| --- | ---: | ---: | ---: |
| West `n4418310984`: outside → mall route → B hall → original −25 m island → same original paving | 52 | 9,282 | 3.666 / 3.298 cm |
| East `n3407718427`: outside → upper mall corridor → same outside paving | 8 | 1,834 | 3.666 / 3.300 cm |

The original Stage, city, scene, pedestrian camera, roads, timetable,
fleet and separation objects stayed the same; synchronized session clock
had zero observed separation. No second main camera/draw, actor-group hide,
full-depth reset, forced yaw/pitch, loading state, or page/shader error was
observed. Both water shaders linked. The West player spent 152.31 simulated
seconds in the round trip; no claim of an East full-platform browser replay.
Both distinct mall entrance branches plus the common island bank work with
body contacts at 15 and 60 Hz in the tested Low/High configurations. A
cold Continue in the mall/slope, the same mall routes with the separate
incline enabled, physical mobile input and store opening hours are not
qualified. The release remains held.

Reproduction on the stamped loopback overlay and exact archive after
`qa/metro_relay_preflight.py`:

```sh
python qa/metro_lauttis_native.py "$BASE" east --threshold-only --shots .local/shots/east
python qa/metro_lauttis_native.py "$BASE" west --shots .local/shots/west
LAUTTA_LIFT_CITY="$ARCHIVE/city" node --test tests/metro-lauttis-native.test.mjs \
  tests/metro-lauttasaari-street.test.mjs tests/metro-lauttasaari-incline-joined.test.mjs
```

Private raw log digests: West `13dabab3eba830f987fbdc90ec7874fe4b90820308b8b5f0324e9df163fc0639`,
East `ec149c0f37268b3e43a84525d0c408568e1bf257945b7f427fd5d990f059215c`.

## Separate upper-shaft lining correction

The physical witness exposed a poor upper long-bank sightline: visible
outdoor sky and a folded city terrain curtain on first descent. The
[station owner's escalator photo](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/38693350215_3dc879ba88_o.jpg)
shows an enclosed dark arch with tall light/ice-blue side panels. The new
bounded roof and walls follow only the modeled B flight and meet the real
hall roof, preserving treads, floor, spill-out, threshold, rail, platform,
city terrain cuts, and the separately verified incline route. Shape and
finish are an approximation from the reference, not surveyed dimensions.

At the observed bad viewpoint, 105 of 120 upward and sideward rays could
escape the old room shell; zero can escape the corrected shell, while
an axial travel ray stays clear. Exact regression suite: 17 passed, no
skips. This CPU check does not substitute for a matched GPU visual. For
that comparison, `qa/metro_lauttis_shaft_view.py` fixes the pose from the
physical witness on the original Stage in each private overlay. It is a
static art inspection and intentionally not a second gameplay witness.

### Real terrain skirt crossing that room

The matched High Metal photograph of the **lining-only** candidate still
showed a brown slab across the escalator. This was a failed art check, not
part of the physical sign-off. Actual terrain ray tests at 15 screen
coordinates identify the first visible face as `maa -20_5`, with an exact
vertical +X normal at x = −3,648 m, before the authored room. This is the
standard 5 m skirt on the west terrain tile's east edge. The opposite
skirt belongs to `-19_5`.

The correction is an opt-in fragment finish on those two existing
aperture tiles only. It applies on the measured 16 mm band across the
original vertical edge, bounded by the real shaft walls, tread profile,
and interior arch. The slope/road/pavement triangles do not qualify,
including at the exact same coordinates; neither do orthogonal skirts,
lower/upper points outside the room or the independent B route. Tile
bytes, road geometry, walkable heights, cut apertures, and terrain LOD
selection stay unchanged. CPU tests exercise the archived tile meshes
and the actual previously visible faces. The rematched GPU visual is a
separate gate, not established by those CPU results.

The next captured **skirt-only** version removed the catastrophic vertical
curtain, but an independent slanted fragment remained. Ten screen rays
found actual paving top triangles with substantial +Y normals on both
original tiles. In the exact packed surface this intersection totals
about 19 m², wholly inside the fitted shallow head before the older
aperture. Do not widen the skirt-only mask globally. The small head
volume now shares a render fit and a station-owned surface collision fit:
outside walkers cannot stand on the **intruding** invisible paving, and
the game never changes the original packed terrain elevation, material,
blocked raster or walls. The native escalator remains the only valid
footing inside. No entrance sill, untouched slope or outside approach
is altered. The exact archived pedestrian and road paths run at least
2.1 m and 5 m away from the repaired footprint, respectively, before actor
width; the two simulated ground layers agree elsewhere over the full
sampled survey (roughly 14k unchanged controls).

Do not consider the visual accepted before the third matched Metal
still shows the long bank unobscured and both exact shader programs are
healthy. The source proof and official escalator reference do not assert
survey accuracy for the entire station.
