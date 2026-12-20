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

HSL's street plan puts A west of B. The [packed records](../tooling/qa/metro-matinkyla-entrances.mts) pair A with the eastern door of the west hall and B with the western door. This pass retains those IDs and labels. Verify current door lettering against street photos before changing both datasets together.

## Integration and checks

The existing local stage loads [registeredWestHall](../src/metro/west/urheilupuisto.ts). It registers A and B only. The room shares one walk and advances all five cars. The existing Metro world passes the room's clipping planes to the island. Without that room the east screen stays closed. The terrain cut follows the stair and short lift inside the garage. The sea cut clears the two deep shafts. No public activation changed.

After compilation run the focused CPU checks with the prepared city.

```sh
MATINKYLA_CITY="$METRO_LOCAL/matin40" node --test tests/metro-urheilupuisto.test.mjs tests/metro-west-registration.test.mjs
```

The terrain test skips without MATINKYLA_CITY. It hydrates only tiles -49_-3 and -48_-3 and checks wall sweeps without the wider paths layer. On matin40 the A and B crossing centres are +3.688 and +3.716 m against the +3.74 m hall. C paving is +3.63 m at 1.24 m east of the estimated door. A clear sample alone cannot establish the opening.

At 15 and 60 Hz the contact tests ride each lift both ways, ascend on both up lanes and descend on the down lane. The journey test uses the packed island corners and a synthetic M1 timetable. It alights, returns via C and the west end, then boards again. Ray tests check the side walls, lintel, backs of the cars and stair clearance. They apply the island's clipping planes on the CPU.

After the guarded bake, repeat [the A/B client walk](metro-west-access.md#walk-the-local-ab-link) and inspect C from the last column, both lift faces, the stair top and the cycle stands. Check both train directions and tunnel transitions. Browser rendering, full train clearance and the actual timetable remain open.
