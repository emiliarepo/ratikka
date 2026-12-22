# Walking between metro doors and platforms

The ten-station Koivusaari to Kulosaari build has 21 street doors. Each Kalasatama door has a fitted passage for each deck. For the shared city, check [street and platform connections](metro-acceptance-inventory.md) separately.

## Coordinates and travel

[The layout](../src/metro/passage/layout.ts) uses the street point from `accessPoints` and the landing from `platformFor`. Call `passage(station, point, deck)` on the packed station. Choose deck 0 for shared islands.

- `sample(s, offset)` takes horizontal centreline metres from the street. Positive offset is right when facing the platform. Bearing is continuous in radians and can exceed one turn.
- The first and last 2.5 m are straight and level. The street tangent faces into the door. The final tangent points from the chosen landing towards the platform centre.
- `half` includes the 0.26 m walking inset. It tapers from 1.54 m to 1.38 m over the metre before the skirt. The host keeps walkers on their lane and away from the divider.
- `slope` is the change in foot height per horizontal metre. `carry` is a positive horizontal speed on both lanes, zero off the bank. Apply the sign of the offset to move the walker. Use the same simulation clock for `update(seconds)`.

## Where the layout is approximate

The [connection survey](metro-connections.md) identifies the routes, turns and banks. Its mapped runs can be too short for the packed rise. The fitted routes keep the endpoints and replace the intermediate geometry with three straights joined by two level circular bends. The signed radii choose the side of each turn. The straight between them follows their common tangent.

Flights share the height change in proportion to their horizontal runs. Koivusaari has a returning approach. Kalasatama uses longer switchbacks to climb within a walkable corridor. The routes through Sörnäinen share the same final straight. The hall widths, bank arrangement, intermediate levels, lighting, finishes and signs are estimates. Parallel routes are independent. They do not model shared junctions, lifts, shops or clearance against the rest of the city.

## Check

```sh
npm run build
node --test tests/metro-passage.test.mjs
```

The test uses the pack at `web/city/metro.rc`. It checks the centreline at intervals up to 5 cm and the wall outlines at intervals up to 25 cm. The game no longer draws these passages. Its station rooms are listed in `src/metro/access/whole-map-native-roster.ts`.
