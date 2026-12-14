# Vallilanlaakso layered crossings

Local implementation for 13 and 11. The regional fixture uses the real horizontal routes and simulated running grades. The full northern city and public edition have not been verified here.

## Sources and interpretation

Chainages below use 13-0 before extensions. Coordinates are local metres from EPSG:3879 E 25497000, N 6673000 with south-positive Z. Heights are N2000 estimates. See [the audit and rights notes](pasila.md), [source licences](sources.md), [profile controls and hashes](../compiler/overrides/13.json) and [plan inventory](../sources/pasila/manifest.tsv).

* At 3144–3176 m, [Vallilanraitio 31523/2](https://ahjojulkaisu.hel.fi/9143504F-7419-C8F3-9764-8353E8E00000.pdf) places both tracks beneath Hämeentien silta. The deck follows w30262108. The end ties and crown follow a longitudinal sample of Helsinki's 2021 metre terrain. The lower surface restores Hermannin rantatie, the tramway, Jyrängöntie and the valley paths below the raster ridge. Pier rows fit the gaps between mapped ways. Upper tracks w17101260 and w28557303 have separate steel and contact wires.
* At 3767–3783 m, [31523/1](https://ahjojulkaisu.hel.fi/95900866-18DE-C9E6-970E-8353E8700000.pdf) puts the tram near +8 m across Kumpulanpuro. The deck uses w1184171057 and three grade samples from the running alignment. The local channel follows w31114161 and w31114163. Water at +3.55 m is an estimate based on nearby terrain. Keep the coastal water mask unchanged. The mapped buried streams at 2948–2952, 3393, 3594 and 4108 m stay underground.
* At 3927–3968 m the same sheet places the upper path near +15.4 m. The 40.87 m box uses the projection of w1189565327, with w1256145389 as the track floor. The shoulders extend to 6.7 m from centre to cover the transition to the metre grid. The upper paths cross the roof obliquely. The [planning decision](https://paatokset.hel.fi/fi/asia/hel-2022-009541) distinguishes the at-grade junctions. No further mapped pedestrian structure intersects the running alignment in the 2860–4260 m interval.

Way outlines, paths and channels © OpenStreetMap contributors, ODbL. Matched route inputs include HSL GTFS, CC BY 4.0. Terrain and YLRE street inventory © City of Helsinki, CC BY 4.0. Keep plan and base-map extracts local. No photographs, textures or source drawings ship with these changes. Slab thicknesses, piers, wall finishes, contact profile and stream section are model estimates.

## Integration

1. Call `compiler.vallila.prepare(city)` after the last grade adjustment and surface collection, before Space or export. It adds secondary crossings and a box floor, registers upper member ways and restores the channel. Keep the existing side-track exclusion for the two upper tram ways. The renderer draws them from the compiled tramway samples. Avoid routing lower tracks through the shore fallback for upper decks.
2. Append `getattr(city,'vallila_blocks',[])` to the input list for the Space building obstruction stencil. Ground walkers then respect piers, walls and water. The standard deck query runs first for upper walks. Space's existing crossing footprint suppresses generic furniture. In the rail support audit use `vallila.deck_heights(land,r,land.height(r.xy))` as the comparison surface. It samples the physical deck only within the stream outline. Retain the normal error threshold.
3. Import `addVallila` from the built `web/vallila/index.js` ([source](../src/vallila/index.ts)) and call `addVallila(this.crossings.root,paths)` once after constructing the secondary bridges. In track generation use `contactHeight(p)` independently at both wire endpoints and in the tram collector state. Skip messenger wire and droppers if either endpoint satisfies `covered(p)`. Skip traction poles and their lamps at covered positions. The reduced contact height is 4.81 m inside the box with a 38 m transition.

## Verification and remaining checks

Run `python3 -m pytest -q tests/test_vallila.py` with JS dependencies installed. The two regional tests require the matched routes and north OSM cache. They use a high synthetic terrain surface to expose any retained peaks. They check all four alignments, structural obstructions, mesh hits, contact clearances and walking joins.

The separate local WebGL 2 fixture used the north terrain raster, street inventory and OSM, with a linear interpolation of the 13-0 profile controls projected onto the other three tracks. At 0.1 m samples the minimum rail-to-soffit distances were 6.26 m at Hämeentie and 5.16 m in the box. The maximum absolute rail-to-support difference at the sampled metre stations around the three structures was 0.055 m. Mesh and ground probes along the upper footways and cycleways at 0.05 and 0.20 m steps (3 m/s at 60 and 15 Hz) found no blocked railing or step above 0.20 m.

Repeat the cab views at 13-0 chainages 3130, 3748 and 3907 m and 13-1 chainages 2650, 2040 and 1860 m. Set the camera 2.55 m above rail level looking 21 m ahead at +2 m with 54° vertical field of view. Also look from (173,28,-3405) toward (168,13,-3424) over the roof and from (350,7,-3393) toward (330,6,-3412) along the brook.

The isolated render shows faceted banks at the portals. The short water ribbon blends into terrain at the sample ends and does not model the entire stream. Fixture ground uses a plain tint and omits the surrounding buildings, traffic, vegetation and production lighting. Repeat the views with the final grades, textured surfaces, tram collectors, traffic and integrated walk mask. No full-service, frame-time or deployment claim follows from these checks.

## Kumpulanpuro approaches

Helsinki YLRE bridge surfaces s644858, s644866, s644898 and s644693 extend
past the w1184171057 outline. On the west bank the discrepancy reaches
2.1 m. Keep their landward ends in the normal terrain raster and end the
overlap 40 cm under the slab. The east side has the opposite discrepancy.
Use s644851, s644896 and s644864 to partition the first part of the slab
before filling in from the OSM centre lines. This preserves the width of
the red cycleway without adding a second top surface or filling the brook.

Run `python -m pytest -q tests/test_vallila.py` and inspect the shared
11 and 13 crossing with `python qa/corridors.py 13-0 13-1 --at 3836 2143 --target 329 8 -3416 --height 19 --back 10 --fov 66 --side 2 --width 1024`.
The city release needs both the crossing faces in `paths.rc` and the
ground and material edges in `tiles/1_-18.rc`.
