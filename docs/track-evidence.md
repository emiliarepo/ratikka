# Track and street evidence

Use this when you change a stop, junction, crossing or grade along a tram line. The rules are in [rails](rails.md) and [terrain](terrain.md).

Heights are N2000 metres and coordinates local metres from EPSG:3879 (25497000, 6673000), x east and z south. Building numbers `b…` are Helsinki registry IDs, `w…`, `n…` and `r…` are OpenStreetMap ways, nodes and relations, © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). Shared input files and their hashes are in [surveys](surveys.md#shared-input-hashes). Photographs guided original geometry and are not in the repository.

## Inner network crossing grades

- End heights and depths are estimates.
- Kaari OSM features.jsonl SHA-256 939109309d010d8e8620cba2bdd2d761f7443e1d41048086f7c0be2a11c354c2 and municipal streets.geojson SHA-256 9bd18a207dc86bbbe1efaabc158a86e992dd912d036799b4f8c7f0ca418a98f8.

## Cars on and beside the track

OpenStreetMap tells with `tram:segregation:physical` how a tram track is kept apart from cars. These places were
checked against the open 5 cm aerial picture of Helsinki from April 2026 and the Espoo orthophoto of 2026.

- Radiokatu (w830220091, w830220092) and Ilmalankuja (w1313746908) say `separate`. The picture shows one carriageway with a track in each lane and nothing between the track and the cars. `extract.py` corrects them.
- Norrtäljentie, Viikinkaari and Kurkijoentie on line 15 say nothing. All three are shared. Norrtäljentie has one strip about 8.6 m wide with both tracks, and the marked strips outside it are cycle paths. Viikinkaari is about 8 m between its kerbs, with a car on the track in the picture. Kurkijoentie has a track in each lane and a broken line between them. Nothing needs correcting.
- Ruoholahdenkatu and Runeberginkatu have kerbed tracks. Cars in the picture drive about 2.6 m from the middle of the track.

## Line 5 crossings

- The etela municipal terrain, water and YLRE layers are in EPSG:3879 and N2000. The matched 5-1 can be checked at approximately 5740.45 minus the Crusell station or 5729.05 minus the canal station.
- OSM w205322688 and tram w60823590 run from Jätkäsaari to Ruoholahti at approximately 945.3–1088.6 m. The [construction study, pp. 13–15](https://www.theseus.fi/bitstream/10024/14647/1/RakMitCrusel.pdf#page=13) gives the convex 1300 m radius, spans of 51.5 and 92 m, 11° inclination toward Jätkäsaari and 5.25 m clearance over a 10 m strip. [Rakennuslehti](https://www.rakennuslehti.fi/2009/02/rautaruukilta-terasrakenteet-crusellin-siltaan-helsingissa/) gives the tower height as 49 m above sea level. The exact apex, cable count and attachments, box section, support dimensions and 0.93 m slab depth are estimates. The north quay follows w332398894 and its exits at an estimated +1.90, below the approach.
- Extend the slab 4.8 m each way and carry the width of s48393 through to s481782. The 0.62 m depth is estimated.

## Boarding on the 2/3 circuit

- Each row gives the OSM way, a Helsinki YLRE source_id, usable rear and front limits relative to that projection and model width in metres. Neither source has survey precision relative to that alignment.
- OSM node n313999952 lies 3.2 m right and 8.1 m back.
- H0813 uses YLRE 468402 and H0636 uses 45504 where the OSM ways are shorter than the door span. Their widths are estimates from the open way's offset.
- Prefer 20 m of platform either way on long islands. Vehicle dimensions follow the local Valmet prototype and its [operator reference](https://kaupunkiliikenne.fi/kalusto/). Door dimensions and stopping marks remain estimates.

| File | SHA-256 |
|---|---|
| hsl/lines.json | `76cf9494f450607999d58ab7179ab77e4e6e96307dbbc54eb47dd1c1296c3fb2` |

## Lines 4 and 10

- Use the matched HSL service week of 14 December 2026 and the kaari OSM and Helsinki YLRE caches.
- New rows identify the OSM way where available and a municipal part for location or width. Usable lengths and widths are estimates from those maps and crossing setbacks.
- Deck thicknesses and retaining walls are estimates.
- The dry path now follows the tunnel at about +0.45 m N2000, with its two surveyed strips s537808 and s537809 carried out to the banks.
- Immediately east, Helsinki’s [Tilkanvierto planning report, page 8](https://www.hel.fi/static/public/hela/Kaupunkisuunnittelulautakunta/Suomi/Paatos/2013/Ksv_2013-12-10_Kslk_34_Pk/A2A2B6B4-031F-4176-9287-21DA9E17F556/Ruskeasuo_ja_Laakso_Tilkanvierron_senioritalon_ase.pdf#page=8) describes an elevated link between the buildings. Municipal shell b794033, RATU 65226, used to reach the street across all five routes. A survey change that moves a road against a support requires review.

## Through crossings on lines 2 and 3

- Intersect the full directed [kierros](../compiler/kierros.py) polylines, including Kuusitie and the overlapping ends, with the OSM lines, closed bridge outlines, YLRE bridge parts and municipal water polygons. Retain the longer fitted ranges from `korkeus.register` and the existing 12 deck.
- The inferred floor rises from 4.26 to 4.28 m.
- All N2000 end levels, rises and structural depths are modelling estimates.

| Upper crossing | YLRE and OSM | Tram station or range | End levels, rise, depth (m) | Minimum (m) |
| --- | --- | --- | --- | --- |
| Auroransilta | s570171, w385257578, w134200251 | 2-0 4764, 2-1 1762, 3-0 7065, 3-1 1551 | 11.65 to 10.46, 2.20, 0.52 | 5.75 |
| Kellosilta | s43477, w15242092, w52098517 | 2-0 6515 and 6524 | 23.88 to 23.78, 0.12, 0.39 | 5.39 |
| Northern Junailijankuja | s43300, w12764878, w26345870 | 2-0 6740 and 6748, 2-1 85 and 93 | 22.53 to 22.48, 0.08, 0.39 | 5.78 |
| Western Opastinsilta | s640147, w358243282, w469962766 | 2-1 476–490 | 32.82 to 32.65, 0.12, 0.42 | 5.27 |
| Existing main railway | w205152114, includes cycleway w23910087 at s76579 | 3-0 6506–6564, 3-1 2049–2107 | rata main profile less 0.36 and 1.04 | 6.94 |
| Existing depot railway | w581960522 | 3-0 6574–6582, 3-1 2032–2040 | rata depot profile less 0.36 and 0.65 | 5.11 |

- OSM identifies both walks at layer +1 and YLRE gives a bridge with an open centre. The proposed upper levels there are clearance-based assumptions. Check the west entrance and the east building passage w9754779 against a survey before treating either landing as verified beyond the immediate deck edge.
- The [Avain Asunnot street photo](https://avainasunnot.fi/myytavien-asuntojen-asuinalueet/pasila/) shows the triangular bays on the south approach. The [City Museum view of Ratapihantie 7](https://www.finna.fi/Record/hkm.FEE16BA0-A79E-4A80-83D5-42D2D35D56A9) shows the opposite side before Tripla. Eleven outer bays, seven inner bays and the roof height are estimates.
- In Tripla coordinates the west deck meets u ≈ 77.3 at N2000 32.82 m.

## Line 7 terrain and crossings

- Heights are N2000 metres. Modelled deck levels, thicknesses, supports and ramps are estimates.
- It replaces the automatically estimated Atlantinsilta, adds the two dry crossings, updates shore membership and registers the two tram decks for north.supported.
- Intersected both extended paths (11,443.28 and 12,530.76 m) with OSM bridge and layer ways, municipal water and YLRE bridge parts.

| Location | 7-0 m | 7-1 m | Treatment |
| --- | --- | --- | --- |
| Atlantinsilta w696192175 | — | 11420–11524 and 12157–12262 | One curved footprint over 86.15 and 86.85 m of water. The terrain reads zero on the crossing. Tie both tracks to +6.17 at 11475 and 12210, with opposing 0.35% grades. The harbour approaches at 11382 and 12303 use +5.42 and 3.2% to avoid old shoreline returns. Keep the sea floor under the deck. |
| Kamppi, Kaivokatu and Senaatintori | 1639–3827 | 7445–9630 | Coincident with the corresponding 5 legs. Simonkatu has a real steep descent. Preserve the solver grade cap. The Forumin–Kampin passage and station concourses stay below street level. Use 3 at Central and 2 at Aleksanterinkatu. |
| Snellmaninkatu and Hakaniemi | 3977–5138 | 6179–7319 | Steep ground around 4210–4240 and 4355–4390. No second surface bridge. Use the full 12 Pitkäsilta w34140075 span at 4760.11–4835.11 and 6437.26–6512.25. Keep w18377053 below Hakaniemi. |
| Hämeentie over Junatie w203860681 | 6550–6581 | 4689–4720 | Helsinki measures the upper road around +20.44. The 2 m national model reads about +13.16 in the cut. Anchors at 6565 and 4705 remove a false 1.6 m depression in the blended profile. Extend the OSM slab to the longer municipal approaches and clear both carriageways and w19836000 below it. |
| Velodromi cycle bridge | 8098–8102 | 3170–3175 | Join s413245 and s413374 along w21486415 and w82888419. The city raster peaks above +21. Use the exposed 3.7% descent through +14.67 at 8101 and 3172. Restore the street below and tie the high path into both banks. |
| East Pasila and Pasilansilta | 8271–9318 | 1796–3003 | Reuse 13 and 11. Keep Topparikuja, Opastinsilta, Kirjurinkatu and Junailijankuja above the street. Preserve the station slab, lower railway and cycle tunnel. The abandoned railway tunnel w23229562 farther east stays underground. |
| Auroransilta and Meilahti | 9934–10930 | 344–1345 | Reuse the fitted 3 and 2 corridor and s570171 at 10196 and 1084. No additional elevated street on the hospital turn. |

- City of Helsinki YLRE, water and terrain, HSL GTFS and National Land Survey of Finland Korkeusmalli 2 m via Paituli under CC BY 4.0. © OpenStreetMap contributors under ODbL.

| Input | SHA-256 |
| --- | --- |
| nls/2m/L4133C.tif | 34cde140a181c30ed14fe1ce9a2935758951e43ff30f3e11378094dc209ed4ae |
| nls/2m/L4133E.tif | 7e0d2cddae7bad330d369ff4c2d1adedd7ad92d3d44626a7190c0c21e7d8635e |
| nls/2m/L4133F.tif | feb5658d4618dae43d80b5167d32ae8cb63123829df28be21d775a1217975741 |

## Vallilanlaakso layered crossings

- Heights are N2000 estimates.
- At 3144–3176 m, [Vallilanraitio 31523/2](https://ahjojulkaisu.hel.fi/9143504F-7419-C8F3-9764-8353E8E00000.pdf) places both tracks beneath Hämeentien silta.
- At 3767–3783 m, [31523/1](https://ahjojulkaisu.hel.fi/95900866-18DE-C9E6-970E-8353E8700000.pdf) puts the tram near +8 m across Kumpulanpuro. Water at +3.55 m is an estimate based on nearby terrain.
- The [planning decision](https://paatokset.hel.fi/fi/asia/hel-2022-009541) distinguishes the at-grade junctions.
- Way outlines, paths and channels © OpenStreetMap contributors, ODbL. No photographs, textures or source drawings ship with these changes. Slab thicknesses, piers, wall finishes, contact profile and stream section are model estimates.
- Use s644851, s644896 and s644864 to partition the first part of the slab before filling in from the OSM centre lines.

## Tukkutorinkuja to Kyläsaari

- The [municipal building plans](https://www.hel.fi/static/public/hela/Kaupunkiymparistolautakunnan_ymparisto-_ja_lupajao/Suomi/Paatos/2017/Kymp_2017-11-24_Ylja_9_Pk/F31E70E8-6608-C172-893E-5FB46D100000/Liite.pdf) show the recessed entrance and piers on sheet 003-010. The [visitor guide](https://www.hel.fi/static/liitteet/kaupunkiymparisto/liikenne-ja-kartat/arrival_instructions_tyopajankatu-8.pdf) names the Tukkutorinkuja 3 entrance. Keep the 40.7 m N2000 top of b872853. Arcade depth, pier stations, glazing, lintels and the shallow arch approximate the plans.
- The opening is inferred from this access, with estimated clearance. At b753010, w352385872 runs through the long narrow wing of the [Hermanni car wash](https://asemat.neste.fi/neste-easy-wash-helsinki-hermanni). Portal heights, canopy fittings and loading bay counts are estimates.
- Orthophoto inspection only, © Helsingin kaupunki, kaupunkimittauspalvelut, [Helsinki WMS](https://kartta.hel.fi/ws/geoserver/avoindata/wms), avoindata:Ortoilmakuva_2026_5cm, EPSG:3879, 192 m tiles at 1024 px.
- OSM fence and yard polygons © OpenStreetMap contributors.
- Open checks include the exact garage dimensions at Vanha talvitie, depot door arrangement, approximate glazing and the earthworks beyond the fence.

## Vallilanlaakso from Nylanderinpuisto to Velodromi

- Heights use N2000.
- The approach uses an estimated longitudinal profile along the walking and cycling paths, the existing roof estimate and ties to the earlier terrain. Their lengths and batter are estimates.
- Water elevation and width are estimates.
- Siding, trim, planting rows, openings, roof pitch and eaves heights are interpretations for buildings without a LoD2 shell.
- Stall pitch, wall finish and fence detail are estimates.
- Way geometry © OpenStreetMap contributors, ODbL.
- YLRE s644610 is a public transport reservation with unknown finish. The southerly mapped tram way w1210517070 runs over 1 m outside that polygon for 246.71 continuous metres.
- The generic importer checks unknown-finish public transport strips with estimated width 5–8 m and perimeter over 200 m. The verge finish remains an estimate.
- At Korkeasaari the fallback grey track bed intruded into a surveyed meadow beside the grass pavers.
- The two-radius limit preserves ballast where a line leaves the surveyed bed.

## Nihti turn for line 13

- OSM w987231683 specifies 15 km/h.
- From H0871 through the tail, half-metre samples of the packed triangular ground ranged from 3.29 to 3.80 m N2000 with a maximum absolute sampled slope of 2.99%. These are ground estimates, not surveyed railhead heights.
- OSM w1492579977 crosses four tram ways there.
- The boundary of the parking surface remains unresolved.

## Hopealaakso to Koirasaaret

- Use the [north cache](surveys.md#north-lines-11-and-13) including OSM road ways and the [survey controls](#lines-11-and-13-at-pasila).
- The crest near +15 m in the existing survey is plausible. The city archive's 30094/1 and the newer [31409/1 amendment](https://paatokset.hel.fi/fi/asia/hel-2021-013372) cover the hill and junction. Its precise transition is estimated.
- The pass approximates widths through curves and puts the west cycleway behind H0880. [31278/1](https://paatokset.hel.fi/fi/asia/hel-2021-011245) corroborates +3.6 m at the southern junction. These are street design levels in N2000, with no as-built railhead survey.
- The north normalized streets and water hashes were `4026571b8ddf6caef40017bc1582edc804f44b084ba8873552a608122b3347b1` and `fa6a9eb4675478941101d7983a80a04f8ef2219eee51e1e2e911111539edc7b9`.

## Koirasaaret terminal loop

- The [street plan](https://www.hel.fi/static/hkr/nahtavilla/030516/30094_100_Haakoninlahdenkatu_koostepiirustus.pdf) shows the street sections, planting rhythm and stop connections. See the [earlier street and grade pass](#hopealaakso-to-koirasaaret) for 30094/102, 31278/1 and the N2000 controls. The [city's 2026 update](https://www.hel.fi/fi/uutiset/asunto-katu-ja-puistorakentaminen-etenee-kruunuvuorenrannassa-vuonna-2026) gives district construction context.
- Local grades between the street controls are estimates.
- The local way IDs refer to the [north extracts](surveys.md#north-lines-11-and-13). The OSM, normalized streets and water hashes match [the corridor inventory](#hopealaakso-to-koirasaaret). The normalized tree file SHA-256 was `cfdb23bf7df9e20f1523c7739a19f108712f1071c8bd8b0f5a628907e8137a29`.

## The round garage at Koirasaarentie

- The municipal register identifies a five-storey sheet-metal parking garage at Brynhildankuja, b794758, RATU 66515, VTJ 103671959R.
- The sheet folds and ventilation bands are inferred decoration. The entrance, green roof finish and adjoining ground cover remain approximate.
- [Helsinki 3D](surveys.md#line-12-municipal-data), City of Helsinki, Urban Environment Division, City Survey Services and registers via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The following SHA-256 values identify the selected level 18 GLBs at the [municipal tileset](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/tileset.json).

| Building | Tile | SHA-256 |
| --- | --- | --- |
| b740628 | lod2_18_149228_75876.glb | 8e2a21435e5bb8f3c257d52b55c16f4695afc239fb658923dedc27afce543640 |
| b740446 | lod2_18_149299_75844.glb | 6528ce325e67f1b12f159d7a0249a3530bb99c4e984e117ff4ce52d5425998c7 |
| b740607 | lod2_18_149226_75874.glb | 5ff9e1cd421bd75e40bdf66a6f7c06dd4a732d084b67aa8a95ce42f57fb50aa8 |
| b754518 | lod2_18_149301_75855.glb | 48cb1a2c3a8cc035dadf8923c6ab4f78189a0c5e76b4a143298703b33507eb69 |
| b761419 | lod2_18_149327_75887.glb | d45f65d73502374536774e726a60cbd0084fc906f8324750641f4f8185b89241 |
| b794758 | lod2_18_149289_75880.glb | bdfe630c09eb9a22fe60ff71ae4aa6ca86f5a56c4c620e9374bf95ef49cd9f02 |
| b741283 | lod2_18_149249_75850.glb | 9439e1a94a2efab7f538927586b2bd7c638d2cfcf835620b285a41ef8d6a81fa |

- The unchanged normalized buildings.geojson has SHA-256 e8e1b92c761084468f1853d2ec195e0387d036aa2a12097d1be2084566f46ffb and buildings_lod2.npz has 19a27465a4577070a9e63a39806dcdfce858bb74ac044bb42b291ccefd41a096. The [municipal aerial](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi) tile 20_0.jpg has 704b3e4764be67005f90e167ec381638614b01f6d160d60b399bb0312ed5ad5d.

## Junatie and Kulosaarensilta

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, [BBBike Helsinki](surveys.md#ground-and-public-infrastructure).
- City of Helsinki, Urban Environment Division, [YLRE and municipal survey](surveys.md#line-12-municipal-data), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Terrain SHA-256 is `435f803bf361a3e695fa83e7e7de3982ee1618fc194f1d1083b541ac44bfacca` and water SHA-256 is `fa6a9eb4675478941101d7983a80a04f8ef2219eee51e1e2e911111539edc7b9`.
- Elevations, beams, supports outside the five registered Junatie piers, parapet profiles, lane markings and lights are visual estimates. The changes do not assert surveyed structural clearances.
- Each flight uses an estimated 44 risers with a continuous walking grade.

## Kuusitie to the turn at Nordenskiöldinkatu

- The local axes are the shared EPSG:3879 metre offsets and the heights use the existing N2000 terrain.

| Extract | Helsinki | OSM |
| --- | --- | --- |
| Kaari | `c4a2c85d8f8f463d4489d309029fa7ae4a6d0f2e42d5f2c92077bce53d06fef0` | `04840b1a2fcb5fb51fc8e0ac83cf72695e5f8d46d0766dce0bf611d97d9e57b4` |

- OSM `w35354657` has a paved cycle crossing and `w58577111` specifies paving stones.
- The kerb profile, track channels, railings, lane offsets and dash rhythm are estimates.
- The width of each planting and the number of bushes are inferred.

## Olympiaranta, the two levels at M1

- The SHA-256 digests of the etela Helsinki and OSM manifests are `b974530564078c1c37663a6507cf3fb62bc4da6d8d15c0cda9e0c607265fc3fe` and `0d792124ce10fb39310bf9cabc50020f40197356e04c95e5ae17eac3169afad7`. The City of Helsinki 2026 orthophoto in the Olympia references, SHA-256 `f9dffe943f68812ad446893928430b52df0cf935fdda2ec69bdfd10f29499e37`, was used for visual comparison only.
- Widths, crossfalls, intermediate heights, linework, stair count, the 0.46 m slab, posts and concealed wall returns are design estimates informed by the DEM, mapped layers, photographs and Olympia planes.

## Lines 11 and 13 at Pasila

- [HSL’s English route guide](https://www.hsl.fi/en/hsl/tram-route-13) confirms the corridor.
- The first command verifies nine planning sheets and caches 38 Helsinki [Kantakartta](https://kartta.hel.fi/) extracts locally. Keep the drawings and maps local.
- Every row gives chainage before extensions, local X and Z, N2000 surface estimate, and a reference to the source group within that route's `levels`.
- Individual way intersections give axes only. These observations lack soffit surveys, so every free clearance is unresolved. OSM layers give ordering only.
- The second is clear in the bridge polygon despite the tram way lacking a bridge tag. Street estimates near +3.4 m replace terrain voids.
- Metro rail height is unresolved.
- [Hermannin rantatie 31519/2](https://paatokset.hel.fi/fi/asia/hel-2021-014026) and [31519/3–6](https://paatokset.hel.fi/fi/asia/hel-2021-004876) show changes since the terrain capture. Street-to-median transfers are approximate.
- [Vallilanraitio 31523/2](https://ahjojulkaisu.hel.fi/9143504F-7419-C8F3-9764-8353E8E00000.pdf) section A shows a 6.90 m tram strip under Hämeentien silta.
- [Vallilanraitio 31523/1](https://ahjojulkaisu.hel.fi/95900866-18DE-C9E6-970E-8353E8700000.pdf) puts the tram near +8.0 m over Kumpulanpuro and +9.6 to +9.7 m under Kumpulantaipaleen ylikäytävä at 3927–3968 m. [The decision](https://paatokset.hel.fi/fi/asia/hel-2022-009541) distinguishes this crossing from the signalized junctions at Jyrängöntie and Mäkelänkatu.
- The DEM catches the decks at approximately +20.9, +29.3, +35.3 and +35.2 m.
- OSM maxheight values of 2.3 m on a service way and 3.8 m beneath Maistraatintori are vehicle restrictions. Exact clearances remain unknown.
- The [2016 Haakoninlahti plan](https://www.hel.fi/static/hkr/nahtavilla/030516/30094_100_Haakoninlahdenkatu_koostepiirustus.pdf) shows the terminal loop near +3.6 to +4.3 m. Treat these as low confidence until a newer as-built survey is available.

## Pasila on the southern circuit

- At western Opastinsilta the plan of Opastinsilta 12 (b739658, RATU 3983) includes the elevated connector. The office interior and onward passage through the building remain unverified.
- The southern normalized buildings.geojson SHA-256 is `1326c4c50564577173641e10afaad533c379391e284960cb20a5276d98d495ae` and buildings_lod2.npz is `ebb5a7c058da8e7e87e312a2627dccdee18aeea88206b59515dbf529c7025ce5`.

## Pasilansilta and Pasila station yard

- The [survey](#lines-11-and-13-at-pasila) and [controls](../compiler/overrides/13.json) identify the span at unextended 13-0 metres 4933.72–5240.53. Rows store eastward u, thirteen cross-section positions in v, their N2000 heights and the edge of the level entrance apron. The outer contour and strips approximate the outline, w1134268524/5 boarding islands, w881014883 and w729234421 cycleways and w1206074174 sidewalk. Their widths and markings are interpretations.
- The [compiler](../compiler/pasilansilta.py) retains OSM way chains for twelve heavy rail tracks, five platform islands, four lower paths, Veturitie including its roundabout and the separate deeper tunnel. The tunnel at +10.4…11.3 m is an estimated buried section without accessible portals. No surveyed clearance is implied.
- Across 48 intersections the minimum estimated distance from railway railhead to a conservative rib underside was 6.54 m.

## Stops and signs

- [Yle’s Töölön halli photograph](https://yle.fi/a/74-20181553) shows the yellow tram silhouette plate, bilingual stop names and code, zone band, separate white route slats and dark green rooftop frame. [Kalevankatu detail](https://ocsc00skc0wokcs8kw8g8k84.geohints.com/storage/signs/sign_4242.jpg) shows the stacked pole arrangement. The platform number uses space occupied by branding on the reference.
- [Teleste’s light-rail display photo](https://mb.cision.com/Public/15775/3858682/97e0686f1a8c9b39_org.jpg) informed the blue field, inset clock and enlarged first departure. The game uses the stop name in the header and omits the onward stop diagram because the departure feed contains no onward times. This combines Helsinki street tram signage with newer light-rail screen styling.
- [WSP Design Studio 2026, Kruunusillat, väyläarkkitehtuuri](https://www.wsp.com/-/media/service/finland/documents/portfolio_wsp_design_studio_2026.pdf#page=72) describes slender steel, glass wind protection, planted roofs, wooden seating and leaning supports, and real-time information at Korkeasaari.
- [City project illustration of Mischan ja Maschan aukio](https://kruunusillat.fi/content/uploads/2021/02/korkeasaari_ilmakuva_hki_wsp.jpg) informed the long light fascia and open sightlines. This is a concept view.
- [HSL passenger guidance](https://www.hsl.fi/en/travelling/at-stop-or-station) explains the stop number. [Kaupunkiliikenne on tram stops](https://kaupunkiliikenne.fi/en/transport/by-tram/tram-stops-and-tracks/) describes two arrivals and timetable estimates. All shapes, the tram pictogram and blue bilingual graphics are original procedural interpretations. Exact as-built dimensions, finishes and sign layouts remain unverified.

## Hakaniemi shore

- The Helsinki [Hakaniemensilta decision and approved drawings](https://paatokset.hel.fi/fi/asia/hel-2021-009898/7cf8a41c-b854-4490-b53b-52341e0ee309) include the [street drawing](https://ahjojulkaisu.hel.fi/8674EFC7-BACB-CD77-9787-7D32DEF00000.pdf) and [section](https://ahjojulkaisu.hel.fi/C7E2ADE5-2298-C5B4-95BB-7D32E0E00000.pdf). Use the [Hakaniemenranta and Merihaansilta plans](https://paatokset.hel.fi/en/node/23275) for the tram crossing and its transition to the shore. In N2000 metres the controls are approximately +4.7 at the tram crossing, +2.8 at the lower path abutments, +6.9 at the deck above the terrace and +8.2 at the road crest. Interpolation, structural thicknesses, ramps and support spacing are estimates. These are planning documents. They do not establish the as-built elevations at every point. No PDFs or aerial pixels are included in a game package.

## Retaining walls and courtyards

- No repair is made by this audit. The surveyed wall at the corner `(5750.79, -733.22)` includes a triangle with vertical-normal ratio 0.076 (wall gate 0.04); matching the remaining simple-floor edges manually does not make the entire house eligible, because the steep upslope also exceeds the compiler's burial and crossfall gates. Confirm the low-side support against source/site evidence before adding a local side treatment. Do not raise or flatten the slope to conceal the opening. The [Isosaarentie 8 permit 49-0747-24-A](https://ahjojulkaisu.hel.fi/D63C47E2-8D89-CB0F-AC40-8F194A600000.pdf) specifies a shared structured courtyard at +9.45 m and garage at +6.10 m, plus landscaped cuts along retained rock. Those designed levels establish why bare-ground readings alone cannot identify load-bearing surfaces, but do not establish the as-built detail of the low meadow edge.
- The [building permit 45-2288-21-A](https://paatokset.hel.fi/fi/asia/hel-2021-008818) and the [Anttinen Oiva elevation drawings](https://ahjojulkaisu.hel.fi/FCCBA977-72DC-C707-9724-7BF2F3C00000.pdf) show a raised garden over a parking level, a west stair and a closed solid base at its side (PDF pp. 4, 9–11). A [February 2024 photograph by Tuula Sipilä, Helsinki City Museum](https://hkm.finna.fi/Record/hkm.231eb796-f9d0-428e-b782-4bfd156aa610) shows the built stair and retaining base. Do not repair courtyard probes against bare ground; the yard and its stair are real changes of level.

## Street surfaces to check

- **Reposalmentie at Laajasalontie**, 10.2 m from line 12. At [node 8790243627](https://www.openstreetmap.org/node/8790243627) (5815.260, −925.155), the western approach [1158815079](https://www.openstreetmap.org/way/1158815079) is a two-lane asphalt tertiary road. From the node towards the west, the first two probes hit setts, the next four hit meadow and the remaining five hit asphalt. Its component is separate from 1171050078, 1204014481 and 1217137527. Check the planned carriageway alignment before filling this strip. A parallel road may have moved.
- **Svanströmintie at Renvallinkuja**, 53.6 m from line 12. At [node 30562545](https://www.openstreetmap.org/node/30562545) (5546.152, −550.402), the western [1005546551](https://www.openstreetmap.org/way/1005546551) crosses meadow around (5541.86, −552.07) between asphalt samples. The eastern 210066055 and southern 288525382 remain joined. All three are mapped residential asphalt. Check for a narrow seam across the western throat.
- **Fabianinkatu**, 36.3 m from line 12. On [339719038](https://www.openstreetmap.org/way/339719038) at (164.788, −276.328), the three roadsetts probes read 5.324, 4.660 and 4.291 m. That is 36.9% across 2.8 m. The adjacent concrete carriageway 1549413247 also slopes severely. Inspect the separation of levels before smoothing.
- **Hallituskatu**, near [node 74764327](https://www.openstreetmap.org/node/74764327). Asphalt on [75625515](https://www.openstreetmap.org/way/75625515) rises from 7.153 m at (592.704, −21.860) to 7.626 m at (593.690, −21.920), a 47.8% grade. Check in both directions. This is 534 m from line 12.

- The ground layer drew [OSM way 1315144978](https://www.openstreetmap.org/way/1315144978) as concrete paving slabs. Its tags specify an asphalt sidewalk. The fallback in `osm_surface` recognized setts and loose surfaces but lost the asphalt finish. Ground-level ways with `highway=footway`, `footway=sidewalk` and `surface=asphalt` now use asphalt pavement (23). The same buffered geometry, source ID and priority 7 remain. Covered, indoor and elevated ways are excluded. Existing bridge, tunnel and area handling runs first.

## Tram signals

- [Finnish Road Traffic Act, annex 2 item 8](https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2018/729) and [Traficom drawing 12-5](https://www.finlex.fi/api/media/authority-regulation/535793/media/LIITE%2012%20Liikennevalojen%20mitoitus.pdf?timestamp=2025-04-16T17%3A36%3A48.000Z&typeDiscriminator=traficom-transport-rail#page=6) informed the white S, bar and forward arrow. The 210 mm aperture, 25 mm strokes and 150 mm bar follow the drawing. The procedural masks approximate the contours. [Helsinki photo pair in Lantto](https://www.theseus.fi/bitstream/handle/10024/159384/ON_Lantto.pdf?sequence=1#page=72) confirms the vertical order. Reviewed through the indexed photo descriptions after direct PDF download returned HTTP 403. No photographs are shipped.
- [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). The bounded EPSG:3879 features extract preserves traffic_signals but filters other tags, including traffic_signals:direction and most railway signal details. The source PBF also had only highway=traffic_signals and traffic_signals=FI:8 on these five nodes. Neither ordinary traffic lights, railway main signals nor pedestrian crossing tags prove a tram head.
- [City of Helsinki, Urban Environment Division, junction register](https://avoindata.suomi.fi/data/en_GB/dataset/helsingin-liikenne-ja-varoitusvaloliittymat/resource/d869cd3e-adfb-43a0-abe8-a919a8e068dc), [regional attribution and CC BY 4.0](https://avoindata.suomi.fi/data/fi/dataset/helsingin-espoon-ja-vantaan-liikennevaloristeykset). WFS Liikennevalot_piste.533, number 655, updated 2026-12-10, says **Rakenteilla** (under construction). The register corroborates the junction only. Its point is not a lamp position. No pole-level WFS layer was found. The compiler joins this record to the two reviewed upstream OSM nodes on the actual rail walks, rejects drift and records SHA-256 for the manifest, paths, local tile, rail walks, register and active OSM extract.

## Lines 5, 7 and weekend service

- The owner saw an X54 on 4 and asked about 5. [Raitio’s fleet record](https://www.raitio.org/metro/helsinki/kalusto/kloy-moottorivaunut-630-652/) shows both, including 648 on 5. This establishes examples of service. It gives no frequency or basis for assigning 5T. Keep Valmet on both lines. For acceptance, check the swept body, all five doors, both jambs of each door, clear walking space, crossing offsets and forward handoffs in both directions. They do not establish public release status or accessibility in Helsinki.

## Line 9 and Pasila hill

- In the completed Kaari city, call `ysi.square` before fitting any route. The old terrain dipped to a lower construction level under the plaza, pulling the loop down to +33.3 m. The [Helsinki plan for Ilmalantori](https://paatokset.hel.fi/en/case/hel-2018-012556?decision=74778ba5-c651-4af3-a02c-8dc30eeaf744) puts the public square at about +40 m. Use its mapped pedestrian outline w457493348 and the southern Ilmalankuja tie-in. The +40.37 m datum at (−1424, −4110) and gentle drainage slopes are fitted to intact paving samples. Leave the lower road and water alone and feather dry ground over nine metres. The platform positions and paths in plan stay fixed.
- For reference see the [HSY history and aerial photograph](https://vesihistoriikki.hsy.fi/1900/1950-luku/1957/), [Helsinki's study, p. 19](https://www.hel.fi/static/public/hela/Kaupunginhallitus/Suomi/Paatos/2011/Halke_2011-10-24_Khs_37_Pk/1CD37FFE-7C16-4B5B-9AE2-CE5FA3049CAA/Liite.pdf#page=19) and [Tuula Sipilä's views from Ilmalantori](https://riveri68.blogaaja.fi/2024/12/02/katselmusta-helsingin-vesitorneihin-valokuvien-kautta/). These informed the solid upper courses, recessed offices, parapets and stair layout. The game contains original geometry. The reservoir soffit at +55.58 m is an approximate fit to the old section, with the modern survey taking precedence for the roof. Window spacing, plant rooms, gates and railings are interpretations.

## Line 15

| Stop | Building ID | Owner cell | Reference and model detail |
| --- | --- | --- | --- |
| Leppävaaran asema | bhsy1003715918 | -39_-29 | [Sello](https://www.ncc.com/our-projects/shopping-centre-sello/). Pale panel bands, dark bays, glazed shopfronts and raised letters on two red entrance pylons. |
| Aalto-yliopisto | bhsy101792024N | -36_-10 | [Väre and A Bloc](https://www.sttinfo.fi/tiedote/69503179/otaniemen-palvelutarjonta-mullistuu-kauppakeskus-a-bloc-avautui-aalto-yliopiston-kampukselle?publisherId=37936456). Brick fins, tall window openings and a glazed corner at the station. |
| Maunula | bw459827472 | -4_-36 | [Maunula-talo](https://www.finnisharchitecture.fi/projects/maunula-community-centre). Timber battens, dark upper ribbons and a low lit canopy facing the street. |
| Viikin tiedepuisto | bw8059222 | 19_-34 | [Infokeskus Korona](https://www.ncc.fi/media/pressrelease-container/2022/29e4eb18c3ec38da/). Faceted blue glass, horizontal rails and a pale directory blade. |

- [VR](https://www.vr.fi/rautatieasemat-ja-reitit/huopalahti) identifies the Eliel Saarisen tie entrance. [HSL’s 2020 diagram](https://www.hsl.fi/sites/default/files/uploads/huopalahti_700x1000_022020.pdf) predates the tram. The local geometry uses the saved OSM extract above and [Helsinki street and terrain data](surveys.md#line-12-municipal-data).

| Site | Street treatment and evidence |
| --- | --- |
| Hevosenkenkä 3, Leppävaara | [RHG exterior](https://rhg.fi/toimitilat/espoo/hevosenkenka-3) shows red masonry bands, a glazed vertical bay and a silver cap. HSY combines the lower wings and tower in one tall extrusion. Their real roof steps remain missing. The lobby is projected to the nearest street face because the mapped entrance lies inside this footprint. |
| Biokeskus 1, Viikinkaari 9 | [University entrance photo](https://tilavaraus.helsinki.fi/fi/viikki) shows tall glass with projecting supports and dark bands. The main entry follows the uphill path at 8.24 m. Side entrances descend to the tram side. |
| Veterinary Teaching Hospital, Koetilantie 4 | [University hospital photo](https://tilavaraus.helsinki.fi/fi/viikki) shows pale slabs above a darker base with narrow lights. The indented wall follows the tracks. The main entrance faces the return, away from the straight cab view. |
| Ogeli, Kylänvanhimmantie 29 | [Centre gallery](https://www.ogeli.fi/) shows pale tiles, blue window strips, raised red letters and a glass atrium with red trim. The smaller tenant panels are colour strips. |
| Itäkeskus metro | [Kaupunkiliikenne](https://kaupunkiliikenne.fi/kaupunkiraidehankkeet-ja-kunnossapito/itakeskuksen-metroaseman-kunnostus/) and the [station plan](https://storage.googleapis.com/cc-downloads/itis-jlt/It%C3%A4keskuksen_JLT_kilpailuohjelma_.pdf#page=23) inform the red steel, braces and glazing. The doors follow the two recessed entrances. The hall is at grade in this pack. Tree crowns intrude in the walking view. |

## Crossings and stairs

- [Helsinki's crossing guidance](https://kaupunkitilaohje.hel.fi/kortti/suojatiet/) specifies traffic-parallel white bars and gaps of 0.5 m. Use a nominal 3 m crossing width where the map has none, minimum 2.5 m or 4 m above 50 km/h. The [tram crossing guidance](https://www.hel.fi/static/liitteet/kaupunkiymparisto/julkaisut/aineistot/aineistoja-05-21.pdf#page=12) distinguishes an unpainted track crossing from a zebra. Suppress isolated beds even if classed as road. A shared street needs an ordinary municipal carriageway and a parallel road on the tracks. Preserve railcross pavement, islands, platforms and kerbs. Only use fallback OSM roadway outside conflicting municipal coverage.

## Other pinned inputs

| Input | SHA-256 |
| --- | --- |
| Extent buildings GeoJSON behind the line 15 sites | `fbe1b97b7ebe1edcaf64f0209fee1fb8b12414ea433a5593af15dd02b0229933` |
| Expanded OSM features behind the line 15 walks | `58ff6637c5f8ea2c9719399c2360f754ed3114940aa7b73ae2d7d15a20c5d885` |
| `osm/features.jsonl` behind the zebra crossings | `495f0fba026deb2f61b5bf161beff8d008618dbd7b91abdf46957687fac104d8` |
| `extent/manifest.json` behind the first western Metro fit | `8da94170a72987ddbe90fe70b889f6c1d50c4dae669df1d89d25ab716a252b66` |
| `extent/helsinki/raw/terrain.tif`, the same | `ec1eb610ff4e44283fa6fc3fbebcf199217a820b7616ae2b768683d0644c06d5` |
| `extent/helsinki/normalized/water.geojson`, the same | `ab1ceceb4184a73442c6d42e525633b97a11d06c518870d869c542e09bec51ac` |
