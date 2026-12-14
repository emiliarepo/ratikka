# Gunillankallio apartment fronts on line 12

The cab sweep in both directions showed long, uninterrupted window grids beside the Gunillankallio platforms. Trees screen much of the approach to Reiherintie. At Yliskylänkulma the embankment hides the lower floors. Koirasaarentie 19 and 21 give the clearest close views of adjacent homes.

[Setlementtiasunnot's gallery](https://setlementtiasunnot.fi/asunnot/setlementtiasunnot-koirasaarentie) shows [six glazed stacks between brown brick piers](https://setlementtiasunnot.fi/wp-content/uploads/49194-4-1_021-600x400.jpg) at number 19. The [Oikotie illustration for number 21](https://asunnot.oikotie.fi/talo/koirasaarentie-21-helsinki/12804180) shows narrow windows and smaller projecting balconies. The illustration predates completion. The kit infers the stair strips, bay widths, balcony depths, blind positions, parapet colours, canopies and return elevation. It uses opaque panels for glass and no photo assets.

## Municipal wall survey

The packed tile `25_-2.rc` has SHA-256 `f8f7922fdb95780923cdec3cdc524570db164db96807f4697e41c9118f09302a`. The table gives oriented vertical triangle endpoints in local east and south metres, with heights in N2000 metres. Decode the triangle centimetres relative to (4896, −288) and check the endpoints with [plane](../sources/fronts/extract.py).

| Address | Building and RATU | Start | End | Wall top |
| --- | --- | --- | --- | ---: |
| 21 | b793431, 63815 | 4808.40, −247.60 | 4847.63, −287.90 | 32.00 |
| 19 | b794180, 64913 | 4863.15, −304.01 | 4896.89, −338.58 | 34.12 |
| 19 return | b794180, 64913 | 4896.89, −338.58 | 4885.83, −345.42 | 34.12 |

The [eastern entrance pass](eastern-fronts.md) supplies the doors. The local packed fronts lacked these rows. For the review, the browser loaded a temporary copy with rows matched by [east12](../sources/fronts/east12.py) against the pinned OSM extract. At 21 the two centres lie 13.612 and 46.072 m along the wall at heights 12.682 and 12.692 m. At 19 the centre lies 32.289 m along at 13.007 m. Refresh fronts before release. Without those rows the dark surrounds have no numbered doors.

The street registry loads the group within 350 m. The municipal shells, opening IDs, terrain and collision remain unchanged. The backing hides the generated windows on these three planes. The upper bays project up to 1.37 m. Number 21's higher roof structure and the adjoining side walls retain their original finishes.

## Repeat the review

Run `npm run build` and `node --test tests/reiheri.test.mjs tests/landmark-replacements.test.mjs`. Use [verkko](../qa/verkko.py) at 13:30 under summer clouds. Set quality before startup. Use touch quality 0 at 844 × 390 with a 1/15 s step and desktop quality 2 at 960 × 600 with a 1/60 s step. Advance eight frames per view.

| View | Route | Distance in metres | Camera |
| --- | --- | ---: | --- |
| Outbound | 12-0 | 6090 and 6160 | Forward cab |
| Inbound | 12-1 | 1330 and 1410 | Forward cab |
| Number 19 | 12-0 | 6240 | Saloon seat 24, pitch 0.17 |
| Number 21 | 12-1 | 1470 | Saloon seat 19, pitch 0.17 |

For the moving check, advance each saloon camera at 6 m/s for 16 frames. No flashing wall faces appeared in the sampled frames. Thin rails lose definition at oblique angles. The tram window post briefly covers number 19. The cab sees the return most clearly inbound. Walk at (4891, −311) facing (4878, −325) and at (4839, −257) facing (4829, −268) with level pitch. All three door labels remain visible on approach. The street still has broad stretches of bare lawn.
