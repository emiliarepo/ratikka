# Matinkylä east hall and Iso Omena

Local QA journey, 20 December 2026. A, B and C join [D and E](metro-matinkyla-west.md) on the same island. Only the pinned western client loads the rooms, cuts and street contacts. The public Metro is unchanged.

## Passenger routes

Read the [HSL asemakartta dated 17 June 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/matinkyla_865x1180_17062024.pdf) with [HKP’s section](https://hkp.fi/wp-content/uploads/2015/02/MAK_Leikkaus_6.jpg) and the [mapped paths](metro-matinkyla-access.md). North points left in the HSL section. The east screen leads to a long incline, a turn north and a shorter incline. Two lifts beside the long approach run directly to the ticket hall. OSM lists an intermediate level on the shafts. The map and section do not establish a public lift stop there.

[Citycon’s directory](https://www.isoomena.fi/pohjakartta/) separates the [terminal plan, floor 0](https://www.isoomena.fi/app/uploads/sites/13/2026/07/ISOomena-lg-2026-06-31-RV.svg) and [shopping level, floor 1](https://www.isoomena.fi/app/uploads/sites/13/2026/11/ISOomena-g-2026-11-10-RV.svg). Follow the mapped routes in the BBBike extract, © OpenStreetMap contributors, ODbL.

- A turns back south on way 490072453 towards Suomenlahdentie. The [architectural account in prointerior, page 23](https://www.publicomedia.com/magazine/pdf/857.pdf#page=23) describes the route under the road. The 12.56 m packed surface above the 8.53 m doorway is the road deck. Keep that surface blocked at the mall wall. Follow ways 410205609, [874157269](https://www.openstreetmap.org/way/874157269) and 969557776 past the bridge edge to [node 4120557597](https://www.openstreetmap.org/node/4120557597) at 6.79 m. The fitted slope through the covered path interpolates between the two grades. Its precise profile and the door width still need survey confirmation.
- B turns east. Mall lift 4822605944 and bank 490072475 share a short upper lobby before way 995305242. Model OSM 0.5 as the Piispansilta landing of this route. HSL labels the street level 1. The separate flight to OSM 1 and any further retail access stay out of the model.
- C follows ways 490072455 and 995212972 west along the ten bus bays. There is no direct descent from C to the island.

## Reference views

- [HKP east screen](https://hkp.fi/wp-content/uploads/2015/03/MAK-porrasaula.jpg) and [Hagerlund, January 2018](https://www.hagerlund.net/sites/default/files/images/joukkoliikenne/matinkylan-matroasema/matinkylan_metroasema_8.jpg) place the lift corridor left of the yellow wall. Compare the stone joints and ceiling spots in [August 2022](https://commons.wikimedia.org/wiki/File:Corridor_at_Matinkyl%C3%A4_metro_station_empty_of_people_in_August_2022.jpg) and [April 2026](https://commons.wikimedia.org/wiki/File:Corridor_at_Matinkyl%C3%A4_metro_station_empty_of_people_on_an_afternoon_in_April_2026.jpg).
- [HKP incline](https://hkp.fi/wp-content/uploads/2015/03/MAK-porras.jpg) and [passenger view](https://www.hagerlund.net/sites/default/files/images/joukkoliikenne/matinkylan-matroasema/matinkylan_metroasema_13.jpg) show luminous green panels. Compare the [upper bank](https://www.hagerlund.net/sites/default/files/images/joukkoliikenne/matinkylan-matroasema/matinkylan_metroasema_15.jpg) with the [reverse descent](https://commons.wikimedia.org/wiki/File:Escalators_leading_to_Matinkyl%C3%A4_metro_station.jpg).
- [Ticket hall entrance](https://commons.wikimedia.org/wiki/File:Entrance_of_Matinkyl%C3%A4_metro_station.jpg) and [November 2023](https://commons.wikimedia.org/wiki/File:Entrance_to_Matinkyl%C3%A4_metro_station_in_November_2023.jpg) show dark framing and the station band. [October 2024](https://commons.wikimedia.org/wiki/File:Interior_of_Iso_Omena_near_entrance_to_Matinkyl%C3%A4_metro_station_on_an_afternoon_in_October_2024.jpg) and [evening reverse](https://commons.wikimedia.org/wiki/File:Interior_of_Iso_Omena_near_entrance_to_Matinkyl%C3%A4_metro_station_on_an_evening_in_November_2023.jpg) show pale paving and transverse lighting.
- [Bus terminal, 2024](https://commons.wikimedia.org/wiki/File:Ison_Omenan_bussiasema_2024.jpg) shows timber headers, dark glazing and numbered doors. [Piispansilta in March 2019](https://commons.wikimedia.org/wiki/File:Piispansilta_Matinkyl%C3%A4_Espoo_Iso_Omena_190319.jpg) and [November 2025](https://commons.wikimedia.org/wiki/File:Zebra_crossing_over_Piispansilta_with_Iso_Omena_in_November_2025.jpg) show the street frontage. Still missing are reverse views of the bus concourse, both sides of each lettered threshold, the mall split landing and lift interiors. The leaves, bay spacing, signs, widths and car orientations are illustrative.

## Fit and verification

The frame starts near node 5396172664. The east edge follows the rail supplement at −20 m. The −1.50 m turn distributes the climb over the two runs. The terminal borrows C’s 8.53 m and B’s landing uses 12.92 m. These are estimates. Belt directions and lift travel times are assumptions.

The city and the NLS 2 m ground sheet L4131G agree on the higher road at A and the approximate street grades at B and C. The building mesh belongs to `bw8034765` in tile `-61_4`. Its collision ring repeats in four tiles. Match the packed faces and each edge before cutting the three apertures and the wall across the lift approach. B and C need shallow recesses in the collision ring. A stays below the deck until the lower street takes over. The terrain cut follows the hall triangles and the individual runs of the underpass. It leaves the packed height samples intact.

The first cab sweep passed even though the north bore obscured one lift from the platform. Moving the pair 1 m south and adjusting the adjacent bank cleared the lining. The clearance check now tests the pedestrian approaches against both bores as well as sweeping both cabs.

## Replay

After `npm run build`, point the checks at the local archive, city and two pinned supplements.

```sh
export METRO_LOCAL="$PWD/.local"
export MATINKYLA_CITY="$METRO_LOCAL/matin40"
export METRO_WEST_FILE="$METRO_LOCAL/matin-app21/matinkyla.json"
export METRO_KIVEN_FILE="$METRO_LOCAL/kiven-rebuilt22.json"
node --test --test-concurrency=1 tests/metro-matinkyla-{east,west}.test.mjs tests/metro-west-{registration,clearance}.test.mjs
```

The train check starts on a scheduled M1, alights through a door, follows the [shared waypoints](../tooling/tests/fixtures/matinkyla-route.mts), walks two metres beyond each handoff and returns to a different run in the same direction. Both directions, five exits, lifts or escalators and 15 or 60 Hz give 40 trips. The checks use fixed movement steps and exercise the actual lift and belt contacts. They do not measure rendering speed or establish accessibility compliance.

Run the browser matrix from the same shell with Playwright available.

```sh
python3 -m qa.metro_matinkyla_through --local "$METRO_LOCAL" \
  --terrain "$MATINKYLA_CITY" --matinkyla "$METRO_WEST_FILE" \
  --kivenlahti "$METRO_KIVEN_FILE" --output .local/matinkyla-through
```

The train starts at Finnoo or Niittykumpu and must reach the other after reboarding at Matinkylä. The replay drives the running client's journey and ground controllers, including the Metro-to-street and street-to-Metro transitions. It checks each step for a position jump. With `--keys --doors ABC` the real W and S inputs replace the two-metre street excursion. The keys are released when the controller changes. The movement rate applies to the simulated legs, while the key presses run at the browser's own frame rate. Use [the D/E replay](metro-matinkyla-west.md) for the separate westbound arrival, both pairs of lifts and M2 return.

The default replay saves the street approaches looking back in. A separate session uses fixed cameras at 960 × 540 and −0.09 rad pitch, followed by two cab starts. The [camera list](../qa/metro_matinkyla_through.py) gives each local position and compass heading. No camera placements are used to complete the gameplay tests.
