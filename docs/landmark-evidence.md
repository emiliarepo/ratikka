# Landmark evidence

Use this when you change a landmark that already exists, to see what the model is based on and what is a guess. The rules and the backlog are in [landmarks](landmarks.md).

Heights are N2000 metres and coordinates local metres from EPSG:3879 (25497000, 6673000), x east and z south. Building numbers `b…` are Helsinki registry IDs, `w…`, `n…` and `r…` are OpenStreetMap ways, nodes and relations, © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). Shared input files and their hashes are in [surveys](surveys.md#shared-input-hashes). Photographs guided original geometry and are not in the repository.

## Helsinki Central station

- Helsingin kaupunki, Kaupunkimittauspalvelut, [Helsinki 3D textured LoD2 buildings](https://kartta.hel.fi/3d/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). RATU 324, BID_f611438e-70a7-4e59-8c50-41b90a0bd90d, Kaivokatu 1.
- [Municipal tile](https://kartta.hel.fi/3d/datasource-data/e5e7158a-52df-45a1-9be0-1be8f2828abd/18/149234/75875.glb) SHA-256 `35160d12a7a2e4746184266154d42f04e3c53b8c3ce8f405c4a7eb50bcddbf09`.
- Extracted 324.glb SHA-256 `7722de971983a2e39610ce232be74238ed028f8da37017a9a1706a6473db46e5`. N2000 spans 1.54–52.00 m including buried skirts.
- The [station history](https://paarautatieasema.fi/info/historia) gives a three-metre dial and hands of 1.19 and 1.50 m. The [station's west wing plans and photographs](https://paarautatieasema.fi/dataflow/paarautatieasema/files/media/paarautatieasemantoimistotilat_lansisiipi_2ja3kerros_572.pdf) on pages 5, 7, 12–16 and 18 and [Asema ja Elielinaukio](https://www.schnitzler.fi/schnitzler/wp-content/uploads/2020/08/asema-ja-elielinaukio-yhs_pieni.pdf) on pages 55 and 59 informed the portico, attic windows and curved parapet. [Betoni's Grand Central photographs and drawings](https://betoni.com/blog/referenssi/scandic-grand-central-helsinki/) include the [north elevation](https://betoni.com/wp-content/uploads/2022/09/Scandic-Grand-Central-Helsinki_11-940x359-1.jpg) and semicircular courtyard plan.
- Further visual checks used the [south portal](https://commons.wikimedia.org/wiki/File:Helsingin_p%C3%A4%C3%A4rautatieaseman_p%C3%A4%C3%A4sis%C3%A4%C3%A4nk%C3%A4ynti.jpg), [lantern bearers](https://commons.wikimedia.org/wiki/File:14-08-12-helsinki-RalfR-N3S_0429a-059.jpg), [tower](https://commons.wikimedia.org/wiki/File:Estaci%C3%B3n_central_de_FF.CC._de_Helsinki,_Finlandia,_2012-08-14,_DD_01.JPG), [1911 administration building](https://commons.wikimedia.org/wiki/File:Helsingin_rautatieaseman_hallintorakennus_1911.jpg) and [platform view](https://commons.wikimedia.org/wiki/File:Helsinki_Central_Station_2018.jpg). All photographs and drawings served as visual references only.
- Positions and aims are game east, N2000 height and south, in metres.
- Two-way camera sweeps along Kaivokatu with simulation increments of 1/15 and 1/60 s measured 1.1–1.5 ms median and 1.7–4.8 ms p95 per isolated render across four runs.
- Remaining visual limits include simplified courtyard roofs, inferred hotel bays, stylised faces and static reflections.

## Ateneum, Rautatientori

- The [replacement set](../src/town/landmarks/replacements.ts) excludes `b739940` (RATU 401, tile `-1_-1`) at street and skyline distances.
- Helsingin kaupunki, Kaupunkimittauspalvelut, [Helsinki 3D textured LoD2 buildings](https://kartta.hel.fi/3d/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). RATU 401, BID_617da3a9-943e-4292-9a4e-b5c2d46dab25.
- [Municipal tile](https://kartta.hel.fi/3d/datasource-data/e5e7158a-52df-45a1-9be0-1be8f2828abd/18/149235/75878.glb) SHA-256 `3e091b780f3b0ad5c8ed23ca7a2faffa775adfc6db01199cb1e434f750077f14`.
- Local 401.glb SHA-256 `db5a1fa0fd2d5b897f1b030e7e9ae66ec73c88ab151acaa0f7b6006738a09be9`. Survey bounds are E 25496855.145–25496934.777, N 6672989.367–6673044.568, N2000 1.967–30.591 m.
- [Ateneum main facade, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Ateneum_main_facade.jpg), viewed for bay count, ornament, lettering and proportions. Reference JPEG SHA-256 `8a3d308501ddf6896b0b2575c7908cc79da86830b613b31ece89a3534843fb2f`. No photograph, survey mesh or downloaded texture ships in this module.
- The frontage runs approximately 0.046 radians north of east.

## Suomen Kansallisteatteri and the Aleksis Kivi memorial

- The request is to replace the photographic theatre with a distinctive model that reads from Rautatientori, the tram and street level.
- The [replacement set](../src/town/landmarks/replacements.ts) excludes `b740009` from generic drawing.
- Helsingin kaupunki, Kaupunkimittauspalvelut, [Helsinki 3D LoD2 buildings](https://kartta.hel.fi/3d/) and [municipal orthophotography](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Used for measurements and interpretation. Neither imagery nor survey triangles are included.
- [Source tile](https://kartta.hel.fi/3d/datasource-data/e5e7158a-52df-45a1-9be0-1be8f2828abd/18/149235/75874.glb) SHA-256 `886d9074e2e9a5e58123c348537fa1858227b4319ced7af65be21d698519afe9`. [Local extraction](surveys.md#textured-buildings) 310.glb SHA-256 `bd55e78adc625e2f961e1f5cb3a9720c5d22e6d5cd56a1c451605e997d17112a`, BID_4c7b6dbd-b46b-4475-bff0-210cb76b5a42, compiled tile −1_−2. Survey spans EPSG:3879 E 25496860.716–25496903.540, N 6673238.982–6673339.220, N2000 1.848–39.800 m.
- These are rounded survey levels. The memorial centre and approximate slab dimensions were read on the April 2026 orthophoto, tile −1_−2, 0.1875 m per sampled pixel, SHA-256 `2ac33409297f78d9392a377495c34447a0cd4b25552b69aac53a81c678f2538e`.
- [Helsinki City Museum, Jugend walk, stop 7](https://www.hel.fi/hel2/kaumuseo/jugend/jugend_kavely_sa_es.pdf) identifies Onni Tarjanne's 1902 building, granite, soapstone and floral ironwork. [South façade](https://commons.wikimedia.org/wiki/File:Teatro_Nacional_de_Finlandia,_Helsinki,_Finlandia,_2012-08-14,_DD_02.JPG) SHA-256 `9b813da739c8be991bfc8f2e9c6381a31fdb19aa11905792431fa95ee3aa8891` informed the entry arches, stone courses, bays and finials. [Pieni näyttämö](https://commons.wikimedia.org/wiki/File:Pieni_nayttamo.jpg) SHA-256 `1c5eeaa1a41d06a3133dfd92f9068b06ebfbb73b1981daffc157f4ac06232c81` informed the park-facing glass grid and cladding.
- [HAM, Aleksis Kiven muistomerkki](https://www.hamhelsinki.fi/veistos/aleksis-kiven-muistomerkki/) documents Wäinö Aaltonen's 1939 bronze. Yehia Eweis's photograph, SHA-256 `adfbaa01fb8daa916af91c82ca892b557511fab5817f322cfe16a697976f3253`, informed the chair, crossed legs, leaning pose, projecting hand and polished stone. Heights of the casting and plinth are proportional estimates.
- The model regularises the survey outline. The side and service openings, rear cladding, posters, lettering, reliefs and roof seams are interpreted.

## Rautatientori street furniture

- Filtering by RATU would remove unrelated buildings because both values are null.
- Y is N2000 metres. Dimensions above ground are artistic estimates.
- City register Rakennukset_alue_rekisteritiedot source 786836, type Kauppa tai kioski, joins [OSM way 300626401](https://www.openstreetmap.org/way/300626401) at (−68.35, −128.14). The [city sale record](https://www.hel.fi/static/public/hela/Kiinteistolautakunta/Suomi/Paatostiedote/2014/Kv_2014-06-26_Klk_13_Pt/71FC3404-4AA7-46D2-B4C4-C7F7DEFD8604/Rautatientorin_Pystygrilli-kioskin_myyminen.pdf) names the Mikonkatu grill. [Katja Pyykkö, Helsinki City Museum G187203, 14 August 2025](https://www.finna.fi/Record/hkm.3c7ab2a4-ce60-4887-9af9-78207a701a8c) shows the shut counter, fluted buff walls, rounded red fascia, metal shelf and exhaust. The December register and OSM still agree on location. Opening hours and current trading status are unverified. The approximately 4.4 × 6 m envelope covers the projecting canopy. Rear and north elevations are inferred. No brand artwork or photograph is embedded.
- The register gives the 2.1 × 3.9 m plan. Rounded corners, enamel finish, doors and lettering are interpretations.
- **Mikonkatu** has a narrow roof at (−67.9, −138), ground 1.929, matching [way 1085747753](https://www.openstreetmap.org/way/1085747753) and the museum photo background. OSM node 314765531 still labels the bus bay 15. [HSL's October notice](https://www.hsl.fi/hsl/uutiset/liikennetiedote/2026/10/laajasalo-liittyy-helsingin-kantakaupungin-ratikkaverkkoon---ratikoiden-11-ja-12-liikenne-alkaa-lauantaina-7.-marraskuuta), [English service overview](https://www.hsl.fi/en/hsl/kruunusillat) and December GTFS identify the new tram terminus.
- OSM platform ways 1323424909, 1476487695–700 and 1184941504 help distinguish the shelters from vehicles.
- A thin overlay follows the estimated crossfall with a few centimetres of bias. No duplicate lamps or inferred flag displays.
- See [municipal inventory](surveys.md#line-12-municipal-data), [aerial acquisition](surveys.md#orthophotos) and [HSL](surveys.md#hsl-timetable). © City of Helsinki, Urban Environment Division, City Survey Services and registers via Helsinki Region Infoshare, CC BY 4.0. © HSL 2026-12-12, CC BY 4.0. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Museum photograph CC BY 4.0 and city orthophotos are local observation aids only.
- Municipal WFS buildings 0466843af90eb50eef039de589df95b998b363707c0e605e6bc36ccfb21479f4
- Finna Cover/Show large index 0 8afaba1d5dd7f5f963025134810687ec3a87fd924ccf43b99aae2e6c86b24300
- City [WMS](https://kartta.hel.fi/ws/geoserver/avoindata/wms) GetMap 1.1.1, avoindata:Ortoilmakuva_2026_5cm, EPSG:3879 JPEG, April 14–17.

| Bounding box | Pixels | SHA-256 |
| --- | --- | --- |
| 25496920,6673115,25496980,6673215 | 900×1500 | 8d72ebd683b707a02128fd6edae4270712a42a142350326d89fadae2ab72f87f |
| 25496805,6673110,25496865,6673220 | 600×1100 | e9e21e5ddc29d0303fe58bfa8526bd2ba19c90ee5091dc606b1a6005905f63b2 |
| 25496865,6673085,25496920,6673115 | 880×480 | eb0b4167178c00d715d4b750e7ce4675d9891b27c8479987ed936c285217507e |

## Kiasma

- This TypeScript exterior retains the surveyed curved, rising roof and interlocking aluminium volumes.
- Helsinki Building Register id 740121, RATU 323, VTJ 103036757B, Mannerheiminaukio 2. The [public Helsinki 3D tileset](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/tileset.json) model BID_4cdd8999-e30d-4275-9c73-72fede8fc174 measures 3.156–29.219 m N2000 at tile 18 / 149230 / 75875 (GLB SHA-256 `45b9bc2e636434ec99afc96c460a816266ebbf22d011e8191b73dad8d3e69a9f`). City of Helsinki, Urban Environment Division, City Survey Services / Helsinki 3D, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); adapted by selection, simplification through the city compiler, quantization and colouring.
- [The museum's materials guide](https://kiasma.fi/en/architecture/) and [Steven Holl Architects' photographs](https://www.stevenholl.com/project/kiasma-museum/) informed the material palette and glazing placement; no photographic textures are used. All overlays stay within 2.4 cm of the surveyed wall; no extensions, new collision solids, changes to terrain or changes to walking or rail data.

## Eduskuntatalo on Arkadianmäki

- Its register polygon includes the two low wings.
- The [Helsinki register and LoD2 inventory](surveys.md#line-12-municipal-data) gives the source conventions and attribution to the City of Helsinki, Urban Measurement Services, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The register record is `Rakennukset_alue_rekisteritiedot.33304`, source ID 739664, RATU 2736, VTJ-PRT 1031902037. The local generic extrusion ended at 36.5 m N2000. Matching the identifiers and outline to [Helsinki 3D tile 15/18653/9484](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/15/18653/9484.glb) identified `BID_31acb401-f0ce-43c6-aed2-167cbed5d05e`.
- The centre of the register frontage is E 25496305.47, N 6673308.17 m in EPSG:3879. Dimensions are in metres and heights are N2000.
- [Parliament's description](https://www.parliament.fi/fi/vieraile-ja-osallistu/eduskuntatalo) identifies Sirén's Kalvola granite façade and stylised Corinthian columns. The [Library of Parliament](https://www.kirjastot.fi/kysy/eduskuntatalon-mannerheimintien-julkisivun-portaikon-portaiden) gives 14 columns, a 4.28 m circumference and 46 steps. The [visitor guide](https://www.eduskunta.fi/fi/vieraile-ja-osallistu/vieraile-eduskunnassa/ohjeita-vierailijoille/sanakartta-eduskuntatalosta) puts entrance A on step 16.
- The three runs follow [lower](https://www.openstreetmap.org/way/1006919263), [middle](https://www.openstreetmap.org/way/1006919255) and [upper](https://www.openstreetmap.org/way/1006919253) stair ways and landing areas 1006957486 and 1006957490. The [front footway](https://www.openstreetmap.org/way/27558094) and [private road](https://www.openstreetmap.org/way/80722636) remain open. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL, via the [BBBike Helsinki extract](https://download.bbbike.org/osm/bbbike/Helsinki/).
- The 24/6 split above the first landing, risers, flight widths, handrails and individual openings are visual estimates. The upper flight ends outside the closed register wall.
- Photo references informed proportions, tone and ornament. The [oblique façade](https://commons.wikimedia.org/wiki/File:Eduskuntatalo_20211025.jpg), [raised front view](https://commons.wikimedia.org/wiki/File:Eduskuntatalo_2_2020-03-23.jpg) and [capitals](https://commons.wikimedia.org/wiki/File:Eduskuntatalon_kapiteelit.jpg) were checked against the geometry.

| Input | SHA-256 |
| --- | --- |
| Kaari Helsinki terrain | `e020c7bc302065ad80a35f1408c74a5c8e86b02756e8dfef6bdaba49a518ed23` |
| Southern city tile −4, −2 | `ec729ffdca7b3b1221f5598cbd6c59121c8ac25142eb09c809175bce960de79a` |
| Oblique façade | `a4509f69477e231152b9ea21a2ee22c41c0dced5ce27d09f431387726ccd1746` |
| Raised front view | `ff9096aa2eb915666f0bf97077e57c90fe4e0775f27d72839f954914642d3b6d` |
| Capital detail | `5595036f814917710e554d634f8a14c38c09ffc8796f4b233b709e016e1cb385` |

## Finlandia Hall from the tram

- A preliminary check of the surveyed paths, building outlines, terrain and approximate tree crowns found sightlines to the upper roof on 4, 10, 1, 1T and 2.
- [Helsinki municipal register and LoD2 data](surveys.md#line-12-municipal-data) © City of Helsinki, Urban Measurement Services, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The record at Mannerheimintie 13e is RATU 3034, VTJ-PRT 1032092665, BID_a1212feb-336e-4d01-a439-dada4d89d759. The low roof is 16.86 m N2000, the northern terrace 18.85, the chamber 20.05 and the folded auditorium ridge 34.68 to 35.60.
- The [Alvar Aalto Foundation’s photographs and elevations](https://www.alvaraalto.fi/en/architecture/finlandia-hall/) informed the fan, bay stair profile and concave congress windows. [Finlandia Hall’s architectural account](https://www.finlandiatalo.fi/en/finlandia-hall/architechture-design/) informed the marble and dark granite palette. Window spacing, stair projections, panel seams, glass and lighting are estimates.

| Local source or fixture | SHA-256 |
| --- | --- |
| Surveyed paths.rc | 5f73f90ba79d7df9bb6042faa726d65e241a628283a5486ebc1cfbccca2cca77 |
| Tile -4_-4 | f13ae42d6a9b7ba72669b9037d530c50155429d9e08a55695da4117e52ce0be8 |
| Tile -4_-3 | 5fd13488bba441834cab126af179235382c6a978f0c9b63b258f9d7ade7d492a |

## National Museum of Finland from Mannerheimintie

- [Helsinki register and LoD2 survey](surveys.md#line-12-municipal-data) © City of Helsinki, Urban Measurement Services, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Mannerheimintie 34, RATU 2861, VTJ-PRT 103199797P, BID_c2f9176b-976c-44b6-9e04-e5ed18ae0123. Base 9.96, street ridge 33.42, tower shoulder 53.52, belfry roof 57.4 and peak 68.22 are N2000 metres. The new pitched spans and tower use surveyed sections.
- [Entrance photograph](https://commons.wikimedia.org/wiki/File:Kansallismuseo_Helsinki.jpg) and [street view photograph](https://bajolaluzdelaaurora.art.blog/2022/03/14/museo-nacional-de-finlandia/) informed the ashlar courses, gables, contrasting brick stages, copper edging, paired openings and oriel. No source mesh or photograph ships. [Museovirasto](https://www.museovirasto.fi/fi/ajankohtaista/museoviraston-paatoimipaikka-siirtyy-kansallismuseon-kiinteistoon) reports renovation completed in August 2026. [Senate Properties](https://www.senaatti.fi/hankkeet/kansallismuseon-peruskorjaus-ja-laajennus/) describes public reopening in spring 2027.

## Elielinaukio 5

- Elevations are N2000 metres.
- [Elielinaukio 5](https://elielinaukio5.fi/) shows the glass frontage, paired window panes, bronze canopy and roof lettering. The lamp rhythm, café furniture, interior lighting, flags and blinds are artistic interpretations.
- [NCC project record](https://www.ncc.fi/projektit/elielinaukio-5-helsinki/) and the [site history](https://www.schnitzler.fi/schnitzler/wp-content/uploads/2020/08/asema-ja-elielinaukio-yhs_pieni.pdf#page=8) describe the block over the western platforms. The [permit register](https://paatokset.hel.fi/sites/default/files/pdf-minutes/34-LLUPTK_07.10.-11.10.pdf#page=10) links the two street addresses. The older photographic survey contains branding that has since changed.
- Helsinki City Survey Services [3D building layer](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=457), RATU 47206, city ID b739969. No projected image, photography or other third-party artwork ships in this model.
- The exact column footprint, soffit profile and sill positions are estimates.

## Elielinaukio bus terminal

- [The Finnish environmental history of Asema-aukio and Elielinaukio](https://www.schnitzler.fi/schnitzler/wp-content/uploads/2020/08/asema-ja-elielinaukio-yhs_pieni.pdf#page=53) credits Juhani Pallasmaa and dates the long canopy to 2003. The [view towards Elielinaukio 5](https://elielinaukio5.fi/wp-content/uploads/2026/03/elielinaukio-footer.jpg) shows paired posts, stays, a hanging clock, directory and flags on the boarding side.
- The [City of Helsinki aerial](https://kartta.hel.fi/ws/geoserver/avoindata/wms) layer Ortoilmakuva_2026_5cm and municipal street polygons s112830, s57848 and s57847 show the island between the two combs of bays. © Helsingin kaupunki, kaupunkimittauspalvelut. The local 1536 px survey covers EPSG:3879 east 25496545–25496877 and north 6673144–6673476. The 71.5 × 6.2 m model stops outside RATU 327. East curb trim follows the 6.7 m tooth spacing using N2000 samples from the city tiles.
- The [HSL interchange map](https://www.hsl.fi/sites/default/files/uploads/helsinki_1730x1180_10122019.pdf) gives historical numbering. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), nodes 302573164 through 302561539 by bay order and 8916260430, support the 21–29 sequence, benches and separate bay 30.
- [HSL open GTFS](https://infopalvelut.storage.hsldev.com/gtfs/hsl.zip), December 2026 local snapshot.
- Station south aerial `dfa6e6ba92b695ea50f1d86ee91c9b6e9b61aac975118b9a0b3db2d14e12533b`
- The roof height, stays, 0.8 m clock, furniture count and spacing are estimates. The curb tips approximate rounded granite with straight segments.

## Kampin keskus

- The registry gives RATU 47550, VTJ-PRT 103055979D, Urho Kekkosen katu 3, WFS 33260. The [centre's visitor address](https://www.kamppihelsinki.fi/en/arrival) is Urho Kekkosen katu 1.
- The [City of Helsinki survey](surveys.md#line-12-municipal-data) and untextured 3D tiles are from Helsinki Urban Measurement Services, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Here two separate 3D objects share the same register identifiers.
- [Tile 15/18653/9484](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/15/18653/9484.glb), BID_efc2530d-167d-4b77-bf51-94a81e49169b, covers the square. The main gallery, upper roof and tower reach 38.1, 44.4 and 50.2 m N2000.
- [Tile 15/18653/9485](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/15/18653/9485.glb), BID_ea5a57c8-714e-40ce-a560-6df574c06616, covers the shops, flats and offices to the west.
- [Archinfo's gallery and aerial view](https://www.finnisharchitecture.fi/projects/kamppi-shopping-centre-and-public-transport-terminal) informed the stepped blocks, balcony rhythm and long steel canopy. Compared the [tram curve](https://commons.wikimedia.org/wiki/File:Streetcar_curve_by_Kamppi_mall_(43696150525).jpg), [brick offices](https://commons.wikimedia.org/wiki/File:Urho_Kekkosen_katu.jpg), [square façade](https://commons.wikimedia.org/wiki/File:Diagonal_view_of_Narinkkatori_with_Kamppi_Center_on_a_sunny_afternoon_in_May_2024.jpg) and [night doors](https://commons.wikimedia.org/wiki/File:Entrance_to_Kamppi_Center_on_an_evening_in_February_2025.jpg). The image search was rate limited and thumbnail requests failed with HTTP 403. No photographic or advertising assets ship.

| Input | SHA-256 |
| --- | --- |
| Helsinki LoD2 15/18653/9485 | `03416d96486ef8fd300cadc0e116964e2b95a7d1f5ef7fdd0ba0823017c39aa1` |
| Local network legs paths.rc | `5f73f90ba79d7df9bb6042faa726d65e241a628283a5486ebc1cfbccca2cca77` |
| Local city −4/0 | `578bdd62a1b8fd95dbc448435732d4ba143c79cb238a8c89446fcfef31178ed1` |
| Local city −4/−1 | `ace0011308d774644a41c9dec3095e3ea63cd4c1978d1575976300df8d2e7f22` |
| Local city −5/0 | `8cf95d805b01cb02c682b442e2c0764e699b636db2f781747cad3b6d0c604206` |

## Stockmann, Helsinki centre

- City of Helsinki, [3D city model](https://kartta.hel.fi/3d/) and [municipal acquisition notes](surveys.md#line-12-municipal-data), and HSL [service shapes](surveys.md#hsl-timetable), CC BY 4.0. The municipal building register identifies Mannerheimintie 1, RATU 312, VTJ 1030367460, BID_7f0175c2-6ea2-4ae0-95e8-98151cb612f3, 1930. The adjoining southern wing b881414, RATU 313, keeps its own shell.
- [Survey offsets](../src/town/landmarks/stocka/site.ts) are metres east and north from EPSG:3879 (25496700, 6672800). The game uses x = E − 25497000, z = 6673000 − N and y = N2000. Pavement heights follow the compiled terrain at the street edge, approximately 4.4–7.0 m.
- [Yle, meeting clock](https://yle.fi/a/74-20074736) and [the store's lit canopy](https://www.lindexgroup.com/en/2025/11/25/stockmann-joins-the-un-orange-days-campaign/) informed the suspended case, grille and bronze drums.
- [Yle, façade](https://yle.fi/a/3-12043017/64-3-63978), [Jürgen Reichmann, Mannerheimintie](https://www.juergen-reichmann.de/europa/finnland/helsinki/) and [MTV, entrance](https://www.mtvuutiset.fi/artikkeli/stockmannin-maankuulu-kello-havisi-katukuvasta-tassa-syy/8879388) informed the glazing, copper folds, vertical lights, canopy proportion and upper bays.
- [Stockmann](https://www.stockmann.com/kategoria/joulu?tag=6tile) and the [Helsinki event listing](https://www.stadissa.fi/tapahtumat/102658/stockmannin-jouluikkuna-avautuu) place the window on Aleksanterinkatu at Keskuskatu. The real display's precise span is an estimate.

## Kivitalo

- The allowlist in `survey.js` uses City of Helsinki building register RATU IDs, construction year, façade class, building type and local outward bearings. The compiler supplies local LoD2 triangles, elevation, stable ID, photo-informed swatches where available and streetfront anchors. No independent street photography was acquired. The shop displays, glazing, mouldings, oriels and small gables are original interpretations. Exact ornament and tenants are unverified.
- Station survey buildings and residential districts are outside the allowlist.

## Ground north of Helsingin yliopisto

- Inputs are the existing Helsinki terrain and LoD2 cache, the national DEM blend and OSM ways. Heights are N2000 and local positions are east and south of EPSG:3879 (25497000, 6673000). Profiles, cladding, railing and canopy dimensions are estimates. The exit has a dark closed portal, the glass is opaque, and the court approximates the short mapped step run with a continuous slope.

## Vuorikatu stairs and the university Metro entrance

- [Kaupunkiliikenne station directory](https://kaupunkiliikenne.fi/liikennointi/metrolla/metroasemat/) gives Vuorikatu 12. [Helsinki city history](https://historia.hel.fi/fi/alueet/etelainen/kluuvi-hetteikosta-liikekeskustaksi) describes the change from street ramp to station and pedestrian passage.
- [Street photograph](https://www.tasma.fi/hs-fs/hubfs/800%20x%20533%20px/metro-kaisaniemi-%281%29.jpg?height=534&name=metro-kaisaniemi-%281%29.jpg&width=800), [door detail](https://cdn.storage-cdn.top/dolceamore/images/k-supermarket-kaisan.jpg) and [Mika Huisman's library photograph](https://www.finnisharchitecture.fi/uploads/fa/_1280x1262_crop_center-center_82_line/01-Kaisa-House-Image-by-Mika-Huisman.jpg) inform the stairs, rose granite, louvres, library arches and glazed upper facade. The older photos show a pyramid. [Yle reported its planned removal in 2018](https://yle.fi/a/3-10198222). Helsinki's April 14–17, 2026 [orthophoto](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi), tile 0_-1, shows open paving there, two stair flights around a dark central recess and a mid-flight landing.
- Node [4435014124](https://www.openstreetmap.org/node/4435014124) at E 25497087.158 N 6673160.265 (EPSG:3879) sets the threshold axis. Ways [19781805](https://www.openstreetmap.org/way/19781805) and [33187351](https://www.openstreetmap.org/way/33187351) run uphill from local (83.294, −160.000) to (83.642, −151.365) and (91.926, −160.595) to (92.130, −151.748).
- The fitted 6.34 to 10.26 m rise, 24 treads, 1 m landing, recessed doors, kiosk finish, M position, lighting, window grid and roof details are design estimates.

| Source under .local/sources | SHA-256 |
| --- | --- |
| aerial/tiles/0_-1.jpg | d0cabbc5a1d9df863db5dbdc8cbded175817ac1621b0a7d256b2fcb1ec4d4f6d |
| helsinki/raw/terrain.tif | d0701f2a403dfdf682c7f95449fe8101afb71c456e3e89a41073474ac9aeed4f |

- Verify kiosk use, sign dimensions, roof profile and the top pedestrian street against recent street-level photos.

## Helsingin tuomiokirkko

- No photograph, external model, image texture or runtime request is used.
- The municipal pavement survey starts around v=53.34 west and 53.91 east.
- Credit City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [acquisition and conversion](surveys.md#line-12-municipal-data) and [city data terms](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/avoimet-paikkatiedot).
- Y uses N2000 metres.

| Structure | City ID and RATU | Local fitted plan in metres | Municipal LoD2 elevations, N2000 m |
| --- | --- | --- | --- |
| Church | b740432 / 211 | Greek cross, about 57.8 × 57.8, arms 23 wide, corners at ±16.5 | minimum 9.932, eaves 34.9–35.0, shoulder 37.5, gable 38.8–39.0, upper mass 42.8–46.4, corner roof cluster 50.3–51.8, dome spring 63.8, top 72.040 |
| West bell pavilion | b765817 / 212 | centre −60.78,45.71, width 9.62, depth 15.36 | base 10.055, eaves 30.2–30.5, ridge 32.511 |
| East chapel | b766658 / 213 | centre 60.39,46.34, width 9.22, depth 15.47 | base 8.602, eaves 30.4–30.7, ridge 32.491 |

- The [cathedral parish history](https://www.helsingintuomiokirkko.fi/en/index/historyofthecathedral/thechurchtowers.html) identifies the Greek cross, Corinthian groups of six, twelve zinc apostles, Lohrmann corner towers and paired pavilions. The [Helsinki parishes guide](https://helsinginseurakunnat.fi/en/uutiset/thefivemostuniquechurchesinhelsinkistrengthcutfromrockcalmnessradiatingfromwoodandlightfromabeacon) counts 46 treads plus the landing. That tip height, the 8.09 m dome radius, cornice profiles, star shapes, reliefs, glazing, figure poses, static clock hands and colours are interpretations.
- [Parish elevation](https://helsingintuomiokirkko.fi/material/images/9JbEHa651/mpi_1888.jpg), [front detail](https://commons.wikimedia.org/wiki/File:Plaza_del_Senado_y_Catedral_(Helsinki)_01.jpg), [oblique view of the pavilions and retaining walls](https://commons.wikimedia.org/wiki/File:Senate_Square_-_panoramio_(1).jpg) and [upper landing](https://commons.wikimedia.org/wiki/File:View_from_Helsinki_Cathedral_over_the_Senate_Square.jpg) were visual checks only.
- With a prepared city, run `node qa/tuomiokirkko.mjs`.
- Only the poses come from the separate ten-direction paths fixture, SHA-256 `d15d3b673a3c11e2a896827374101722d920b8e56e9e5fe1a283e57a9a39d870`.
- The west side still has a steep bank where the survey climbs Unioninkatu.

## Vanha kauppahalli

- City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Local x increases east, z south and y is N2000.
- Replace **b741324**, RATU 410, VTJ 103055951H, WFS `Rakennukset_alue_rekisteritiedot.78361`, GML `BID_f8a12f9d-1e52-44ac-8af4-1228fd42758b`. The register gives 1890 and the pediment visibly reads 1889.
- Finials and the small towers above the ridge are photo estimates, with tips at 17.22 m.
- The dark vertical slats and low metal cap at 3.64 m N2000 follow the quay photographs.
- OSM w123814071 agrees in general plan but differs by up to 2.11 m around the quay entrance. The register and feature IDs remain available for picking.
- The upper course falls from 1.932 to 1.870 m, estimated from nearby dry terrain.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, [BBBike Helsinki extract](https://download.bbbike.org/osm/bbbike/Helsinki/), 13 December UTC. Two larger north flower tubs and two south pots are estimated from photographs. No market crowd or unverified stalls are added.
- Line 2 uses [matched HSL and OSM routes](rails.md), © HSL 2026-12-12, CC BY 4.0, and the [directed circuit](service.md) with [southern profiles](terrain.md). The copied RC surroundings also include the National Land Survey of Finland terrain blend credited in the ground inventory.
- No photo data, downloaded imagery or photo textures are included in the game. Wikimedia Commons views show the [north front and date](https://commons.wikimedia.org/wiki/File:Vanha_kauppahalli_Helsinki_2022-09-18_01.jpg), [quay entrance](https://commons.wikimedia.org/wiki/File:Vanha_kauppahalli_Helsinki_2022-09-18_02.jpg), [south front](https://commons.wikimedia.org/wiki/File:Vanha_kauppahalli_Helsinki_2022-09-18_03.jpg), [west portal, brick pattern and gantry](https://commons.wikimedia.org/wiki/File:Vanha_kauppahalli_Helsinki_2022-09-18_04.jpg), [roof from across the basin](https://commons.wikimedia.org/wiki/File:Vanha_Kauppahalli_Helsinki_2022-09-16_02.jpg), [night lighting](https://commons.wikimedia.org/wiki/File:Vanha_kauppahalli_Helsinki_at_night_2022-09-18_02.jpg) and [tram approach](https://commons.wikimedia.org/wiki/File:Helsinky-_Espoo%2C_%C5%A0koda_ForCity_Smart_Artic_MLNRV3.jpg). Image search returned HTTP 429 and several original-size downloads failed.

## Olympiaterminaali at the 2/3 handoff

- When the drawing leaves the active view, the obstacle checks continue to work.
- Coordinates are EPSG:3879 and heights are N2000 metres. [Site axes](../src/town/landmarks/olympia/site.ts) start at E 25497675.664, N 6672009.572 on [OSM station 327321393](https://www.openstreetmap.org/way/327321393). The long axis follows the southeast façade direction, perpendicular to the way's first 25.411 east, 18.735 north segment. The way marks the station on layer 1. The building outline instead follows Helsinki registry ratu 1794, source 740267, permanent ID 1031327297, Olympiaranta 1.
- [Ark-byroo, Olympialaituri survey, 30 September 2021](https://www.hel.fi/static/ksv/2023_kaava/4428_4_RHS_Olympialaituri.pdf#page=92), printed pages 90–93, photos 1–8. SHA-256 `49cc223d109197632cac5dce49503076e1fdcf4ecbb3af2c378b036df3c93821`.
- [Port of Helsinki entrance photo](https://www.portofhelsinki.fi/wp-content/uploads/2023/11/The-Olympia-1920x600.jpg) for the lit OLYMPIA and stacked Finnish and Swedish words, round underside lamps, posts and parking plaques. SHA-256 `dd2b33a4235bb8f765571c8eb1adc65c1d5c6586079a146761fb7899ac65b8b5`. The [passenger terminal](https://www.portofhelsinki.fi/en/passengers/passenger-terminals/olympia-terminal/) and [Bistro O](https://www.portofhelsinki.fi/en/passengers/passenger-terminals/olympia-terminal/food-and-drinks-olympia-terminal/) pages identify the services.
- [Helsinki permit LP-091-2024-06126, §2093](https://paatokset.hel.fi/sites/default/files/pdf-minutes/41-lluptk_25.11_29.11-.pdf) replaces the illuminated Port of Helsinki signs on the **two ends of M1**. SHA-256 `b693647cbdbf2587bd335cfdc99e9e6f33d1638a8d8cf70f9b14b0a3ce4e965d`. The exact installed colour, lettering and commercial plaques are approximated with plain text.
- [City 2026 orthophoto, 240 m inspection window](https://kartta.hel.fi/ws/geoserver/avoindata/wms?service=WMS&request=GetMap&version=1.1.1&styles=&layers=avoindata%3AOrtoilmakuva_2026_5cm&srs=EPSG%3A3879&bbox=25497540%2C6671890%2C25497780%2C6672130&width=1920&height=1920&format=image%2Fjpeg) for the solar panels, terrace, covered route to the neighbouring building and curved tip at the crossing. SHA-256 `f9dffe943f68812ad446893928430b52df0cf935fdda2ec69bdfd10f29499e37`. Widths, lamp locations, paving pattern and support spacing are artistic estimates.
- The etelä Helsinki and OSM manifest SHA-256 values were `b974530564078c1c37663a6507cf3fb62bc4da6d8d15c0cda9e0c607265fc3fe` and `0d792124ce10fb39310bf9cabc50020f40197356e04c95e5ae17eac3169afad7`.

## Eiran sairaala, Laivurinkatu 29

- The photograph shows a passage and the measured terrain continues beneath it. The aperture and arch profile are inferred.
- EPSG:3879 local metres use x = E − 25497000, z = 6673000 − N, y in N2000. Registry RATU 1578, VTJ 103113184R, BID_1f24248f-9907-4b5e-8412-534be8450c5a, survey centre (−235.887, 1340.656). The approximate supplied position matches H0442 on 3-0 at (−246.435, 1247.743).
- [City of Helsinki open geodata](https://kartta.hel.fi/ws/geoserver/avoindata/) and [Helsinki 3D](https://kartta.hel.fi/3d/), Helsingin kaupunki, Kaupunkimittauspalvelut, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The [HSL open data](https://www.hsl.fi/en/hsl/open-data) route cache supplies the two QA paths.
- [Archinfo, Eira Hospital](https://www.finnisharchitecture.fi/projects/eira-hospital). Photographs 1–4 informed the elevations, roof breaks, courtyard stair tower, porch and column carving. [Eira Hospital history](https://www.eiransairaala.fi/en/about-eira/history-of-eira) confirms Lars Sonck and the 1905 corner building.
- [Eira Hospital arrival instructions](https://www.eiransairaala.fi/fi/asiointi/ajan-varaaminen-ja-asiointi). The Laivurinkatu 29 entrance photograph informed the arched door, steps, railings and inlaid lettering. No photograph, branding asset or texture is included.

| Input | SHA-256 |
| --- | --- |
| Archinfo 1, 1280 px | `68f816024c103e76a6f88ec08be5d2725da0698b0162db22bbf3e67dbff4e543` |
| Archinfo 2, 1280 px | `a0b8c03fc2ce77f5a00c58fb3fa704d8b0e081e9c2178dd1b9692ea2b868a57d` |
| Archinfo 3, 1280 px | `5e2d052f88074ce752432961b3dee5bba28e563bc63edc56a36b1e8b0cccca16` |
| Archinfo 4, 640 px | `c5a4ebc64fd7e712c24954a2bf0eb8c4d4ec35299dcbd401dd5b5fe03b68f50d` |
| Hospital entrance photograph | `36472bf3a9de8dcb11d5d7fa7f9aae085b054ce15197de4241c91c7d41c8f45a` |

- The Node tests do not sample the packed terrain.
- The local track elevation uses a smoothed DEM estimate.

## Länsiterminaali 2

- [Helsinki’s building register and 3D model](surveys.md#line-12-municipal-data), City of Helsinki, CC BY 4.0, supply the plan and roof controls. The 2016 register entry at Tyynenmerenkatu 14 is `b794282`, RATU 63967, VTJ 103542276D, `BID_262dca78-f8e5-4d82-9b2f-4efb11b467fc`.
- Heights are N2000 metres.
- [Tuomas Silvennoinen’s plans, section and photographs in Betoni 3/2017, pp. 10–19](https://betoni.com/wp-content/uploads/2017/10/BET1703_10-19.pdf) and the [architectural project record](https://www.finnisharchitecture.fi/projects/west-terminal-ii) informed the overhang, curved haunch, silver seams, gills and night lighting. The [tram approach](https://commons.wikimedia.org/wiki/File:Tyynenmerenkatu%2C_West_Terminal_2_in_Helsinki%2C_Finland%2C_2019.jpg), [summer glazing](https://commons.wikimedia.org/wiki/File:L%C3%A4nsiterminaali_T2_in_J%C3%A4tk%C3%A4saari%2C_Helsinki%2C_Finland%2C_2022_June.jpg), [entrance lettering](https://commons.wikimedia.org/wiki/File:Entrance_to_L%C3%A4nsiterminaali_2.jpg), [winter taxi rank](https://commons.wikimedia.org/wiki/File:West_terminal_2%2C_Helsinki%2C_20250204_-_03.jpg) and [seaward face](https://commons.wikimedia.org/wiki/File:Ferry_terminal_T2_in_Helsinki%2C_Finland%3B_2022_June_%2802%29.jpg) were visual references. Commons thumbnails returned HTTP 403. The 12.5 m canopy projection, glass rake, trestle spacing, leg and lift footprints, façade colours and lighting are estimates.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

| Cached input | Digest |
| --- | --- |
| Betoni, original PDF | `fd61eee49bb618218259eda31697ec7514977cf1a3305e850519ff1d06ddf1d2` |
| Tram approach | `d39f378fea9fe77b83e3a4fed873b0a763cb58e0cfeac64ef8c6b17a91971cf7` |
| Summer glazing | `bd60aab6de7a84c733f37d80e2446263d6ba9065780e75e8510bce38670aaa5a` |
| Entrance lettering | `7fa72f936407e805731de3ff0e9809d07fde319afac23261ed021d389b7f5081` |
| Winter taxi rank | `1f0f40b9b3c520ebd79e3234d26211e1f44d7c07eaedd64fdb8efe9f6d4ac813` |
| Seaward face | `0fed42fbb97304e7ed8d1dc1088e49c2ade7b7ac7de29db4e01351bc364c7f7a` |

| Stop | Directed solves | Approximate centre (x,z) | Cab sightline |
| --- | --- | --- | --- |
| H0238 | 7-1, 1T-1, 9-0, 5T-0 | (−1671.61, 2107.53) | Towards the glass entrance |
| H0239 | 9-1, 5T-1, 7-0, 1T-0 | (−1655.34, 2083.56) | Away after the loop |

- Repeat the other views at 1280 × 760 in local (u, N2000 height, v), clear summer at 15 h unless indicated.

## Hakaniemen kauppahalli and Hakaniementori

- Credit City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The inspected tile `1_-6.rc` has SHA-256 `269d1ce03c7c60e39b850736d3220fc0a4be7b3ef02b247ab189ecce843e4631`.
- Hämeentie 1a is register source 741097, RATU 2062, VTJ 1031710103, GML `BID_71a14f1b-7765-4597-ba33-df852ca317da`. The mesh spans +2.384 to +16.861 m N2000. The model straightens small offsets, retains the curved wing's principal vertices and interprets the roof breaks at roughly +9.3, +12.8, +15.2 and +16.86 m.
- The [renovation architects' photographs and floor plans](https://www.a-konsultit.fi/projektit/hakaniemen-kauppahallin-peruskorjaus/) informed the arches, portal masses, cornices and narrow upper lights. The [hall's own site](https://hakaniemenkauppahalli.fi/) shows the yellow name and two smaller lines of roof lettering. Their scale, repetition, sash spacing, colour, roof plant and night illumination are interpretations.
- [Helsingin torit](https://helsingintorit.fi/torit/) lists produce and market tents and gives ordinary hours of 06.30–15.00 Monday through Saturday.
- These are estimated grades. The approximate upper-storey rhythm and simplified courtyard still need a walking review at each entrance.

## Hakaniementori: entrance C and the market aisle

- Helsinki register feature 761168 (WFS 48801, RATU 2063, VTJ 1031710114, GML BID_7edbf938-a27c-4aa7-b632-71f706e526e4) is Siltasaarenkatu 7, 1982, a concrete structure with a 20-triangle shell, +2.540 to +7.861 m N2000.
- [City of Helsinki survey and registers, Helsinki 3D](surveys.md#line-12-municipal-data), CC BY 4.0.
- [April 14–17, 2026 orthophoto](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi), © Helsingin kaupunki, kaupunkimittauspalvelut. Tile SHA-256 `2b2a0593065fe0f18077117b2554fc1ad31dc3f6d7227913aed33b07de6950b7`.
- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. [Station way 35373174](https://www.openstreetmap.org/way/35373174), construction stairs 18377012 and corridor 300327915 support a station entrance. Only a short bank of loops is interpreted just outside its southeast edge.
- The [December 2021 entrance photograph](https://commons.wikimedia.org/wiki/File:Entrance_to_Hakaniemi_metro_station.jpg) shows dark curtain glass, paired doors, red bilingual fascia, blue C and bins. [Kaupunkiliikenne’s notice and HSL diagram](https://www.sttinfo.fi/tiedote/72363863/hakaniemen-metroaseman-torin-puolen-kulkuyhteys-metron-ja-katutason-valilla-poissa-kaytosta-to-1.10.-alkaen?lang=fi&publisherId=17506758) confirm that C closed on 1 October 2026 for escalator transport. The yellow notices interpret the closure. Actual worksite hoarding was unverified.
- No copied photographs or commercial artwork.
- The original seven checks passed with tile SHA-256 `873e2cc7f79ac259bf0149f199509b299b7d50a2754f24039b4c6a2d0d5c505e`.

## Ympyrätalo, Siltasaarenkatu 18

- City of Helsinki building register and 3D city model, via the [municipal ingestion](surveys.md#line-12-municipal-data) and [RC compiler](city.md). The local normalized record has source ID 792319, RATU 2078, VTJ 1031519121, GML `BID_49877441-38b6-45b3-8cba-2af05b3c8051`, completion year 1968, ten registered floors and measured height 31.9 m.
- Least-squares circles through each 48-vertex register contour give outer radius 38.200 m, inner radius 20.881 m and central disk radius 15.065 m.
- Decoding the packed LoD2 triangles gives only three Y values, +28.38, +31.28 and +35.33 m N2000. The 31.9 m register height implies a +3.43 m foot, consistent with the southern pavement.
- Local SHA-256 for `0_-7.rc` is `af02cbe8e903b0676e4206309521c16090a0916d62a9d6a8ff6806ab7a4bd4b8`. The adjoining `1_-7.rc` is `586066d3d49bff191c0131accc51c3425789c7a89e8a5f946b9f37f71bdcd824`.
- [Archinfo's English description](https://www.finnisharchitecture.fi/projects/circle-house) identifies Kaija and Heikki Siren, copper cladding, ribbon glazing and the 2004 refurbishment. [Antilooppi's Finnish property gallery](https://antilooppi.fi/kiinteistot/ympyratalo/) shows the current mottled copper panels, round ribbed supports, timber soffit and orange awnings. [JIP's street photograph](https://commons.wikimedia.org/wiki/File:Ympyr%C3%A4talo.jpg) gives the setback rhythm and the broad square-facing passage. No photos, logos, commercial fonts or tenant artwork ship with the module.
- The 144 bays, seven office ribbons, 10.68 m soffit level, upper radii of 35.32 and 32.68 m, opening angles, column grid, central drum and shop layouts are visual estimates. The rear passage is inferred.

## Two façades on Hämeentie

- The [Helsinki municipal inventory](surveys.md#line-12-municipal-data) documents the underlying City of Helsinki 3D and building register data, CC BY 4.0. Coordinates are local metres, E − 25497000 and 6673000 − N in EPSG:3879, with N2000 heights.
- `1_-7.rc` • `98e4246646d16d7232897b5e47c916b86ab1e01a0b9aad6fde549f5a0d6c5aac`
- `5_-11.rc` • `735ce8501f0f040a4698c95097cbc129affa86a11a11f2bad3f4f6a8c9e0537d`
- **Arena, Hämeentie 2a and 2b.** RATU 2132 and 2131, b741026 and b742492, 1923 and 1928, seven registered storeys each. The [Helsinki City Theatre venue page and its exterior photograph](https://hkt.fi/venue/arena-nayttamo/) informed the arches, pale stone base, paired top windows, turret roundels and location facing the market. Turret details stop at 29.10 m below the surveyed domes. The interpreted entrance occupies the last bay on 2a.
- **Kansa, Hämeentie 33.** RATU 1982, b740148, 1962, twelve registered storeys. [KUVIO’s photographs for Avarrus Arkkitehdit](https://www.kuvio.com/projektit/noli-studios-srninen) show the Noli conversion, dark vertical mullions, pale spandrels, warm podium glazing and rooftop lettering. Two shop levels, a short window band and nine repeated upper rows approximate the visible divisions.
- Bay counts, door coordinates, trim depths, night lighting, colours, theatre posters and letterforms are visual estimates. No reference photographs, logos, downloaded meshes or textures ship with it.

## Kallion kirkko and the church hill

- The [replacement set](../src/town/landmarks/replacements.ts) excludes `b740965` from generic drawing.
- The [Finnish Heritage Agency account](https://www.rky.fi/read/asp/r_kohde_det.aspx?KOHDE_ID=1586) describes Lars Sonck’s grey granite church, the south tower over the choir and the Unioninkatu–Siltasaarenkatu axis. [Helsinki City Museum](https://www.hel.fi/static/liitteet-2019/KuVa/Unioninakseli_Kallion_kirkko_verkkoversio.pdf) documents the 1912 church and carved ornament. [Open House Helsinki](https://openhousehelsinki.fi/portfolio/kallion-kirkko/) gives a cross height of 94 m above sea level.
- Measurements are adapted from the City of Helsinki, Urban Environment Division, City Survey Services and registers, [Helsinki 3D](https://kartta.hel.fi/3d/), building register, YLRE and Korkeusmalli 2021 at 1 m resolution, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain credit and [city data terms](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/avoimet-paikkatiedot).
- RATU 2408, VTJ 103170992H, Castréninkatu 15, source 740965, WFS Rakennukset_alue_rekisteritiedot.73459, BID_00e099d2-fc6c-4b2a-887f-6b294c9d2414. Source height range 26.559–94.277 m N2000.
- Tower centre V −8.7, approximately 11.84 m square.
- These are fitted dimensions, with interpreted window rhythms, door panels, carved stone, vents, turrets, cupolas and ribs.

| Input | SHA-256 |
| --- | --- |
| southern partial paths.rc | d15d3b673a3c11e2a896827374101722d920b8e56e9e5fe1a283e57a9a39d870 |

| View | Original SHA-256 |
| --- | --- |
| [South tower and choir](https://commons.wikimedia.org/wiki/File:Kallio_church,_Helsinki_2004-06.jpg) | 1f02206528e98cc7042ea2520b32185b1bc0414b3423156c928b3e2a724c28e2 |
| [East terrace, piers and clerestory](https://commons.wikimedia.org/wiki/File:2018-07-11_Kallio_18.jpg) | 38e858e6c5825d4f58409d40980dc248012be6d07ff0b5cda3430ae799d4577a |
| [North front](https://commons.wikimedia.org/wiki/File:2018-07-11_Kallio_21.jpg) | 29bdddf6ffc819dd1d8295836dc56459298cc934d8c3c0a624331203b6422012 |
| [East silhouette](https://commons.wikimedia.org/wiki/File:Kallion_kirkko_E.jpg) | f98d3b21b8423fbdbd59768f10221640cc6ddaef06e4f3ecfa1035d9d25d3215 |
| [Portal detail](https://commons.wikimedia.org/wiki/File:Kallion_kirkko_ovi_300508.jpg) | 4567e44c6bbb2869f09068ada85fe716f3079230d704484a00066689e86b9809 |

## Karhupuisto from line 3

- The [Helsinki park inventory, p. 84](https://www.hel.fi/static/hkr/julkaisut/Kallio_Hermanni_web.pdf#page=90) describes the triangular park, linden rows, central summer flowers, northwest bear, benches, granite wall and northeast bollards. The city still organises a [summer planting bee](https://www.hel.fi/en/news/karhupuisto-park-to-be-adorned-with-flowers-for-the-30th-time-join-the-flower-planting-bee-on-9-june). Its [Kallio summer streets](https://www.hel.fi/fi/kaupunkiymparisto-ja-liikenne/kaupunkisuunnittelu-ja-rakentaminen/suunnitelmat-ja-rakennushankkeet/kallion-kesakadut) page and photograph informed the colourful planter seats and table tennis. Shape, colour, furniture dimensions, planting scheme and placement of seasonal furniture within the square are estimates.
- The city layer uses the existing EPSG:3879 origin and packed N2000 terrain.

| Local source or ten-direction public baseline | SHA-256 |
| --- | --- |
| helsinki/normalized/trees.geojson | `89bcc54cf5b4a3ca6156ecc1eea749b2ea8424c65c0f36253b996df7d6821904` |
| city.json | `55abcdafc7f88f149ee194262c0d206f6166e2a78b6654826577edf7b948ea8d` |
| paths.rc | `2772a53e21436d95c631be3a82e8b9dc8c6add2a5e7324a9a4aa989a65cccb3e` |
| walkers.rc | `6c37fed89553a40874049c9a5bac788dc60a47e67a42ebca80610b76fe408fd2` |
| tiles/1_-8.rc | `63976f2f2f83c358a14067b69e038fd27dc0d5fc3e9fc6559b5b4bfbc19d7c12` |
| tiles/1_-9.rc | `be7877bc2647188ee3fd10f87601335dc970e428a08eb43fefec1d6863acb4e0` |
| tiles/2_-8.rc | `e32407c54e9ef4b90b3641c5cb4c4588358d5e77aefe0877b986d8cef8e09b02` |
| tiles/2_-9.rc | `d9eb3071d82287f3d9d39aaa15527d755b7360c5dbbc1320f74244b02b1cdd9f` |

## Arabia from lines 6 and 8

- The [Kaari extract](surveys.md#kaari-the-default-central-network) supplies Helsinki building polygons and LoD2 triangles in EPSG:3879 and N2000.

| Site | City key | RATU | Visible work |
| --- | --- | --- | --- |
| Hämeentie 135 | b739597 | 5012 | Cream factory end facing the approach, west window bands and brick wings inside the loop |
| Hämeentie 133 | b739930 | 47692 | Upper brick bays at the Arabiankatu turn |
| Kotisaarenkatu 1b | b739665 | 5024 | Shopping centre along Hämeentie and its short return, within OSM retail area w9206000 |

- The mapped brick chimney [w1170342469](https://www.openstreetmap.org/way/1170342469) centres on local 1637.4, −4307.02. Its 35 m OSM height plus local compiled terrain of 6.96 m gives an estimated rim elevation of 41.96 m.
- The [factory approach](https://www.joelix.com/Helsinki-travel-guide/) and [former school](https://www.transartists.org/en/air/aalto-university-school-arts-design-and-architecture) show the chimney, pale end wall and industrial windows. See the [shopping centre on Hämeentie](https://commons.wikimedia.org/wiki/File:Kauppakeskus_Arabia_H%C3%A4meentie_-_panoramio.jpg) and [second view](https://commons.wikimedia.org/wiki/File:Kauppakeskus_arabia.jpg). Direct Commons image downloads returned HTTP 403. No photographs, brand artwork or textures ship.
- Run `node qa/overlaps.mjs arabia arabia-centre` to check the detailed models for competing faces.

## Kalasatama street level and Leonkatu

- [Northern survey](track-evidence.md#lines-11-and-13-at-pasila), Helsinki Kantakartta panels 13-0-1030 and 13-0-1240, [municipal registers](surveys.md#line-12-municipal-data) and [OSM](surveys.md#north-lines-11-and-13). City of Helsinki, Urban Environment Division, City Survey Services and registers, CC BY 4.0. © OpenStreetMap contributors, ODbL.
- The east passage uses +3.15 m N2000 at v=0, falling 2 mm per metre south.
- In s468069 use the base map and OSM grass and scrub boundaries for Englantilaisaukio.
- OSM identifies w1094782827 as brownfield. The soil, gravel, temporary hoarding, bilingual mural, cycle markings, drain covers, mat patterns and number of bicycles are interpretations.
- They do not connect unrelated OSM edges.
- The optional northern test needs the matched rails, northern terrain and OSM.

## Kurvi, Hämeentie 52

- On Line 6 towards Eiranranta, the coarse city mesh for Hämeentie 52 (b743745, RATU 2386, VTJ 103170969S) folds the curved wall and leaves the underside of a roof triangle visible.
- The current public tile's legacy mesh SHA-256 is `0929c099736e4e227bdb1bf222f80a534f9ec77d9d3cd2bbbd4a042bb46a9e92`.
- Its offline regression distinguishes a folded strip from merely incomplete survey coverage.
- [Helsinki 3D](surveys.md#line-12-municipal-data), City of Helsinki, Urban Environment Division, City Survey Services and registers via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Level 18 leaf, 149248/75852](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/18/149248/75852.glb), retrieved 16 December 2026 UTC, SHA-256 `f1e528bc2f440c588234de4b3025630e45b1801f5123d57c1f34193e0b51cbe5`.

## REDI and Kalasatama

- [CityView](../src/scene/city.ts) shares [REDI](../src/town/landmarks/redi/index.ts) with [Ground](../src/town/ground/spatial.ts) so collision remains available outside the drawing range.
- Suppress all ten `replacedIds` in generic building drawing **and** occupancy.
- The Junatie slab covers east −38…222, south −2…35, top +12.8 N2000. Rail head +12.2, platform +13.25 and ceiling +17.8 are artistic estimates.
- City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Used northern features.jsonl bridge outlines, station platforms and rail axes, checked against [Pasila survey](track-evidence.md#lines-11-and-13-at-pasila) and Helsinki map panel 13-0-1240. [SRV’s REDI project](https://www.srv.fi/rakennuttajalle/referenssit/redi-ja-kalasataman-tornit/) describes Bryga over the freeway and metro. [SRV’s Loisto reference](https://www.srv.fi/rakennuttajalle/referenssit/loisto/) identifies the completed tower group. No photographs, maps or third-party textures are shipped.
- Visual references consulted for shape and finish include [SRV’s Hermannin rantatie corner](https://a.storyblok.com/f/175361/1000x667/2528896560/horisontti-kadulta.jpg), the [night façade](https://commons.wikimedia.org/wiki/File:Shopping_centre_REDI_in_Kalasatama,_Helsinki,_Finland,_2022_November.jpg), [UrbanRail’s station exterior](https://urbanrail.net/eu/fi/helsinki/pix/kalasatama6.jpg), the [station entrance and pier](https://photos.wikimapia.org/p/00/01/53/69/55_big.jpg), the [platform](https://api.mtvuutiset.fi/graphql/caas/v1/media/8121546/data/6050332253c987d708efc6178c9c98fc/metroasema-helsinki-kalasatama.jpg) and [Yle’s doorway view](https://images.cdn.yle.fi/image/upload/ar_1.7777777777777777%2Cc_fill%2Cg_faces%2Ch_431%2Cw_767/dpr_2.0/q_auto%3Aeco/f_auto/fl_lossy/13-3-11194767). The photos represent different years. The tenant mix, static directions, graphics, light and fixtures are interpretations.
- The Helsinki orthophoto supplied for measurement (SHA-256 `5de367d8e003352379c3a830a90eb3afb5ed2dbe5c057a4d54b5d2f897f69c05`) informed the diagonal roof edge and canopy extents. [Maanlumo’s plan and photos](https://maanlumo.fi/projektit/bryga/), [Leca’s construction account](https://www.leca.fi/referenssit/kauppakeskus-redin-viherkansi-kutsuu-viihtymaan), [Open House Helsinki](https://openhousehelsinki.fi/portfolio/puistokansi-bryga/) and [Yle’s portal photo](https://yle.fi/a/74-20036821) informed the raised beds, square, winding pergolas and sound screens. No photographic content is included. The canopies and tree profiles are approximate. Tower glazing, fins and crowns retain the surveyed shoulder and roof levels.
- The estimated Bird and copper cameras show the separated covers and clear wall join.

## Kalasatama platforms

- The signs, bench layout, exit doors, lights and materials interpret the existing landmark.

## Kulosaari island and station

- The canopy, ribs and end enclosures are estimates.
- The [2022 platform](https://commons.wikimedia.org/wiki/File:Kulosaari_metro_station_April_2022.jpg), [outside elevation](https://commons.wikimedia.org/wiki/File:Kulosaari_metro_station_(Helsinki,_Finland)_outside_September_2023.jpg) and [2025 platform view](https://commons.wikimedia.org/wiki/File:Platform_area_at_Kulosaari_metro_station_on_an_evening_in_July_2025.jpg) informed the dark central ceiling, projecting glass wings, windbreak divisions and yellow edge lines. The [escalator hall](https://commons.wikimedia.org/wiki/File:Escalators_at_Kulosaari_metro_station_on_an_evening_in_July_2025.jpg) informed the paired upper flights. No photos enter the game.
- The [operator's station directory](https://kaupunkiliikenne.fi/liikennointi/metrolla/metroasemat/) gives Ukko-Pekan porras 2. [Helsinki's street names](https://paatokset.hel.fi/fi/asia/hel-2017-011116/1e8fc761-e95a-c621-a28a-630627200000) give Ukko-Pekkas trappstig.

## Nihti, Sompasaari and Junonkatu

- Local coordinates are EPSG:3879 metres relative to E 25497000, N 6673000 with south positive and N2000 heights. The shop and door lists in the compiler retain the node numbers.
- The two construction outlines w1113132955 and w1113132956 and unfinished rights of way constrain the work areas.
- The 2.84 m width, +9.45 m soffit and 18 risers are estimates.

## Paanu, Mischan ja Maschan aukio 1

| Helsinki source_id | RATU | VTJ-PRT | N2000 base | N2000 high point |
| --- | --- | --- | ---: | ---: |
| 881279 | 73877 | 104149266R | 4.979 m | 13.197 m |
| 881280 | 73878 | 104149265P | 5.050 m | 12.308 m |

- Main door centre is approximately E 25499043.67, N 6673772.01 in EPSG:3879, or X 2043.67, Z −772.01. The 6.76 m glazed opening, 2.6 m door height, shingle dimensions and canopy fillets are visual estimates.
- [Korkeasaari opening notice and exterior, interior and aerial photographs](https://korkeasaari.fi/2025/uuden-sisaankayntirakennuksen-avajaiset/) and [English opening report](https://korkeasaari.fi/en/2025/korkeasaari-zoos-new-entrance-building-opens/) establish the date, program, timber construction and green roof.
- [Zoo accessibility report](https://korkeasaari.fi/2026/esteettomyys-ohjasi-korkeasaaren-sisaankayntirakennuksen-suunnittelua/) and [visitor directions](https://korkeasaari.fi/en/visit-us/arriving-to-the-zoo/) describe step-free automatic doors, the bridge and bicycle parking. [Versaali installation photos](https://versaali.fi/referenssi/korkeasaari-zoo/) informed the placement of plain text and display panels.
- City of Helsinki, Urban Environment Division, building register, LOD2 and [2026 orthophoto](https://kartta.hel.fi/ws/geoserver/avoindata/wms?service=WMS&request=GetMap&version=1.1.1&layers=avoindata:Ortoilmakuva_2026_5cm&styles=&srs=EPSG:3879&bbox=25498990,6673740,25499120,6673800&width=1300&height=600&format=image/jpeg), CC BY 4.0. Normalized buildings GeoJSON SHA-256 `e8e1b92c761084468f1853d2ec195e0387d036aa2a12097d1be2084566f46ffb`, LOD2 NPZ `19a27465a4577070a9e63a39806dcdfce858bb74ac044bb42b291ccefd41a096`, aerial JPEG `e018ab3c437f32652114c93c9e3602718929fd89d3e1c9c81969a404bb17146a`.

## Kruunuvuorensilta island landing

- The [permit drawings for 45-2288-21-A](https://ahjojulkaisu.hel.fi/FCCBA977-72DC-C707-9724-7BF2F3C00000.pdf) show the garage and west stair on pages 3 and 4. The drawings establish a closed base.
- The compiler uses the measured floor of b877864, RATU 71003, at +9.44 m N2000. The edge of the adjoining pedestrian area w1446332994 overlaps the surveyed wall by about 3 cm.
- The separate Koirasaarentie 43 repair skipped the original tile because the mapped pedestrian areas touch the walls.

## Haakoninlahdenpuisto on line 11

- The compiler uses EPSG:3879 and N2000, with local x east from 25,497,000 and z south from 6,673,000. Recheck the municipal geometry and OSM IDs if those hashes change.
- The [corridor survey](track-evidence.md#hopealaakso-to-koirasaaret) sets the divided section, 1.5 m cycle lanes and nominal 3 m pavements. The side-street levels, uphill cut and stone coping approximate the visible landform and tie into existing road and rail levels.
- The building register and LoD2 planes anchor the frontage spans for b877000, b877256, b874933, b874073, b874075 and b881926. The windows, canopies and balcony layouts are interpretations.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
- Helsinki describes [phased park construction, meadows and shade structures](https://www.hel.fi/fi/uutiset/haakoninlahdenpuiston-rakentaminen-kruunuvuorenrannassa-alkaa) and [the Helmi building work](https://www.hel.fi/fi/uutiset/kruunuvuorenrannan-monitoimitalo-helmi-nousi-harjakorkeuteen-nain-rakentaminen-etenee). Furniture, additional trees, planting density, service gates and short gravel links are inferred. The temporary layout has no surveyed date.

## Laajasalo Church from line 12

- Helsinki's building register identifies Reposalmentie 13 as RATU 47525, packed as `b741227` in tile `31_-5`. The municipal LoD2 vertices give the west screen top at 23.27 m N2000, the adjoining hall at 20.17 m and the lower wing near 12 m. The [OpenStreetMap tower footprint](https://www.openstreetmap.org/way/1444475007) comes from the local extract, © OpenStreetMap contributors, ODbL. The 26.82 m tower crown is an estimate based on the [published elevation](https://puuinfo.fi/wp-content/uploads/2020/07/laajasalojulkisivu500.jpg). [Puuinfo's photographs and project description](https://puuinfo.fi/arkkitehtuuri/public-buildings/laajasalo-church/?lang=en) informed the materials and openings. The louvers, pane divisions and night lighting are interpretations.

## Saari at Yliskylän keskusta

- [NCC's project photo](https://www.ncc.fi/projektit/laajasalon-ostoskeskus-helsinki/) and the [library photo](https://kirkanta.kirjastot.fi/files/photos/medium/5bfbfbeeabb0e282411154.jpg) show the pale surround, dark mullions, two tiers of glass and warm metal panels. The photos do not establish the exact west elevation.
- The municipal mesh for 2018 building `b794489`, RATU 65280, remains in the city. The checked tile `30_-6.rc` has SHA-256 `eddf99d7388cbe12979f43809b366ab14a1143d1e6171668c6f1ced4853b3327`. The shell spans 1.89 to 21.20 m N2000.
- Rechecking the pinned OSM nodes against the tile with `compiler/sources/fronts/east12.py` matched all three at 7.582, 10.108 and 8.240 m respectively.

## Gunillankallio apartment fronts on line 12

- [Setlementtiasunnot's gallery](https://setlementtiasunnot.fi/asunnot/setlementtiasunnot-koirasaarentie) shows [six glazed stacks between brown brick piers](https://setlementtiasunnot.fi/wp-content/uploads/49194-4-1_021-600x400.jpg) at number 19. The [Oikotie illustration for number 21](https://asunnot.oikotie.fi/talo/koirasaarentie-21-helsinki/12804180) shows narrow windows and smaller projecting balconies. It uses opaque panels for glass and no photo assets.
- The packed tile `25_-2.rc` has SHA-256 `f8f7922fdb95780923cdec3cdc524570db164db96807f4697e41c9118f09302a`. The table gives oriented vertical triangle endpoints in local east and south metres, with heights in N2000 metres.

| Address | Building and RATU | Start | End | Wall top |
| --- | --- | --- | --- | ---: |
| 21 | b793431, 63815 | 4808.40, −247.60 | 4847.63, −287.90 | 32.00 |
| 19 | b794180, 64913 | 4863.15, −304.01 | 4896.89, −338.58 | 34.12 |
| 19 return | b794180, 64913 | 4896.89, −338.58 | 4885.83, −345.42 | 34.12 |

- Regenerating the fronts from the pinned OSM extract and running both directions on the resulting file confirmed the three entrances.

## Eastern line 12 street entrances

- The rendering style uses the existing approximate frontage assets; the verified details are position, street number and, for the shopping centre, floor.

| Area | Source evidence |
| --- | --- |
| Gunillankallio: Koirasaarentie 19, 21 and 32 | [19](https://www.openstreetmap.org/node/7676685636), [21](https://www.openstreetmap.org/node/7676685680), [32](https://www.openstreetmap.org/node/7671130331): entrance pins on surveyed exterior walls |
| Reiherintie / Henrik Borgströmin tie | [Reiherintie 1](https://www.openstreetmap.org/node/1772928235), [Henrik Borgströmin tie 2](https://www.openstreetmap.org/node/7676412915): stairs from the local pavement, not the hillside ground below |
| Yliskylä: Saari shopping centre | [City service map](https://palvelukartta.hel.fi/fi/unit/59880), and verified ground-level [south](https://www.openstreetmap.org/node/9893730268), [southeast](https://www.openstreetmap.org/node/9893730283) and [east](https://www.openstreetmap.org/node/9893730292) entrance pins. Basement and level-1 pins are not rendered. |

- Reproduce from a packed city and its pinned OSM input:
- Future work should use new municipal sources or dated, primary imagery for the unnamed recent blocks around Koirasaarentie; [the city's construction notice](https://www.hel.fi/fi/uutiset/koirasaarentien-tyomaat-muuttavat-kulkureitteja) warns that several pedestrian arrangements are temporary.

## Esterinportti and Kronqvistinkuja

- City of Helsinki [Kantakartta](https://kartta.hel.fi/), CC BY 4.0, [survey inventory](../compiler/sources/pasila/maps.tsv) 13-0-5160, 5340 and 5520.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
- The upper path level +24.44 m and lower drive +20.05 to +20.19 m in the court are estimates from nearby terrain.

## The Node and Pasila station forecourt

- The 14 December 2026 scene shows The Node under construction at Pasila station.
- The north Helsinki building register calls source_id 881427 **Toimistorakennus**, RATU 74123, VTJ 1041634155, Rakennukset_alue_rekisteritiedot.83182. Its square shaft between the roundhouses and Pasilansilta, narrow bridge wing, +15.199 base and design +145.4 roof match The Node.
- [City announcement](https://www.hel.fi/fi/uutiset/keskitornialueen-rakentaminen-kaynnistyy-suomen-korkein-toimistotalo-nousee-pasilaan) gives 32 floors, 130 m and an early 2027 topping-out forecast. [City district update](https://www.hel.fi/fi/kaupunkiymparisto-ja-liikenne/kaupunkisuunnittelu-ja-rakentaminen/uutta-helsinkia-rakentamassa/pasila) gives summer 2028 completion.
- [Varma](https://toimitilat.varma.fi/the-node/) locates the main entrance on floor five at the bridge. [Haahtela](https://www.haahtela.fi/referenssi/pasilan-keskitorni) describes the truss, exterior material lifts and a typical two-week floor cycle.
- Lasse Keskinen, Wikimedia Commons, [27 November 2026 from Veturitie](https://commons.wikimedia.org/wiki/File:The_Node_office_skyscraper_from_Veturitie_(Pasila,_Helsinki,_Finland)_under_construction_Nov_27,_2026.jpg), [20 June wing](https://commons.wikimedia.org/wiki/File:The_Node_office_skyscraper_Pasilansilta_wing_(Pasila,_Helsinki,_Finland)_under_construction_Jun_20,_2026.jpg), [21 August 2024 forecourt](https://commons.wikimedia.org/wiki/File:Pasila_railway_station_(Pasila,_Helsinki,_Finland)_Aug_21,_2024.jpg).
- The November photograph confirms actual construction, nine approximately double-storey glazed bands, open decks, dark climbing screen, two cranes and a partially wrapped wing. These are estimates within roughly one or two storeys. The cranes, steelwork, lift, loading bays, signage, covered bridge gate and exact cladding progress are interpretations.
- SHA-256 for raw/north/buildings.geojson is 2676ef9c49749ab767400a5996e4d3a28f47b31abdc24a31fb21b3701b559407. Normalized buildings.geojson is 655f216bd79b86f0758ae43b301e1976493d23fbd99bb4a577616fb9c348a533 and buildings_lod2.npz is 47fc5fa66f2a7cb87ba3eed1ef5987319461730eb41b0333fa434ac5db406772. Heights are N2000. Tower corners in station metres are approximately (−75.1,101.1), (−47.4,127.1), (−21.6,99.6), (−49.3,73.6).
- The construction stage and interior lighting are estimates.

## Tripla, Pasila

- The north gallery, arch behind the southern transoms, roof lanterns and retail interiors are interpretations. The [Finnish architectural review](https://www.ark.fi/fi/2020/05/tripla/), [2024 forecourt photograph](https://commons.wikimedia.org/wiki/File:Pasila_railway_station_(Pasila,_Helsinki,_Finland)_Aug_21,_2024.jpg) and [Yle terminal report](https://yle.fi/a/3-11022591) informed the proportions, glass, lighting and canopy forms. Photos remain outside the game.
- The two office roofs at +78 are estimated from storeys because the west and east ranges end at +44 in the available mesh.
- Vertical coordinates are N2000 metres.

## Messukeskus southern front

- The [operator's August 2026 reopening notice](https://www.messukeskus.com/en/news/new-entrance/) identifies the southern approach and shows the new door finish; the rest of Solar is due in autumn 2027. No photography, signage artwork or trademarks are bundled.
- The placement follows four adjacent surveyed corners in municipal shell `b739591` (`ratu 4012`, tile `-3_-20`). The 10.45 m survey base and 53.50 m shell maximum are retained, not used as door heights. Packed pavement probes in the immediate frontage read about 16.18–16.24 m N2000; the glass starts at 16.24 m.
- The [southern landmark layer](../src/town/landmarks/south.ts) loads the frontage at its surveyed anchor.

## Pasilansilta streetscape

- Wet tint approximates reflected sky.
- Helsinki [approved street plan 30171/2, §470, pp. 2–3](https://www.hel.fi/static/public/hela/Yleisten_toiden_lautakunta/Suomi/Paatos/2016/HKR_2016-11-29_Ytlk_38_Pk/7C6C0190-BFA9-CEA3-A5B5-58D932B00009/Pasilansilta_Pasilan_asema-aukion_kohta_katusuunni.pdf) gives 6.5 and 9.5 m carriageways, 5.5 m tram reservation, 3.5 m boarding and bus waiting strips, 2.5 m cycleways and 3 m pavements. The separate [boarding models](../compiler/laiturit.py) retain their OSM-derived 79.53 × 3.10 and 78.91 × 3.40 m footprints.
- City of Helsinki [Kantakartta](https://kartta.hel.fi/), CC BY 4.0, local 13-0-5000 in the [survey inventory](../compiler/sources/pasila/maps.tsv), EPSG:3879 bounds 25496193,6676046 to 25496433,6676226, 6 pixels/m. SHA-256 `0298bd9f7d24db3c2fa2a2b7a2a330c6fcb821ce21873b704bdab8df2cb0cd44`. Positions are raster estimates with roughly half a metre uncertainty. No as-built pole height or paving survey was found.
- [2024 forecourt photograph](https://commons.wikimedia.org/wiki/File:Pasila_railway_station_(Pasila,_Helsinki,_Finland)_Aug_21,_2024.jpg) shows paired heads, blue P signs, stepped paving, linear grates and short bay marks. SHA-256 `7233e455284ce0782529d2dec88a2b48868377d61e43637e30bf3908e433c191`.
- [Inlook station project, street view](https://www.inlook.fi/wp-content/uploads/2019/11/Tripla-16.jpeg) shows narrow dark poles and swept luminaires, stone bus strip and utility covers. SHA-256 `10c7aa1396a2b85d790f442872b1bca6a983951122c01ee77d4d12fff13a76f7`. [Western approach photograph](https://upload.wikimedia.org/wikipedia/commons/6/64/Tripla_complex_and_Pasilansilta_in_Keski-Pasila%2C_Helsinki%2C_Finland%2C_2022_May_-_2.jpg) shows the lower open railing retained west of the station. SHA-256 `5c740931e1d59bcaa5b427eefe56c966a853d28564822f0610bc62b236643ba5`. All photographs are references only. The paving module, separator ends, bay widths, castings, lamp heights and paint spacing are artistic estimates. No photo data ships.
- The scratch copy used integrated paths SHA-256 `06279b03e80e9fc72ca7d3bdc4c6d3224ae00d8b75da5f48c1d60eb419b858d7`.
- Coordinates below are (u, N2000, v) in metres, decimal Helsinki time.

## Helsinki Ice Hall northern entrance glazing

- Helsinki's [building history survey](https://www.hel.fi/hel2/ksv/liitteet/2018_kaava/0789_6_Helsingin_Jaahallin_rakennushistoriallinen_selvitys_2018.pdf#page=6) identifies the curved, tall aluminium-framed glazing under the exposed concrete arch as the main street-facing composition.
- The positions follow the packed 3D shell `b739655` (`ratu 3073`, tile `-7_-12`). The glazing uses survey façade crown heights from 26.17 down to 21.61 m N2000, and a 13.22 m sill where the raised entrance pavement sampled 12.88–13.19 m.

## Otaniemi campus on line 15

- The [Alvar Aalto Foundation](https://visit.alvaraalto.fi/en/destinations/espoo/) describes the stepped auditorium, dark-red brick, black granite and copper of the former main building and the library’s clerestories and skylights. [Länsimetro](https://www.lansimetro.fi/en/stations/aalto-university-station/) and [ALA Architects](https://scandinavian-architects.com/fi/projects/view/aalto-university-metro-station) document the station entrance and weathering steel. [Aalto University](https://www.aalto.fi/en/locations/maarintie-8) identifies the former TUAS building. No photographs or downloaded artwork ship.
- The local XZ rings in `src/town/landmarks/aalto/sites.ts` come from the compiled HSY and OSM footprints.
- Roof steps, bay spacing, glazing, courses, signs and door positions are estimates.

## Five landmarks along the inner network

| Site | City key and RATU | OSM reference | Sightline |
| --- | --- | --- | --- |
| Oodi | b793735 · 63682 | w596937289 | 10 towards Pikku Huopalahti, across Kansalaistori |
| Musiikkitalo | b739766 · 50012 | w58023634 | Mannerheimintie on 4 and 10 |
| National Opera | b739675 · 3118 | w124699859 | Helsinginkatu on 8 and 1, also shared by 1T |
| Kallio Library | b746149 · 2324 | w20010806 | Porthaninkatu on 9 and 3 |
| Paavalinkirkko | b741006 · 35834 | w27484138 | Vallila on 6 and 8 |

- The [Kaari extract](surveys.md#kaari-the-default-central-network) supplies the Helsinki building and roof surveys (EPSG:3879, N2000) and OpenStreetMap objects.
- See the [square](https://commons.wikimedia.org/wiki/File:Helsingin_keskustakirjasto_Oodi_2019.jpg) and [reverse view](https://commons.wikimedia.org/wiki/File:OodiFromEast.JPG).
- See the [concert hall](https://commons.wikimedia.org/wiki/File:HelsinkiMusicCentre-7171.jpg) and [façade](https://commons.wikimedia.org/wiki/File:Helsinki_Music_Centre_01.jpg).
- The Opera follows the workshop, foyer, fly tower and lake-facing barrel glazing in the survey. See the [aerial view](https://commons.wikimedia.org/wiki/File:Kansallisooppera_ilmasta.JPG), [entrance](https://commons.wikimedia.org/wiki/File:LOp%C3%A9ra_dHelsinki_%282768446378%29.jpg) and [waterfront](https://commons.wikimedia.org/wiki/File:Finnish_National_Opera_Helsinki_2016_02.jpg).
- The [library](https://commons.wikimedia.org/wiki/File:Kallion_kirjasto_2008.jpg) has a rounded rear, central arch, oculus and a projecting stone entrance.
- The [church](https://commons.wikimedia.org/wiki/File:Paavalinkirkko_08-2026.jpg) has a separate belfry and clock, pitched copper nave and a courtyard between the brick wings. The tower roof reaches the measured 68.1 m and the cross above it is estimated.
- The photographs informed proportions and colours only. Both still have approximated doors, glazing and equipment.

## Bespoke building supports

- The [crossing](track-evidence.md#through-crossings-on-lines-2-and-3) uses the surveyed deck elevation.
- The street photograph from Ratapihantie shows a continuous silver screen, round openings, a darker corner entrance, regular office windows and a deep copper reveal.

## Helsinki skyline

- Its survey coordinates follow.

| Church | ID | Tile | Mesh min / max N2000 m | Model top m | Local design centre X,Z | Rotation around Y radians |
|---|---|---|---|---|---|---|
| Tuomiokirkko | b740432 | 1_-1 | 9.93 / 72.04 | 72.04 | 345.15, −56.18 | .054 |
| Uspenski | b743682 | 4_0 | 14.22 / 52.01 | 52.013 | 773.18, 151.25 | .071 |
| Kallion kirkko | b740965 | 0_-9 | 26.56 / 94.28 | 94.28 | 189.84, −1590.13 | .054 |

- Credit City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [City data terms](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/avoimet-paikkatiedot). Local source manifest SHA-256 `2892787ff769f9d5ed575d4fd884129ca960a5854f5f47c9aa30c1bdd4665a87`.
- The design centres, rotation, stair runs, colours, mouldings, window spacing and curved profiles are fitted estimates.
- The planting pass uses the full width of the modelled cathedral steps and Kallio’s east flight. The walking line at Senate Square runs up the middle of 58.4 m of steps. On the rock surface beside that line the map otherwise grows pines. The same footprints keep generated plants off the stairs when a regional build reuses an older tile. Surveyed trees keep their register IDs and positions.
- The [cathedral parish history](https://helsingintuomiokirkko.fi/en/index/historyofthecathedral.html) documents the 60 m staircase and twelve zinc apostles. Its [exterior photograph](https://helsingintuomiokirkko.fi/material/images/9JbEHa651/mpi_1888.jpg) informed the drum clock, window rows, copper ribs and star pattern.
- The [Orthodox parish](https://hos.fi/en/uspenski-cathedral-main-cathedral-of-the-orthodox-parish-of-helsinki-and-the-diocese-of-helsinki/) gives a 33 m central cupola height. The [Katja Hagelstam photograph](https://hos.fi/wp-content/uploads/2017/05/UspenskinKatedraali_kuvannut_KatjaHagelstam-1020x765.jpg) shows the pointed corner towers, arcaded drum and south bell tower.
- [Finnish Architecture's Kallio gallery](https://www.finnisharchitecture.fi/projects/kallio-church) shows both ends of Sonck's church. The [south elevation by Teemu Mattsson](https://www.finnisharchitecture.fi/uploads/fa/Kallio_church.Mattsson_Teemu_Ulkokuva2.jpg) shows the tall granite piers and green apse roof.
- All ornament and upper geometry are original procedural interpretations. Photos are visual references only, with rights retained by their owners. An initial Wikipedia image lookup returned HTTP 403 for all three sites.
