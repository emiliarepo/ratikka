# Kivenlahti / Stensvik A

The [HSL asemakartta](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kivenlahti_865x1180_14082023.pdf) prints **12 August 2024** despite its filename. North points left and slightly up in the perspective. Use the street plan for orientation. The [operator](https://www.lansimetro.fi/asemat/kivenlahti/) lists Meriusva 7 at Kivenlahdentori as the public entrance and still describes the west entrance as closed.

From A on level 1 walk northwest past the readers and descend to −1. Turn toward the westbound end of the building and descend to the east end of M. Cross the island for either boarding side. The step-free route follows the gallery beside the upper bank to two through lifts. Both bypass −1 and open toward the island via a long lower corridor. No separate public fixed stair is shown. The WC belongs on 1. The WC interior is unmodelled.

## Reference views

The [ALA gallery](https://ala.fi/work/kivenlahti-metro-station/) includes the [site plan](https://ala.fi/wordpress/wp-content/uploads/2022/12/AR-KIL-SITE-PLAN-_1_2000_NO-TEXT_uusi-300x212.jpg) and [long section](https://ala.fi/wordpress/wp-content/uploads/2022/12/AR-KIL-MAIN-SECTION_1_1000_uusi-1024x724.jpg). The section shows both ends and only the longitudinal projection. Follow the HSL turn and mapped second flight. The [2012 project plan, PDF pages 59–62](https://www.lansimetro.fi/wp/wp-content/uploads/2017/03/1_matinkyla-kivenlahti_metro-hankesuunnittelu_web.pdf#page=59) predates the present entrance arrangement.

Compare these 2022 gallery and operator views before activation. Months in the image URLs are upload dates.

- [Street canopy](https://ala.fi/wordpress/wp-content/uploads/2022/07/31A1747_screen-214x300.jpg), [plaza](https://ala.fi/wordpress/wp-content/uploads/2022/07/31A2119-Pano_screen-300x134.jpg), [reverse facade](https://ala.fi/wordpress/wp-content/uploads/2022/07/31A2143-Pano_screen-300x132.jpg) and [street doors](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahdentorin-sisaankaynti.png).
- [Readers and perforated ceiling](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-kivenlahden-metroasema_MG_2441_screen-300x200.jpg), [upper comb facing out](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahdentorin-liukuportaat2_netti.png) and [lift approach beside glass](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahdentori-kulku-hisseille_netti.png).
- [Incline](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahdentorin-liukuportaat_netti.png), [three lanes](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-kivenlahden-metroasema_MG_2398_screen-300x200.jpg), [turn](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahdentorin-valitaso_netti.jpg) and [reverse landing](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-kivenlahden-metroasema_MG_2412_screen-197x300.jpg).
- [Island](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahden-asemalaituri_netti-1.jpg), [opposite end](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahden-asemalaituri_netti.jpg) and [train side](https://ala.fi/wordpress/wp-content/uploads/2022/07/31A1847_screen-300x214.jpg). Close reverse views of the lower lift doors, cab views and tunnel mouths remain unverified.

### Lift direction and thresholds

The operator’s upper comb photo shows the readers beyond the glass guard. The lift approach photo shows an ↑ M sign with lift and wheelchair symbols beside that guard. Keep M on the hall approach. From the island, follow the accessible A signs along the corridor to either car. HSL shows a direct connection between 1 and M. The island photo is too distant to read the lower signs, so their wording follows the route. Neither the map nor these photos confirms the exact door faces or sill heights.

At both landings the shared lift supplies floor support just beyond the car. Apply the local jamb clearance first. In the CPU walk test, approach each side of each doorway at 0.50 m and 0.70 m from centre. The first path reaches the sill and the second must stop short. These offsets test the model, not surveyed dimensions.

## Fit and integration

Use the packed 2000111 island. Its east edge midpoint is (−17156.792, 1572.067) in local east and south metres. In the perpendicular frame, extent OSM door 8592065117 is near (33, 39.5) on building 925828083. Lift nodes 10188456677 and 10188456701 are near (22.3, 0.4) and (22.5, 4.6). Ways 1113636369–71 and 1113636379–81 give approximately 24.5 and 26.6 m of horizontal travel. Ways 1113636374–78 give the landing turn. The model regularises the banks to 25 and 28.55 m with 1.8 m lane pitch. M at −24 is a design height. A at +10.34 uses the pavement estimate below. The nearby L4131E terrain varies from about 10 to 17 m. Do not infer surveyed thresholds from it. The −8.05 m landing, mirrored door faces, widths and two-up assignment are estimates. Accounting for the flat combs and transitions gives 34.92° and 34.86° on the straight portions.

### Street approach

Extent OSM footway 1118903498 connects door 8592065117 (−17145.859, 1622.346) to plaza node 10235694027 (−17157.240, 1635.731). To reproduce, sample the containing pixels of MML L4131E after converting the local line from EPSG:3879 to EPSG:3067. At 0, 2, 4, 8, 12 and 17.57 m from the door the 2 m grid gives +10.588, +10.304, +10.341, +10.211, +10.114 and +10.130 m N2000. The grid at the door is 59 cm above the original +10 design floor. Two metres inside along the facade normal the centre pixel reads +16.03. At two and four metres outside it reads +10.30 and +10.29. The edge pixels mix the hillside with the approach. The photos show a flush sill. Use +10.34 as a pavement estimate and allow the terrain cut to remove the high edge cells. The finished sill remains unsurveyed.

The upper bank starts 55 cm farther into the landing to preserve the top comb and keep the straight incline below 35°. The plaza drops 21 cm over 17.4 m perpendicular to the glazing, about 1.2%. Its outer edge passes through the footway node 2.43 m off centre. The 6.4 m paved strip, tactile guide, 3 m clear doors, 2.5 m vestibule and 3.7 m canopy projection are estimates. The ALA canopy image shows a perforated underside and slim fascia. The operator’s entrance image shows dark transoms, pale sliding frames, paired bands of dots and bilingual lettering. The inner screen and its returns use the outer door alignment. The number of opening leaves and the exact positions of the inner frames need a reverse view.

### Station-local fit

`fitKivenlahtiStreet` takes the station, quality, surface key and hydrated tile `-90_8`. It checks the ten mapped corners and two height levels of the 28-face extrusion, wall ownership, the graded approach and triangle clearance. It trims only the render mesh of `bw925828083`. The original walls stay in place for ordinary city movement. The portal supplies support across the sill and checks both glazed screens. Missing or incompatible tiles return the closed room and a reason. The shared loopback ride still uses the closed room.

After compilation run `KIVEN_CITY=/path/to/city node --test --test-concurrency=1 tests/metro-kivenlahti-access.test.mjs` to replay the packed tile. Without that variable the same walks use an extrusion of the mapped outline on flat +10.13 terrain. Check the actual shell, pavement seams and canopy from the plaza before activation. The source window and CPU fixture do not verify the packed tile or the rendered street.

### Local QA ride

On the [Kivenlahti loopback ride](../../../docs/metro-finnoo-access.md#kivenlahti-loopback-ride), use `?qa&west=kivenlahti`. The stage mounts A after Espoonlahti. Only the mapped room opens the east screen, from −7.9 to +6.2 m below the 4.19 m lintel. The west screen and street doors stay closed.

After compiling, run `node --test --test-concurrency=1 tests/metro-{ala,kivenlahti-access,espoonlahti-access}.test.mjs`. At 15 and 60 Hz the CPU tests traverse both banks and both through lifts. A separate journey uses the packed island corners and a synthetic M1 schedule. Alight, walk through the east screen, ride to 1 and back, then return to the same door and board the next departure.

Repeat in the client with the verified supplement. Compare both platform ends, lift approaches, the turn at −1 and the readers with the views above. Inspect tunnel clearance from the cab and the train side. Check the packed plaza before enabling any street crossing.
