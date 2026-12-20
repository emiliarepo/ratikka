# Walking between metro doors and platforms

The ten-station Koivusaari to Kulosaari build has 21 street doors. Each Kalasatama door has a fitted passage for each deck. Only the active route is present in the passage scene. For the shared city, check [street and platform connections](metro-acceptance-inventory.md) separately.

## Coordinates and travel

[The layout](../src/metro/passage/layout.ts) uses the street point from `accessPoints` and the landing from `platformFor`. Call `passage(station, point, deck)` on the packed station. Choose deck 0 for shared islands.

- `sample(s, offset)` takes horizontal centreline metres from the street. Positive offset is right when facing the platform. Bearing is continuous in radians and can exceed one turn.
- The first and last 2.5 m are straight and level. The street tangent faces into the door. The final tangent points from the chosen landing towards the platform centre.
- `half` includes the 0.26 m walking inset. It tapers from 1.54 m to 1.38 m over the metre before the skirt. The host keeps walkers on their lane and away from the divider.
- `slope` is the change in foot height per horizontal metre. `carry` is a positive horizontal speed on both lanes, zero off the bank. Apply the sign of the offset to move the walker. Use the same simulation clock for `update(seconds)`.
- [The renderer](../src/metro/passage/index.ts) expects world coordinates and the metro key and fill lights. Dispose the group when leaving. The host supplies the views beyond the two open ends.

## Where the layout is approximate

The [connection survey](metro-connections.md) identifies the routes, turns and banks. Its mapped runs can be too short for the packed rise. The fitted routes keep the endpoints and replace the intermediate geometry with three straights joined by two level circular bends. The signed radii choose the side of each turn. The straight between them follows their common tangent.

Flights share the height change in proportion to their horizontal runs. Koivusaari has a returning approach. Kalasatama uses longer switchbacks to climb within a walkable corridor. The routes through Sörnäinen share the same final straight. The hall widths, bank arrangement, intermediate levels, lighting, finishes and signs are estimates. Parallel routes are independent. They do not model shared junctions, lifts, shops or clearance against the rest of the city.

## Player movement

Move towards the opening on foot. Keep right to ride the moving steps. The camera follows the bends, leaving the player free to look around or walk back. The normal walking controls continue across both thresholds. E skips the walk. Doors sharing a landing use the last door where available and offer an explicit choice under Street exits.

The street and station remain separate scenes. A framed opening draws the next space at each end. Only the current link needs corridor geometry. The client requests street tiles on approach to the upper landing. These are fitted walks, without a shared ticket hall or free access to neighbouring corridors.

The [walk replay](../qa/metro_walk.py) approaches each door from two metres out, presses W, releases it for two seconds on the belt, walks to the platform, turns around and walks out. It records the actual return position on the handoff frame, before the next street update. It steps simulation without drawing intervening frames. Use `--frames` to capture both thresholds, a belt and the platform.

## Replay

Use the ten-station pack at `web/city/metro.rc`.

```sh
npm run build
.venv/bin/python qa/metro_walk.py --hz 15
.venv/bin/python qa/metro_walk.py --hz 60
node --test tests/metro-passage.test.mjs
.venv/bin/python qa/metro_passage.py
.venv/bin/python qa/controls.py
```

The Node test checks the centreline at intervals up to 5 cm and the wall outlines at intervals up to 25 cm. The Metal replay casts vertical rays into the meshes in four walking tracks, including both sides of each comb. It checks floor contact, headroom and the direction and speed of the moving treads in world coordinates.

Inspect `.local/captures/metro-passage/` for the two-way rides at Koivusaari, Kalasatama, Sörnäinen and Kulosaari. Light and High each compare the same 15 Hz and 60 Hz views. The camera height is 1.66 m and the vertical field of view is 68 degrees. These isolated views cover the passage. Run the two metro_walk checks with `--frames` to see the street and platform transitions in the assembled game.

At Rautatientori, the closed side of the old staircase passed 28 cm from the eye at four metres from the platform. During a passage the renderer clips the station behind the plane of the landing. It restores the previous clipping state before drawing the passage. The host test checks the centre of the live opening at that distance and rejects a dark obstruction. It also checks the carry with the walking key released and measures drift at the exact handoff to the street. A separate inspection sampled ten distances on each of 23 approaches, including both sides at Kalasatama.
