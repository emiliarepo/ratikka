# Urheilupuisto access in the local western room

The [HSL map of 11 August 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/urheilupuisto_865x1180_11082025.pdf) places A and B in the west hall and C at the east end. The north track runs toward Matinkylä. Follow the street plan for orientation. The upper diagram compresses the lift shafts and parking floors.

## Walk to C and back

Walk past the last white column on either side of the island. Turn toward the C sign and enter either east lift. Press E to reach the transfer floor. Leave through the same doors, turn south and take the short lift. Its opposite doors open into the vestibule. The stairs alongside it also return to the transfer floor. Follow the Metro signs back to the paired lifts. Press E at a landing to call an absent car.

[Länsimetro opened C on 29 February 2020](https://www.lansimetro.fi/uutiset/urheilupuiston-metroaseman-uusi-itainen-sisaankaynti-kayttoon-viikonloppuna/) through the parking structure. **The game keeps the street door closed.** [OSM node 7249487158](https://www.openstreetmap.org/node/7249487158) labels its own position an estimate. The two sides of the garage wall have separate contact. C has no street crossing, map start or garage parking stops.

## Fit and evidence

The December track supplement fixes the east chord between (−9083.5994, −531.3422) and (−9082.7413, −546.5614) at −20 m. The [access inventory](../qa/metro_west_access.py) and [OSM changeset 183202978](https://www.openstreetmap.org/changeset/183202978) trace the following connections. Coordinates use local EPSG:3879 offsets in metres, with z increasing south.

| Connection | Map evidence | Model |
| --- | --- | --- |
| M to transfer | Ways 1522578142 and 1522578143, then 1522578147 and 1522578148 | Two west-facing cars at (−9074.26, −539.19) and (−9074.29, −537.38) |
| Transfer to C | Ways 1522578144 and 776937999 | Through car at (−9074.35, −535.30) with east exit |
| Steps beside short lift | Ways 1522578145 and 1522578146 | One fitted flight south of the car. The mapped line is too short to set the slope. |
| C on Jousenpuistonpolku | Garage way 542621510, door at (−9072.58, −535.09) | Street floor +3.64 m matches adjacent packed paving to a centimetre. |

OSM levels −4, −0.5 and 0 describe connectivity. The transfer floor at +0.64 m assumes a 3 m rise to C. The exact height, cabin sizes, stair turns, parking connections and interior finishes remain unverified. The diagram's return flights do not establish which parking floors passengers can use.

The [February 2020 close view](https://www.lansimetro.fi/wp/wp-content/uploads/2020/02/20200227_134111_muokattu-400x606.jpg) shows white framing, a metal canopy and green strips behind mesh. The [January 2022 wide view](https://www.lansimetro.fi/wp/wp-content/uploads/2022/01/urheilupuiston-pyorapaikat-970x679.jpg) places C at the end of the garage beside the cycle stands. The shallow façade leaves the packed wall intact. Check the corners against both views before opening a portal.

For A and B compare Länsimetro's [cantilever](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719043038_fab638db33_o.jpg), [ticket hall](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/39560092472_277e1c59d3_o.jpg), [lower landing](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719043508_083d3ba9fb_o.jpg) and [train side](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/39560097872_498bcab98f_o.jpg) with HKP's [blue reveal and glazing](https://hkp.fi/wp-content/uploads/2015/03/190123_Jousenpuistonkatu_2_009.jpg), [reverse platform](https://hkp.fi/wp-content/uploads/2015/03/190123_Jousenpuistonkatu_2_003.jpg) and [column and bench](https://hkp.fi/wp-content/uploads/2015/03/190123_Jousenpuistonkatu_2_008.jpg). These show dark joints around irregular ceiling panels, a blue wall opposite glazing and open aisles beside the columns. The ticket machine placement is illustrative. Publication dates do not date the photography.

HSL's street plan puts A at Koivu-Mankkaan tie beside bus stops 1 and 2, and B at Jousenpuistonaukio. The client and the [packed records](../tooling/qa/metro-matinkyla-entrances.mts) follow that lettering. The published city carries no entrance records for this station, so no packed file changes.

## Street hall

[The street shell](../src/metro/west/urheilupuisto-street.ts) follows the packed footprint of way 396699873. A box around the escalators leans west over the glazed hall front and carries a planted roof down to stone terraces. A low ribbed block with the A and B doors stands north of it, with a dark plant room on its north-east corner. Compare Länsimetro's [front](https://www.flickr.com/photos/lansimetro/50592807146/), [south side](https://www.flickr.com/photos/lansimetro/50592080988/), [underside](https://www.flickr.com/photos/lansimetro/50592813256/) and [aerial](https://www.flickr.com/photos/lansimetro/50616268942/) with the [square in September 2023](https://commons.wikimedia.org/wiki/File:Jousenpuistonaukio_Urheilupuiston_metroasema_Espoo_260923.jpg), the [east door in March 2017](https://commons.wikimedia.org/wiki/File:Urheilupuisto_metro_station_entrance_(Mar_2017)_5.jpg), the [west side in January 2019](https://commons.wikimedia.org/wiki/File:Urheilupuisto_metro_station_entrance_(January_2019,_1).jpg) and the [glazed hall inside](https://commons.wikimedia.org/wiki/File:Entrance_hall_at_Urheilupuisto_metro_station.jpg).

The section heights come from a single-view fit to the south photograph, scaled by the footprint. The lip sits about 6.6 m and the ridge about 14.4 m above the hall floor. Plate shapes, their colours and the terrace rises are estimates. The packed ground around the hall is classed as unpaved, where the photographs show paving up to the walls on every side.

## Integration and checks

The existing local stage loads [registeredWestHall](../src/metro/west/urheilupuisto.ts). It registers A and B only. The room shares one walk and advances all five cars. The existing Metro world passes the room's clipping planes to the island. Without that room the east screen stays closed. The terrain cut follows the stair and short lift inside the garage. The sea cut clears the two deep shafts. No public activation changed.

After compilation run the focused CPU checks with the prepared city.

```sh
MATINKYLA_CITY="$METRO_LOCAL/matin40" node --test tests/metro-urheilupuisto.test.mjs tests/metro-west-registration.test.mjs
```

The terrain test skips without MATINKYLA_CITY. It hydrates only tiles -49_-3 and -48_-3 and checks wall sweeps without the wider paths layer. On matin40 the B and A crossing centres are +3.688 and +3.716 m against the +3.74 m hall. C paving is +3.63 m at 1.24 m east of the estimated door. A clear sample alone cannot establish the opening.

At 15 and 60 Hz the contact tests ride each lift both ways, ascend on both up lanes and descend on the down lane. The journey test uses the packed island corners and a synthetic M1 timetable. It alights, returns via C and the west end, then boards again. Ray tests check the side walls, lintel, backs of the cars and stair clearance. They apply the island's clipping planes on the CPU.

After the guarded bake, repeat [the A/B client walk](metro-west-access.md#walk-the-local-ab-link) and inspect C from the last column, both lift faces, the stair top and the cycle stands. Check both train directions and tunnel transitions. Browser rendering, full train clearance and the actual timetable remain open.

## Westbound tunnel lining on regional V3

On 21 December 2026 the [HSL index](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat) still linked the August 2025 map above and the [October 2026 Finnoo map](metro-finnoo-access.md). Compare the HKP platform and escalator photos above with the [Finnoo platform views](metro-finnoo-kaitaa.md). The maps establish which passages share the west end. The passage thickness and taper come from the game’s track clearance. The tunnel transitions still lack surveyed dimensions.

From the M1 westbound cab, look left as the train leaves the island. With a noon departure selection, set the train centre 3 m past the Urheilupuisto stop (M300) or 5 m past Finnoo (M100). The blue A/B passage and white lift corridor used to show through the concrete. Both should stay behind it. Check the opposite track 97 m before each stop. The local Chromium replay covered both directions at 15 and 60 Hz. The C street opening remains unresolved.

The clearance test casts rays to either side at 1.5 and 2.4 m above the rails every 25 cm outside the island, up to 105 m from the stop. Before the repair it detected exposed wall at 46.75–52.75 m past Urheilupuisto and 51.75–62 m past Finnoo. It also checks Niittykumpu, Matinkylä and Soukka. To repeat with a staged V3 package, set `CITY` to its absolute `city` directory and run after building the client.

```sh
fixture=$(mktemp -d)
ln -s "$CITY/trunk" "$fixture/geometry20"
METRO_LOCAL="$fixture" MATINKYLA_CITY="$CITY" METRO_WEST_FILE="$CITY/matinkyla.json" \
  METRO_KIVENLAHTI_FILE="$CITY/kivenlahti.json" node --test tests/metro-west-clearance.test.mjs
```
