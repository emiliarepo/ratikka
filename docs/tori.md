# Rautatientori street furniture · 13 December 2026

Use [createTori](../web/landmarks/tori/index.js) once in CityView. Add its group to the landmark layer, forward update(ctx) and dispose(). Include its exported replacedIds in the building kit's isSpecial filter for all levels, including the horizon where applicable. Keep both records in the compiler and walk mask. Filtering by RATU would remove unrelated buildings because both values are null. The host now applies the same replacements in both the detailed tiles and the skyline.

## Evidence and geometry

Coordinates below are game X east, Z south from EPSG:3879 (25497000, 6673000). Y is N2000 metres. Heights at object centres are bilinear samples of the decoded 1 m grid. Dimensions above ground are artistic estimates. Neither building has a registered roof height or LoD2 mesh in this extract.

* **Pystygrilli** is the opening brown box. City register Rakennukset_alue_rekisteritiedot source 786836, type Kauppa tai kioski, joins [OSM way 300626401](https://www.openstreetmap.org/way/300626401) at (−68.35, −128.14). The [city sale record](https://www.hel.fi/static/public/hela/Kiinteistolautakunta/Suomi/Paatostiedote/2014/Kv_2014-06-26_Klk_13_Pt/71FC3404-4AA7-46D2-B4C4-C7F7DEFD8604/Rautatientorin_Pystygrilli-kioskin_myyminen.pdf) names the Mikonkatu grill. [Katja Pyykkö, Helsinki City Museum G187203, 14 August 2025](https://www.finna.fi/Record/hkm.3c7ab2a4-ce60-4887-9af9-78207a701a8c) shows the shut counter, fluted buff walls, rounded red fascia, metal shelf and exhaust. April 2026 imagery confirms the roof beside the trees. The December register and OSM still agree on location. Opening hours and current trading status are unverified. Ground 1.90, baked base 1.88, former top 5.68, new roof 5.06 and vent 5.64. The approximately 4.4 × 6 m envelope covers the projecting canopy. The narrower body leaves part of the existing mask under the counter. Rear and north elevations are inferred. Original shutter illustrations and menu categories are decorative. No brand artwork or photograph is embedded.
* **Public toilet** b832741, Käymälä at (−73.505, −202.45), matches the small roof among the trees on the inbound right. Ground 2.285, base 2.23, old top 6.03, new top 5.07. The register gives the 2.1 × 3.9 m plan. Rounded corners, enamel finish, doors and lettering are interpretations. The two tiny east pavement kiosks b832731 and b832754 have no clear independent roofs in the April view. Seasonal use is possible. Leave them pending newer ground evidence.
* **Mikonkatu** has a narrow roof at (−67.9, −138), ground 1.929, matching [way 1085747753](https://www.openstreetmap.org/way/1085747753) and the museum photo background. Keep this shelter unnumbered. OSM node 314765531 still labels the bus bay 15. [HSL's October notice](https://www.hsl.fi/hsl/uutiset/liikennetiedote/2026/10/laajasalo-liittyy-helsingin-kantakaupungin-ratikkaverkkoon---ratikoiden-11-ja-12-liikenne-alkaa-lauantaina-7.-marraskuuta), [English service overview](https://www.hsl.fi/en/hsl/kruunusillat) and December GTFS identify the new tram terminus. H0342 and its existing stop furniture stay with the track renderer. The April image predates the November service.
* **West islands** have nine long pale roofs in three rows. OSM platform ways 1323424909, 1476487695–700 and 1184941504 help distinguish the shelters from vehicles. The shelters array records roof centres separately from boarding nodes, Y 2.109–2.715, roof height 2.588 and sign top 3.31 above each centre. Signs list selected first-stop routes from HSL trips joined to stop_times and stops by ID, including night services at bay 12. These are static route examples. Bays 6 and 9 have no corresponding departures in the cached feed and remain unnumbered. No timetables, new lanes or passenger logic. Glazing, benches, route panel dimensions and colours are approximations. The westernmost loading areas remain sparse.
* **South apron** has a roughly ten metre stone square with a ring and angled bands at (−108.22, −105.23), terrain about 2.17. A thin overlay follows the estimated crossfall with a few centimetres of bias. The 12 + 5 planted containers follow the observed gap and spacing, ground 2.06–2.286. Shape, foliage and seasonal presence are uncertain. Registered lights including n1691951496, n1691951514 and n1691951559, racks and wooden seats already have compiled props. No duplicate lamps or inferred flag displays. The generic lamps look short compared with the long shadows on the ortho. New furniture is visual only, so pedestrians can intersect it. The square still lacks busy bus movements and the grill has a narrow strip of green terrain under the eaves.

## Sources and access

Observed locally on 2026-12-13. See [municipal inventory](helsinki-sources.md), [aerial acquisition](aerial.md) and [HSL](hsl.md). © City of Helsinki, Urban Environment Division, City Survey Services and registers via Helsinki Region Infoshare, CC BY 4.0. © HSL 2026-12-12, CC BY 4.0. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Used for identification, selection, local coordinate conversion and simplification. Museum photograph CC BY 4.0 and city orthophotos are local observation aids only. No failed asset downloads.

SHA-256 of local inputs

- Municipal WFS buildings 0466843af90eb50eef039de589df95b998b363707c0e605e6bc36ccfb21479f4
- Helsinki.osm.pbf 46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09
- hsl.zip e725e9436bfc63df5a8569547e3b11f1f9e74d56e30d052440d10a847cf14ac7
- Finna Cover/Show large index 0 8afaba1d5dd7f5f963025134810687ec3a87fd924ccf43b99aae2e6c86b24300

City [WMS](https://kartta.hel.fi/ws/geoserver/avoindata/wms) GetMap 1.1.1, avoindata:Ortoilmakuva_2026_5cm, EPSG:3879 JPEG, April 14–17. Additional observation windows in easting/northing order

| Bounding box | Pixels | SHA-256 |
| --- | --- | --- |
| 25496920,6673115,25496980,6673215 | 900×1500 | 8d72ebd683b707a02128fd6edae4270712a42a142350326d89fadae2ab72f87f |
| 25496805,6673110,25496865,6673220 | 600×1100 | e9e21e5ddc29d0303fe58bfa8526bd2ba19c90ee5091dc606b1a6005905f63b2 |
| 25496865,6673085,25496920,6673115 | 880×480 | eb0b4167178c00d715d4b750e7ce4675d9891b27c8479987ed936c285217507e |

## Repeatable visual check

Local scratch harness .local/tori/render.py, PYTHONPATH=qa, argument before or final. Uses makeStage on the Helsinki worktree, Chromium Metal 1280×800, quality 1, shadows, summer clouds at 17:32, five steps of 1/24 s per view. This is a fixed-step visual test. No throughput claim. Default driver FOV 66, 12-0 at first and first + 242 m, 12-1 at last − 65 m. Free cameras in XYZ with target and vertical FOV

| View | Eye | Target | FOV |
| --- | --- | --- | --- |
| Platform | −51,3.98,−149 | −68,3.6,−129 | 54 |
| Counter | −61,3.6,−122 | −68,3.45,−128 | 45 |
| Bird | −29,66,−96 | −113,1,−152 | 58 |
| West | −144,4,−117 | −152,4,−145 | 60 |
| Bay | −145,4.2,−154 | −151,4.4,−164 | 54 |
| Apron | −96,14,−87 | −108,2,−103 | 57 |

The red eaves and lower shutter line replace the flat brown face from the cab. The tree partly hides the flue. The inbound white block becomes a lower WC. The stone inlay reads best overhead. Three meshes, 13,019 triangles, one generated 1024² atlas. Measured renderer calls from 312 to 316 at departure and 339 to 343 on return with shadows. Position, normal, colour and UV buffers were finite and disposal cleared the group.
