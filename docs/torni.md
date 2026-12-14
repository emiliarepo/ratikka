# The Node and Pasila station forecourt

The 14 December 2026 scene shows The Node under construction at Pasila station. It replaces the generic apartment block south of the tram stop.

## Identification and epoch

The north Helsinki building register calls source_id 881427 **Toimistorakennus**, RATU 74123, VTJ 1041634155, Rakennukset_alue_rekisteritiedot.83182. Year and floor count are null. The generic apartment fallback obscures that information. The city's paired LoD2 object BID_460ab618-7c4f-4247-9a5e-326745f2b1fe contains 70 triangles starting at 415417 in this cache. Its square shaft between the roundhouses and Pasilansilta, narrow bridge wing, +15.199 base and design +145.4 roof match The Node.

- [City announcement](https://www.hel.fi/fi/uutiset/keskitornialueen-rakentaminen-kaynnistyy-suomen-korkein-toimistotalo-nousee-pasilaan) gives 32 floors, 130 m and an early 2027 topping-out forecast. [City district update](https://www.hel.fi/fi/kaupunkiymparisto-ja-liikenne/kaupunkisuunnittelu-ja-rakentaminen/uutta-helsinkia-rakentamassa/pasila) gives summer 2028 completion.
- [Varma](https://toimitilat.varma.fi/the-node/) locates the main entrance on floor five at the bridge. [Haahtela](https://www.haahtela.fi/referenssi/pasilan-keskitorni) describes the truss, exterior material lifts and a typical two-week floor cycle.
- Lasse Keskinen, Wikimedia Commons, [27 November 2026 from Veturitie](https://commons.wikimedia.org/wiki/File:The_Node_office_skyscraper_from_Veturitie_(Pasila,_Helsinki,_Finland)_under_construction_Nov_27,_2026.jpg), [20 June wing](https://commons.wikimedia.org/wiki/File:The_Node_office_skyscraper_Pasilansilta_wing_(Pasila,_Helsinki,_Finland)_under_construction_Jun_20,_2026.jpg), [21 August 2024 forecourt](https://commons.wikimedia.org/wiki/File:Pasila_railway_station_(Pasila,_Helsinki,_Finland)_Aug_21,_2024.jpg). Visual references only. All geometry is original. No image, logo, font or texture is shipped.

The November photograph confirms actual construction, nine approximately double-storey glazed bands, open decks, dark climbing screen, two cranes and a partially wrapped wing. For mid-December the model uses glazing to +93.2, exposed slabs at 3.9 m pitch and screen to +128. These are estimates within roughly one or two storeys. The cranes, steelwork, lift, loading bays, signage, covered bridge gate and exact cladding progress are interpretations. The wing clears the lower street between v39 and v80. Its bridge door remains fenced behind the existing railing. No new public passage, western future towers or completed crown.

City of Helsinki, CC BY 4.0, northern cache, see [north inventory](north.md). SHA-256 for raw/north/buildings.geojson is 2676ef9c49749ab767400a5996e4d3a28f47b31abdc24a31fb21b3701b559407. Normalized buildings.geojson is 655f216bd79b86f0758ae43b301e1976493d23fbd99bb4a577616fb9c348a533 and buildings_lod2.npz is 47fc5fa66f2a7cb87ba3eed1ef5987319461730eb41b0333fa434ac5db406772. Subtract (25497000,6673000) from EPSG:3879 east/north, negate north delta for z, then use the [Tripla](tripla.md) transform. Heights are N2000. Tower corners in station metres are approximately (−75.1,101.1), (−47.4,127.1), (−21.6,99.6), (−49.3,73.6). Wing shoulders step through +55.8, +63.6 and +71.4 in the city envelope. Only the two lower tiers are expressed separately at this stage.

## Geometry and checks

The Tripla renderer uses the same survey frame and paving triangles as Pasilansilta. It replaces b881427 at both viewing distances. The tower core, cranes and lower abutments each have a walkable boundary. The truss spans Teollisuuskatu. Opening the lower road in the wall index keeps both mapped carriageways clear at street level. The forecourt adds a café edge and eight stationary cars with matching collision.

Run `node --test tests/torni.test.mjs tests/esteri.test.mjs tests/tripla.test.mjs` after `npm run build` and the city bake. Include the west street checks in [Esterinportti](esteri.md) and [the eastern stairs](kansi-approaches.md). Check the following views after changing the route.

- 13-0, 5050, −32, 5, 4, 5, −38, 17, 68 looks back across the stop at the two cranes and wing.
- 13-1, 695, −57, 0, 23, 63, 85, 46, 64 shows the shaft and roundhouses.
- 13-0, 5030, 19, 0, 5, 25, 46, 5, 65 faces the signed hall.
- 13-1, 790, 37, 96, −10, 94, 64, −3, 71 inspects the plinth.
- Cab 13-0 s5012 measured 389 calls and 1,360,992 triangles before, 389 and 1,387,008 after. Cab 13-1 s695 measured 478 and 1,887,804 before, 477 and 1,913,681 after. These are full display counters including repeated passes. The isolated additions total 13,748 triangles in existing stone, lamp and window batches, 745,608 bytes of standalone packed attribute and index arrays. Actual merged index widths can differ. This is not a phone timing measurement.

The integrated model adds 13,748 triangles using the existing five station draws. Checks cover both directions of the road beneath the truss, construction equipment bases and 360 station door approaches. Forecourt cars are static. The construction stage and interior lighting are estimates. Check against new dated evidence when updating the scene.
