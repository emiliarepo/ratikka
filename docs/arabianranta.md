# Arabia from lines 6 and 8

Local scenery bundle for the shared approach to Arabianranta. The two sites add upper walls to the existing city meshes. They leave the compiler’s entrances, ground, wall collision, paths and roof shapes in place. No replacement IDs or new city data are needed.

## Survey

The [Kaari extract](kaari.md) supplies Helsinki building polygons and LoD2 triangles in EPSG:3879 and N2000. Local X is easting minus 25497000. Local Z is 6673000 minus northing.

| Site | City key | RATU | Visible work |
| --- | --- | --- | --- |
| Hämeentie 135 | b739597 | 5012 | Cream factory end facing the approach, west window bands and brick wings inside the loop |
| Hämeentie 133 | b739930 | 47692 | Upper brick bays at the Arabiankatu turn |
| Kotisaarenkatu 1b | b739665 | 5024 | Shopping centre along Hämeentie and its short return, within OSM retail area w9206000 |

The nearby tower at Kotisaarenkatu 1a is a separate building. The mapped brick chimney [w1170342469](https://www.openstreetmap.org/way/1170342469) centres on local 1637.4, −4307.02. Its 35 m OSM height plus local compiled terrain of 6.96 m gives an estimated rim elevation of 41.96 m. The stack starts inside the 34.75 m roof. The taper, rim, lettering, window divisions, colour and canopy are original approximations.

The [factory approach](https://www.joelix.com/Helsinki-travel-guide/) and [former school](https://www.transartists.org/en/air/aalto-university-school-arts-design-and-architecture) show the chimney, pale end wall and industrial windows. See the [shopping centre on Hämeentie](https://commons.wikimedia.org/wiki/File:Kauppakeskus_Arabia_H%C3%A4meentie_-_panoramio.jpg) and [second view](https://commons.wikimedia.org/wiki/File:Kauppakeskus_arabia.jpg). Direct Commons image downloads returned HTTP 403. The links document the site. No photographs, brand artwork or textures ship.

Local source SHA-256 values follow.

| File under .local/sources/kaari | SHA-256 |
| --- | --- |
| helsinki/normalized/buildings.geojson | 77334edb8c6cd44a86c6d95048b328a16204ec3caac0746e659aa075fc994471 |
| helsinki/normalized/buildings_lod2.npz | 433f8b581347766cb8fd5c1b7762a6b71a5d77fe39148953f5b17b101b7d3e81 |
| osm/features.jsonl | 939109309d010d8e8620cba2bdd2d761f7443e1d41048086f7c0be2a11c354c2 |

## Integration and checks

Register each anchor with the south landmark lifecycle. Pass mobile ? 0 : quality to createArabiaFactory and createArabiaCentre, then call update with the night fraction. The matching anchors are factory and centre in web/landmarks/arabianranta/index.js. The other generated file is tests/arabianranta.test.mjs.

Run npm run build, node --test tests/arabianranta.test.mjs and python qa/arabianranta.py with the local city and vendor files installed. Before registration the browser harness injects both sites into its own HTTP response. It saves cab and passenger views for 6-0, 6-1, 8-0 and 8-1 plus street views in .local/captures/arabianranta/{0,2}. Each ride moves at 8 m/s over one fifteenth of a second. One step at 15 Hz and four steps at 60 Hz must produce identical endpoint images. These are sampled camera poses, not GPU timing or a service simulation.

Trees, residential blocks and tram window posts obscure parts of the approach. The loop gives only brief views of the east wing. The lower floors still use standard city materials and the upper brick panels are flatter than the stock masonry.
