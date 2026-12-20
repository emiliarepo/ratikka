# Packed rail network gate

Run from the checkout with Node 20.18 or newer. Use `npm ci` on a fresh checkout or `npm run build` after source changes. Use a complete trusted web build with its matching city. The command loads the adjacent route, bridge, spatial and door modules without starting the stage or reading HTML.

```sh
node --test tests/network.test.mjs tests/headways.test.mjs
node qa/network.mjs web/city
```

The command prints JSON and exits 1 on a failed gate. A malformed stream, missing file or impossible projection throws. Check the keys in `results` against the intended build. Each directed path in `paths.rc` gets its own report, including both leads. A line 12 build can only establish line 12 coverage. [Ajot](ajot.md) handles scheduled journeys and handoffs separately.

## Interpreting a failure

- Distances are metres from the extended path origin. Within a metric, hits up to 0.5 m apart form an interval. Use `start`, `end`, nearest `stop`, worst station `s`, `worst`, `limit` and `detail` to reproduce it. Positive lateral offsets face right in travel order. `missing` lists expected ways without a centre hit within 150 mm of running height. `seen` gives the first and last such hits and count. The interval checks also detect holes between them.
- Every listed cell is decoded. The gate checks cell identity, grid sizes and matching centimetre heights on neighbouring edges. Each adjacent path segment must match horizontal chainage within 10 mm and grade within 5.1%. The [headways](headways.md) sweep checks direction, curvature, five X54 section poses, joints and nose at steps up to 0.19 m. These are geometric samples independent of frame rate.
- Nineteen lateral samples from −559 to +559 mm cover both railheads and the bed. The 1 m terrain triangles and running deck must each stay at least 13 mm below datum. A positive terrain or deck value indicates burial. A support gap over 150 mm fails. Water or absent terrain needs a physical deck. Dry ground cannot substitute for a required span. Upper crossing faces more than 1.65 m above rail are checked separately for 3.6 m of free height after slab depth.
- The six fitted line 12 spans use the drawn strips and joints. Line 11 shares Finkensilta, Palosaaren alikulkusilta and Kruunuvuorensilta. The gate projects endpoints onto each path independently. For 11 and 13, the Hiekkasilta, Junonkadun silta, Kumpulanpuro and Pasilansilta cuts come from the projected 13-0 controls in the northern compiler. Required interiors exclude 1 m at each end for skew. Terrain, water and clearance tests continue through the ends. Pasila uses the rotated row grid and drawn triangle diagonal. Other crossings use packed face triangles.
- Buildings are indexed across tile boundaries. Probes at 0, ±0.6 and ±1.2 m check the body from +0.2 to +3.6 m against footprint solids or paired LoD2 floor and roof intersections. `buildingM` gives distance inward from the 1.65 m review boundary. A stop fails if none of its five opening-side portals can reach a platform at the four runtime landing offsets with less than 0.65 m vertical difference. Shared platforms count by location.

## Review warnings and limits

Warnings retain intervals without changing the exit status. Inspect coarse 2 and 4 m terrain conflicts, missed individual doors, ambiguous open meshes and building hits at ±1.6 m. The outer probes allow for sway and bends. Point samples can miss thin features and vehicle overhang. Custom landmark replacements, furniture, moving occupancy, overhead wires, visual seams, actual walking and frame pacing need separate checks. Platform reach uses the compiled platform surfaces and unloaded car pose. It does not simulate dispatch or passenger movement.

## Local evidence from 14 December 2026

The 689-cell line 12 bake passed 46,177 outbound and 45,631 inbound samples. All 125 door probes reached platforms across 25 directed stops. Two inbound 4 m terrain warnings remain near Kruunuvuori at 2937.97–2939.14 and 2943.97–2944.47 m. The worst coarse surface sits 4.22 mm below datum.

A separate synthetic check used all six exported alignment profiles from the northern compiler, its Pasila rows and Kumpulanpuro triangles, and the earlier line 12 bridge and canal meshes. All required span interiors had deck coverage. The 13-0 profile exceeded the curvature limit at 4547.26–4547.76 m and the turn limit at 4559.76 m. The 11-0 turn at 8071.02 m also exceeded 0.1 rad. Both outbound findings are near Asemapäällikönkatu. The older canal meshes disagreed with the new heights in both directions, including up to 52 mm burial at Junonkadun silta and excessive gaps at Hiekkasilta. Use matching profiles and meshes when checking a new bake. This fixture establishes neither full northern stream acceptance nor public release status.

## Fitted bridge deck terrain coverage

Run `node --test tests/decks.test.mjs` for the landing audit fixtures, or
`node qa/decks.mjs web --json --strict` against a complete trusted build.
The standalone deck audit samples both ends of each fitted strip, independently
of the rail gate. At each terrain step, `samples` counts only measured probes.
`missing` and `firstMissing` identify probes outside the packed cell inventory;
an unmeasured side has `peak: null`, not artificial low ground. Strict mode
rejects clashes, missing ground probes within the first four metres of a
landing, wholly unmeasured sides, and an empty fitted span set. Missing ground
farther inward remains diagnostic, since open water below a deck is normal. This
checks terrain intrusion into a deck, not sidewalk connectivity, and does not
require the separate ground below a raised deck to meet that deck.
