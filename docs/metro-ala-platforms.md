# Soukka, Espoonlahti and Kivenlahti platform halls

The [rail supplement](metro-kivenlahti-track.md) supplies the four corners, taper and design level of each island. Local x increases towards Matinkylä. HSL's diagrams establish connections only. All three printed maps are dated 12 August 2024 and show zone C. The links below come from the operator pages. The operator images are from its August 2022 collection and the ALA photographs from its December 2022 collection. These are publication months.

The model ends at the screens. There are no playable exits, stairs or lifts. The ceiling heights, lamp positions, furniture spacing and door widths are visual estimates. The signs use station names without exit directions. Verify current signs and passenger views, the tunnel lips from a moving train and each accessible route before extending the model outside the island.

## Soukka / Sökö

The [HSL map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/soukka_865x1180_12082024.pdf) and [operator](https://www.lansimetro.fi/asemat/soukka/) place Yläkartanontie C at the northwest end. Its escalators and inclined lift lead to an intermediate landing with a short descent to the platform. At the southeast end four lifts serve Soukantori A on level 2. From Soukantie B on level 1 first take the stairs or a separate lift to A.

- [ALA](https://ala.fi/work/soukka-metro-station/) shows the [pavilion](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_0964_screen-300x200.jpg), [bronze landing](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_1786_screen-300x200.jpg), [train side](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_1681_screen-1024x660.jpg) and [undulating light grid above the benches](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-soukan-metroasema_MG_1705_screen-300x200.jpg).
- Compare Länsimetro's [platform edge and dark walls](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/soukka-karuselli-02_netti.png), [C escalators](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/soukka-karuselli-04_netti.png) and [lift bank](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/soukka-karuselli-06_netti.png).

## Espoonlahti / Esboviken

The [HSL map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/espoonlahti_865x1180_12.08.2024.pdf) and [operator](https://www.lansimetro.fi/asemat/espoonlahti/) show lifts and escalators at both ends into Lippulaiva. The northwest end serves Espoonlahdentori, the bus terminal and C–F. The southeast end serves Solmutori A/B.

- [ALA](https://ala.fi/work/espoonlahti-metro-station/) shows the [central blue lanes](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-espoonlahden-metroasema_MG_2472_screen-300x200.jpg), [side view](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-espoonlahden-metroasema_MG_2475_screen-1-1024x683.jpg), [upper landing](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-espoonlahden-metroasema_MG_1978_screen-300x200.jpg) and [bus connection](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-espoonlahden-metroasema_MG_2775_screen-300x200.jpg). [Lindner](https://www.lindner-group.com/en/references/metro-station-espoonlahti) describes the tilted chrome. Static facets approximate the reflections. The light and sound artwork is omitted.
- Länsimetro's [west screen with bus numbers](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/espoonlahti-karuselli-03_netti.png) has red then blue frames when facing west. The [east screen](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/espoonlahti-karuselli-02_netti.png) has blue then yellow. Follow the [blue paving stripe](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/espoonlahti-karuselli-01_netti.png) between the two escalator banks.

## Kivenlahti / Stensvik

The [HSL map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/kivenlahti_865x1180_14082023.pdf) prints 2024 despite the filename. Only Kivenlahdentori A at the east end is shown. Take the lift to the platform or use the escalators via the intermediate landing. The [operator](https://www.lansimetro.fi/asemat/kivenlahti/) says the west entrance remains closed, so its screen has no passenger doors.

- [ALA](https://ala.fi/work/kivenlahti-metro-station/) shows the [pavilion](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-kivenlahden-metroasema_MG_2601_screen-300x200.jpg), [hall](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-kivenlahden-metroasema_MG_2441_screen-300x200.jpg), [intermediate landing](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-kivenlahden-metroasema_MG_2424-Pano_screen-300x240.jpg) and [unequal pendant drops](https://ala.fi/wordpress/wp-content/uploads/2022/12/SS-2022-kivenlahden-metroasema_MG_2357_screen-1024x683.jpg).
- Compare Länsimetro's [light walls above the name band](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahden-asemalaituri_netti.jpg), [opposite angle](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahden-asemalaituri_netti-1.jpg) and [lift approach](https://www.lansimetro.fi/wp/wp-content/uploads/2022/08/kivenlahdentori-kulku-hisseille_netti.png). Kalle Mustonen's Kulkijat sculptures are omitted.

## Local checks

Run `npm run build && node --test tests/metro-ala.test.mjs tests/metro-espoo.test.mjs`. Both quality levels use the packed corners. Rays check the floor, roof and train clearance on both sides at nine sections.

With temporary registration in the client station builder, render each high-detail hall at 840 × 480, 67° vertical field of view, near/far 0.1/250 m, antialiasing off. From each end face inward at eye height 1.65 m. Start 5 and 6.5 m from the end at 2.5 m off centre, then 7.5 m in at 1.62 m beyond the edge. Use positive z facing east and negative facing west. Aim 27 m ahead at 2.5 m height and 80% of the starting lateral offset. Comparing LESS and LEQUAL gave 0–6 differing pixels per frame across 18 WebGL views. Thin light fittings still show isolated edge differences. This check excludes tunnel meshes, trains, shadows and street transitions.
