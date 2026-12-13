# Building contact on foot

**Owner report, 13 December 2026.** A walker could enter most buildings slightly. Local implementation and checks only. Acceptance requires a running turn along a drawn façade, a glancing corner, an acute corner, a thin wall, an open passage, a courtyard and a single loaded landing tile at a seam. Check the metro stairs, bridge approaches and map landings after rebaking.

## Geometry and integration

Bake the city after integrating the new modules. The optional RC v1 field `walls` contains [building ID, polygon] pairs in local metres. The first ring is the exterior. Remaining rings are holes. Each touched tile carries the complete polygon with a one-metre search margin, so the finder can load only the landing tile. Old bundles retain coarse one-metre occupancy. The old bitset still serves scenery placement.

The compiler reads the same centimetre triangles as the renderer. It unions downward faces whose centres are within 1.85 m above local grade or lower. This keeps the ground footprint while leaving room below elevated floors. Extrusions use their original polygon rings. Portus uses its supporting podium. Ympyrätalo uses its two open arcades, shopfronts and central drum. New hand-built ground floors can supply an ID-keyed list of polygons in `building_walls` before compilation, including b739621 and b740009. Otherwise these use the municipal mesh.

The player has a 0.32 m radius. A lazy 8 m grid indexes outlines and wall segments per resident tile. Movement sweeps against segments and rounded ends, projects remaining travel onto the tangent and checks subsequent contacts. Each step is at most 0.20 m. Strict probes reject partial travel. Steering can slide. Decks and piers keep their own barriers and the Vuorikatu stair query still owns tread heights.

## Reproduction and observations

Run `node --test tests/{walls,crossings,finder,stride}.test.mjs` after baking. The two real-city wall tests skip if compiled data is unavailable or predates the new field. Run `python3 -m pytest -q tests/test_city.py` for bundle validation.

On the scratch copy of the continuity build, the old grid allowed 301 of 730 sampled points 10 cm inside a wall across nine central tiles. The new query allowed zero. Samples used exterior segments at least four metres long, a clear point two metres outside and four metres of tile margin. This measures the compiled outlines. The Aleksanterinkatu fixture separately verifies the actual vertical render triangles.

For a repeatable camera, start on foot on 12-0 at noon, x 141.1263268, z 107.3874356, bearing 3.092232654, pitch −0.048, 960 × 600. Run forward for 35 rendered steps of 1/15 s, adding 1.08 rad/s turn from step 12. On Apple M1 Max Metal WebGL 2 the old centre reached 0.113 m inside b741307. The new centre reached 0.320 m outside and slid along the façade. Both frames had 202 draw calls and no GL error. In one warm run 50,000 short moves from the start took 8.7 ms before and 16.9 ms after. This microbenchmark excludes tile construction and rendering. At close range the window art still looks flat and soft.

All 171 covered finder cases landed in the local test. Both line 12 directions at 15 and 60 Hz passed, as did the bridge lanes and both stair flights. The full Node run had one unrelated headway fixture failure, also reproduced against the original snapshot.

Limits include floor-centre sampling over steep grades, decorative projections beyond the main wall and custom landmarks whose ground plans differ from the municipal solid. Three source objects had no floor meeting the height rule in the scratch data (b879556, b877864 and b878747). Check those elevations in the field. The local test rebuilt wall data from existing packed meshes and terrain. A full production rebake and review of the new station and theatre remain integration work.
