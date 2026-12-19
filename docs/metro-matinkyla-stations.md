# Platform halls west of Tapiola

The owner requested HSL station diagrams and photographs for each station. These notes cover the platform level only. The three 90 m island polygons in the local extension pack set the position, taper and elevation. The models estimate ceiling heights, finishes and furniture from photographs. The diagrams establish connections, not dimensions. All three are in zone B. Photo dates below refer to the operator's upload folders unless stated otherwise.

## Urheilupuisto / Idrottsparken · 2000104

[HSL, 11 August 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/urheilupuisto_865x1180_11082025.pdf) shows the island running west to east with the westbound track on the north. A and B share the west ticket hall at street level. Escalators lead up from the west end and the lift is farther west. C has a separate lift and return flights of stairs to the east. The [operator](https://www.lansimetro.fi/asemat/urheilupuisto/) also links an older 2023 map.

- [Train and platform, April 2019](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/39560097872_498bcab98f_o.jpg), [reverse view](https://hkp.fi/wp-content/uploads/2015/03/190123_Jousenpuistonkatu_2_003.jpg) and [HKP side elevation](https://hkp.fi/wp-content/uploads/2015/03/190123_Jousenpuistonkatu_2_008.jpg) show the round white columns, suspended rings, dark joints and the turn of the white panels above the track signs.
- [Entrance](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719043038_fab638db33_o.jpg), [hall](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/39560092472_277e1c59d3_o.jpg) and [escalator bank](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719043508_083d3ba9fb_o.jpg) show the cantilever and blue wall. Check the C interior and stair landings before extending the model.

## Niittykumpu / Ängskulla · 2000105

[HSL, 14 August 2023](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/niittykumpu_865x1180_14082023_4kpl.pdf) shows two paths from level −3. At the southwest end, escalators turn at −2 before the longer climb to the −1 ticket hall. The northeast bank and lift connect to that same hall. B approaches via the underpass, C via the southern street entrance and A via the shopping centre. Follow the lift symbols on the east side for the step-free route between −3, −1 and street level.

- [Train, seats and paired lights, April 2019](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719039208_3f06a3aa70_o.jpg), [HKP glazed stair enclosure](https://hkp.fi/wp-content/uploads/2015/03/NIK-porrasaula.jpg) and [view from the escalators](https://hkp.fi/wp-content/uploads/2015/03/NIK-laiturille.jpg) show the pink and green walls against black. The model puts green on the south side. Confirm this orientation and the enclosure setback with current train views.
- [A doors](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/39560096572_9aca2b1835_o.jpg), [hall](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719039348_d70bae148f_o.jpg) and [lift beside escalators](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719041718_171fdaff88_o.jpg) document the upper levels. See the [operator](https://www.lansimetro.fi/asemat/niittykumpu/) for access updates.

## Matinkylä / Mattby · 2000106

[HSL, 17 June 2024](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/matinkyla_865x1180_17062024.pdf) and the [operator](https://www.lansimetro.fi/asemat/matinkyla/) put D at Tynnyritie and E at Suomenlahdentie to the west. Escalators and lifts reach the intermediate corridor from platform −2, with a second climb to street level. The eastern lift and escalators reach the ticket hall by Iso Omena, with subsequent links to A, B and the bus terminal at C.

- [Platform looking west, March 2020](https://www.lansimetro.fi/wp/wp-content/uploads/2020/03/24721513967_b47704ebe7_h.jpg), [train side, April 2019](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719051378_16d8c9919a_o.jpg) and [HKP centreline](https://hkp.fi/wp-content/uploads/2015/03/MAK-laituri.jpg) show the white folded aluminium vault opening into dark diamonds above the centre.
- [West doors](https://www.lansimetro.fi/wp/wp-content/uploads/2020/09/matinkylan-lantinen-sisaankaynti-metrolaiturilta.jpg) and [west escalators](https://www.lansimetro.fi/wp/wp-content/uploads/2020/09/matinkylan-lantinen-sisaankaynnin-liukuportaat.jpg) from September 2020 distinguish this end from the [yellow east lobby](https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/24721512837_6649437b6c_o.jpg). Verify lift offsets and the actual perforation pattern before detailing these approaches.

## Local verification and limits

Run `npm run build` then `node --test tests/metro-espoo.test.mjs tests/metro-halls.test.mjs tests/metro-stations.test.mjs tests/metro-wayfinding.test.mjs tests/metro-west.test.mjs`. The taper fixture checks the boarding edges, ceiling and train clearance. On the local extension pack, upward rays every metre within 44 m of each stop on the centreline and 1.55 m either side hit the hall above 4.84 m relative to rail in all 1,584 samples. The lowest hit was 5.96 m at Matinkylä.

For the software WebGL comparison use high detail, 720 × 400, 67° vertical field of view, 1.65 m eye height, 5 m in from either end and 2 m from the adjacent right-hand edge. Look 19 m ahead toward 3.55 m height and 1.6 m right of centre. Check both ceiling transitions and both boarding strips.

The extension pack has no entrance records for these stations. End screens and lift doors indicate the approaches only. Walkable passageways, intermediate halls, street doors, lift operation and accessible route checks remain open. No photo assets are included.
