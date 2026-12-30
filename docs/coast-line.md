# Coast line and the main line north

Use this when you work on the railway from Huopalahti to Kauklahti ([#769](https://github.com/emiliarepo/ratikka/issues/769)) or from Hiekkaharju to the map edge ([#775](https://github.com/emiliarepo/ratikka/issues/775)). It holds the evidence, checked on 22 December 2026, and the build plan. [Steps](#steps) shows how far the work is.

The line west of Leppävaara is being widened from two tracks to four [until 2029](https://vayla.fi/en/espoo-rail-line). The two present tracks run normally, so the game gets those two and the normal timetable all year. Leave a new track out until trains use it. Check the date of every photo and plan: the side platforms at Kera, Koivuhovi and Tuomarila are gone.

## Station maps

From the [HSL station directory](https://www.hsl.fi/matkustaminen/reitti_ja_asemakartat). The date is the one printed on the map. HSL keeps the rights to the artwork, so the files stay out of Git. HSL's current map decides the layout.

| Station | Printed date | SHA-256 |
| --- | --- | --- |
| [Valimo](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/valimo_700x1000_15082022.pdf) | 15.08.2022 | `2444466d7bd5b7d7f5894af2f6132e10e2c03238ffa878875642be2fbee8859d` |
| [Pitäjänmäki](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/pitajanmaki_700x1000_11082025.pdf) | 11.08.2025 | `45e61a5d70957c3e093be4f4bba3736b9507ed10e97dc84e1914b11d61296b10` |
| [Mäkkylä](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/makkyla_700x1000_11082025.pdf) | 11.08.2025 | `ad8cb72012da5c646c0c902fe25fcfd00b017824d5d88e16caf6c98ae99e830f` |
| [Leppävaara](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/leppavaara_700x1000_07_2026.pdf) | 07/2026 | `b286cf1fd116979b91f8be20f0d2e63fa74d5699cd98e08d782f850ef54a9d99` |
| [Kilo](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/kilo_700x1000_27.7.2026.pdf) | 27.07.2026 | `b2e0bddf44e99b5525faebf6af5534960e7e05eb39e8082ea91a605e9cb38ad0` |
| [Kera](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/kera_700x1000_01.10.2026.pdf) | 01.10.2026 | `6f62e0537e450a86784dca6bf5251970f1d1c7d3f22c56427fcb83e0a59ffd4d` |
| [Kauniainen](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/kauniainen_700x1000_1.10.2026.pdf) | 01.10.2026 | `3d3521bf96c97acf950597096c8d9faf419232544a5d4adab1d58ba406acd64a` |
| [Koivuhovi](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/koivuhovi_700x1000_01.10.2026.pdf) | 01.10.2026 | `fce80ecc7176714c49ab2a53c6f3543cee6f0d457a0cf560d607e73dea305960` |
| [Tuomarila](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/tuomarila_700x1000_04102026.pdf) | 04.10.2026 | `d2b59e881f7fad1b75858faefa0e91b53caff3f9abeb0bd074807708da89c96e` |
| [Espoo](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/espoo_700x1000_05.10.2026.pdf) | 05.10.2026 | `1873da690ec706e4396573e6ace369c5058b8c3bca50ecab8893638d711f59ed` |
| [Kauklahti](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/kauklahti_700x1000_10.8.2026.pdf) | 27.07.2026 | `a53b7abee8b79f99491cbb5b055020223a7c6cd9547f327b871f7349a054ec54` |
| [Koivukylä](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/koivukyla_700x1000_10.8.2026.pdf) | 10.08.2026 | `051906a7786a8542ba0ae41882a7d8a1126f0df565a31dbe62e087c0f240302a` |
| [Rekola](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/juna-asemat/rekola_700x1000_072026.pdf) | 07/2026 | `cc9686424693da51fc06a9d559e0fc0940eefc1fdc6e7dde32729b70737fa073` |

## Layout today

Platform numbers follow HSL and count from north to south on the coast line. "Island 3/4" is one platform between tracks 3 and 4.

| Station | Platforms | Ways in, lifts and stairs | Work sites |
| --- | --- | --- | --- |
| Valimo | Island 3/4. Tracks 1 and 2 pass. | Underpass Valimopolku with stairs and one lift. Ramp to Voimapolku in the north. | None on the map |
| Pitäjänmäki | Island 3/4. Tracks 1 and 2 pass. | West: footbridge with stairs and a lift. East: stairs from both sides of Pitäjänmäentie, which runs under the tracks. | None on the map |
| Mäkkylä | Island 3/4. Tracks 1 and 2 pass. | West underpass with stairs and a lift. East underpass with a ramp to the platform. | None on the map |
| Leppävaara | Side 1, island 2/3, side 4 | Central underpass between Sello and Turuntie, with stairs to every platform and lifts to 2/3 and 4. Stairs and lifts from the Ring I bridge. Platform 1 has no lift. Its step-free way is a marked route west of the underpass. | Car park north of the tracks |
| Kilo | 3 and 4 on the running tracks | West underpass with stairs and a lift. East end: stairs and a ramp to Kilonkartanontie. | New tracks north of the station |
| Kera | Island 3/4 | Temporary footbridge with stairs and lifts on the north side, the platform and the south side | Kerantunneli in the west, and both sides |
| Kauniainen | Side 1, island 2/3, side 4 on the map. Trains call at 3 and 4. | Underpass at Tunnelitie, with stairs, lifts and ramps. Bus stops 11 and 12 are under the bridge. The old station building stands south of the tracks. | North side, platforms 1 and 2 |
| Koivuhovi | Island 3/4 | Bredanportti underpass with stairs and a lift | North side |
| Tuomarila | Island 3/4, [opened 5 October 2026](https://vayla.fi/en/-/reminder-tuomarila-train-station-will-open-to-passengers-on-5-october-lift-connection-will-be-completed-by-the-end-of-october) | Underpass with stairs and a lift, ramps north and south. The lift was promised by the end of October. No later source confirms it. | North side, where the old tracks were |
| Espoo | Side 1, island 2/3, side 4. Trains call at 1 and 2. | West: station hall over the tracks with stairs, escalators and lifts. East: Espoonportti, with stairs to 1 and 4 and a ramp to 2/3. | Large site in the south. The way through Espoontori is closed, so walkers use Kamreerintie and Siltakatu ([City of Espoo, 25 June 2026](https://www.espoo.fi/en/news/2026/06/espoon-keskus-being-renewed-construction-work-affects-traffic-arrangements)). |
| Kauklahti | Side 1, island 2/3 | East underpass Vantinportti with stairs and lifts to both. West underpass with stairs to 1 and a ramp to 2/3. | South-east |
| Koivukylä | Island 3/4. Tracks 1 and 2 pass. | Three ways under or over the tracks, with stairs, a lift, an escalator and a ramp | None on the map |
| Rekola | Island 3/4. Tracks 1 and 2 pass. | One underpass with stairs and a ramp | None on the map |

Platforms in the HSL timetable (feed of 12 December 2026):

| Place | Trains and platforms |
| --- | --- |
| Pasila | A and L 10 and 11. E, U, Y and H 8 and 9. |
| Huopalahti | A and L 3 and 4. E, U, Y and H 1 and 2. |
| Valimo, Pitäjänmäki, Mäkkylä | A and L 3 and 4 |
| Leppävaara | E, U, Y and H 1 and 2. A and L mostly 4, printed as "3-4". |
| Kilo to Tuomarila | E, U and L 3 and 4 |
| Espoo | All trains 1 and 2 |
| Kauklahti | 1, and "2-3" for every E train |

The feed gives no platform at Helsinki.

## Photos

Links only. The Finnish Transport Infrastructure Agency keeps all rights to the pictures in its [Flickr album](https://www.flickr.com/photos/vaylafi/albums/72177720315381709/). It has 180 dated photos of the work sites, and most are taken from a drone. Pictures on Wikimedia Commons carry their own licence.

| Station | Photos | Still missing |
| --- | --- | --- |
| Valimo | Eye level, 29 December 2023: [1](https://commons.wikimedia.org/wiki/File:Valimo_railway_station_in_Pit%C3%A4j%C3%A4nm%C3%A4ki%2C_Helsinki%2C_Finland%2C_2023_December_%E2%80%93_01.jpg), [2](https://commons.wikimedia.org/wiki/File:Valimo_railway_station_in_Pit%C3%A4j%C3%A4nm%C3%A4ki%2C_Helsinki%2C_Finland%2C_2023_December_%E2%80%93_02.jpg), [3](https://commons.wikimedia.org/wiki/File:Valimo_railway_station_in_Pit%C3%A4j%C3%A4nm%C3%A4ki%2C_Helsinki%2C_Finland%2C_2023_December_%E2%80%93_03.jpg), [4](https://commons.wikimedia.org/wiki/File:Valimo_railway_station_in_Pit%C3%A4j%C3%A4nm%C3%A4ki%2C_Helsinki%2C_Finland%2C_2023_December_%E2%80%93_04.jpg), [5](https://commons.wikimedia.org/wiki/File:Valimo_railway_station_in_Pit%C3%A4j%C3%A4nm%C3%A4ki%2C_Helsinki%2C_Finland%2C_2023_December_%E2%80%93_05.jpg), [6](https://commons.wikimedia.org/wiki/File:Valimo_railway_station_in_Pit%C3%A4j%C3%A4nm%C3%A4ki%2C_Helsinki%2C_Finland%2C_2023_December_%E2%80%93_06.jpg). 10 September 2023: [1](https://commons.wikimedia.org/wiki/File:Valimo_railway_station_in_Pit%C3%A4j%C3%A4nm%C3%A4ki%2C_Helsinki%2C_Finland%2C_2023_September_%E2%80%93_01.jpg), [2](https://commons.wikimedia.org/wiki/File:Valimo_railway_station_in_Pit%C3%A4j%C3%A4nm%C3%A4ki%2C_Helsinki%2C_Finland%2C_2023_September_%E2%80%93_02.jpg) | Lift, underpass from inside |
| Pitäjänmäki | [9 September 2023](https://commons.wikimedia.org/wiki/File:Pit%C3%A4j%C3%A4nm%C3%A4ki_railway_station_in_Helsinki%2C_Finland%2C_2023_September.jpg), [7 October 2022](https://commons.wikimedia.org/wiki/File:Pit%C3%A4j%C3%A4nm%C3%A4ki_railway_station_in_Helsinki%2C_Finland%2C_2022_October.jpg), 20 July 2016: [I](https://commons.wikimedia.org/wiki/File:Pit%C3%A4j%C3%A4nm%C3%A4ki_station_2016_I.jpg), [II](https://commons.wikimedia.org/wiki/File:Pit%C3%A4j%C3%A4nm%C3%A4ki_station_2016_II.jpg), [III](https://commons.wikimedia.org/wiki/File:Pit%C3%A4j%C3%A4nm%C3%A4ki_station_2016_III.jpg) | Footbridge, lift, anything after 2023 |
| Mäkkylä | No photo with a recent date found | Everything |
| Leppävaara | [platform 1, August 2024](https://commons.wikimedia.org/wiki/File:Platform_1_at_Lepp%C3%A4vaara_railway_station_in_August_2024.jpg), [platform 2, May 2025](https://commons.wikimedia.org/wiki/File:Platform_2_at_Lepp%C3%A4vaara_railway_station_on_an_afternoon_in_May_2025.jpg), [platform 2 looking east, October 2023](https://commons.wikimedia.org/wiki/File:Platform_2_at_Lepp%C3%A4vaara_railway_station_looking_east_in_October_2023.jpg), [platforms 2 and 3, October 2023](https://commons.wikimedia.org/wiki/File:Platforms_2_and_3_at_Lepp%C3%A4vaara_railway_station_in_October_2023.jpg), [platform 4, October 2023](https://commons.wikimedia.org/wiki/File:Platform_4_at_Lepp%C3%A4vaara_railway_station_in_October.jpg), [underpass, October 2023](https://commons.wikimedia.org/wiki/File:Underpass_at_Lepp%C3%A4vaara_railway_station.jpg), [line 15 beside the station, October 2023](https://commons.wikimedia.org/wiki/File:Helsinki_light_rail_line_15_at_Lepp%C3%A4vaara_railway_station.jpg), [from the air, 13 August 2026](https://www.flickr.com/photos/vaylafi/55618925272/in/album-72177720315381709) | Ring I bridge entrances, lifts, step-free way to platform 1 |
| Kilo | [towards Kera, 7 August 2026](https://commons.wikimedia.org/wiki/File:Kilon_asemalla_Keralle_p%C3%A4in_7ELO2026.jpg), [towards Leppävaara, 7 August 2026](https://commons.wikimedia.org/wiki/File:Kilon_asemalla_Lepp%C3%A4vaaraan_p%C3%A4in_7._elokuuta_2026.jpg), [from the air, 13 August 2026](https://www.flickr.com/photos/vaylafi/55619924656/in/album-72177720315381709). Photos from before August 2025 show the old station. | New underpass, lift, east end |
| Kera | [6 May 2026](https://commons.wikimedia.org/wiki/File:Kera_railway_station_%28Espoo%2C_Finland%29_and_Espoo_Rail_Line_project_May_6%2C_2026.jpg), [from the air, 13 August 2026](https://www.flickr.com/photos/vaylafi/55618925202/in/album-72177720315381709). The photos from 2022 show the old station. | Platform, footbridge and lifts at eye level |
| Kauniainen | [platform at dusk, 12 August 2026](https://www.flickr.com/photos/vaylafi/55683759484/in/album-72177720315381709), [under the roof, 12 August 2026](https://www.flickr.com/photos/vaylafi/55683990830/in/album-72177720315381709), [from the air, 24 August 2026](https://www.flickr.com/photos/vaylafi/55620072363/in/album-72177720315381709). Work site, 6 May 2026: [underpass and stairs](https://commons.wikimedia.org/wiki/File:Kauniainen_railway_station_%28Finland%29_underpass_and_stairs_under_construction_%28Espoo_Rail_Line_project%29_May_6%2C_2026.jpg), [platform](https://commons.wikimedia.org/wiki/File:Kauniainen_railway_station_%28Finland%29_platform_under_construction_%28Espoo_Rail_Line_project%29_May_6%2C_2026.jpg), [overpass](https://commons.wikimedia.org/wiki/File:Kauniainen_railway_station_%28Finland%29_overpass_under_construction_%28Espoo_Rail_Line_project%29_May_6%2C_2026.jpg) | Finished underpass, stairs and lifts |
| Koivuhovi | 6 August 2026: [platform end](https://www.flickr.com/photos/vaylafi/55683709528/in/album-72177720315381709), [platform signs](https://www.flickr.com/photos/vaylafi/55683766884/in/album-72177720315381709), [under the roof](https://www.flickr.com/photos/vaylafi/55683766869/in/album-72177720315381709), [from the car park](https://www.flickr.com/photos/vaylafi/55683709508/in/album-72177720315381709). [From the air, 18 November 2026](https://www.flickr.com/photos/vaylafi/55683598236/in/album-72177720315381709) | Underpass, stairs and lift |
| Tuomarila | [From the air, 18 November 2026](https://www.flickr.com/photos/vaylafi/55683760539/in/album-72177720315381709), [underpass being built, 14 November 2025](https://commons.wikimedia.org/wiki/File:Tuomarila_railway_station_%28Espoo%2C_Finland%29_underpass_under_construction_%28Espoo_Rail_Line_project%29_Nov_14%2C_2025.jpg). Photos from 2024 and before show the old side platforms. | The open station at eye level |
| Espoo | [From the air, 14 August 2026](https://www.flickr.com/photos/vaylafi/55620072338/in/album-72177720315381709), [10 July 2026](https://www.flickr.com/photos/vaylafi/55412244072/in/album-72177720315381709) | Platforms, hall, lifts and Espoonportti at eye level |
| Kauklahti | [From the air, 22 November 2026](https://www.flickr.com/photos/vaylafi/55683761164/in/album-72177720315381709), [10 August 2026](https://www.flickr.com/photos/vaylafi/55618925177/in/album-72177720315381709), [summer 2025](https://commons.wikimedia.org/wiki/File:Kauklahden-asema-kesa-2025.png). Older ones at eye level: [platforms](https://commons.wikimedia.org/wiki/File:Kauklahti_railway_station_-_Kauklahden_asema_C_IMG_1229.JPG), [the glass over the ramp](https://commons.wikimedia.org/wiki/File:Klh_asema.jpg) | Both underpasses inside, stairs and lifts |
| Koivukylä | March 2024: [entrance](https://commons.wikimedia.org/wiki/File:Entrance_to_Koivukyl%C3%A4_railway_station_on_a_cloudy_evening_in_March_2024.jpg), [platforms 3 and 4](https://commons.wikimedia.org/wiki/File:View_of_platforms_3_and_4_at_Koivukyl%C3%A4_railway_station_on_an_evening_in_March_2024.jpg). [Platform, May 2020](https://commons.wikimedia.org/wiki/File:Koivukyl%C3%A4_railway_station_platform_in_Vantaa,_Finland_in_2020.jpg), [underpass, June 2015](https://commons.wikimedia.org/wiki/File:Koivukyl%C3%A4_railway_station_underpass_-_Koivukyl%C3%A4n_aseman_alikulku_C_IMG_8867.JPG). [From the street, 2022](https://commons.wikimedia.org/wiki/File:Koivukyl%C3%A4n_puistotie_%26_Koivukyl%C3%A4_railway_station_in_Vantaa%2C_Finland%2C_2022.jpg) | The bridge inside, the south stairs |
| Rekola | [Underpass, April 2021](https://commons.wikimedia.org/wiki/File:Tunnel_of_Rekola_railway_station_in_Rekola%2C_Vantaa%2C_Finland%2C_2021_April.jpg), [underpass, June 2015](https://commons.wikimedia.org/wiki/File:Rekola_railway_station_underpass_C.JPG), [platform, April 2016](https://commons.wikimedia.org/wiki/File:Rekola_railway_station_-_Rekolan_asema_C_IMG_4995.JPG) | The eastern mouth |

Every station still needs its own photo check before it is built, because the [station skill](../.agents/skills/station-work/SKILL.md) asks for several angles of every space.

The agency's design maps are the best source for the rebuilt stretch. They are drawn at 1:1000 in ETRS-GK25 with N2000 heights, the systems the game uses, and mark present, new and removed tracks, platforms, switches and bridges. The first sheet is dated 29 September 2023. They show the plan, so check each part against a photo from 2026.

| Map | SHA-256 |
| --- | --- |
| [Leppävaara to Koivuhovi](https://vayla.fi/documents/25230764/35412616/Suunnitelmakartat_Leppavaara_Koivuhovi.pdf/c9219203-97f1-a757-cf7c-15ad518f1889), 11 sheets | `21415dfa16c608bbf6e55cfc5622f74421410f099525bdb625427a9e5cdb4719` |
| [Koivuhovi to Kauklahti](https://vayla.fi/documents/25230764/35412616/Suunnitelmakartat_Koivuhovi_Kauklahti.pdf/f124dda1-c323-f2e1-975e-66bfc310605d), 9 sheets | `5a23daab60a2310fa72cf32146e02e709744e0e3f9cac478d8a6f6bd3fa79d88` |

## Tracks today

Counted in OpenStreetMap and in Fintraffic's data by a cut across the line at each station, and every 500 m north of Hiekkaharju.

| Stretch | Tracks in use | Notes |
| --- | ---: | --- |
| Huopalahti to Leppävaara | 4 | Both sources agree at all five stations. A and L use the southern pair, 3 and 4. |
| Leppävaara to Kauklahti | 2 | Both agree on the number. OSM also has the unfinished tracks, tagged `railway=construction`. Kauklahti has a third track at platform 3. |
| Hiekkaharju to the map edge | 4 | The Ring Rail pair joins between Hiekkaharju and z −16500. Just past Rekola a fifth track starts, about z −19000. |

**Take the tracks from OpenStreetMap.** Fintraffic's are a good second opinion. Its main tracks lie a median 0.3 m from OSM. 95% are within 1.5 m west of Huopalahti and within 1.2 m in the north. But it is behind the building work:

- At Tuomarila it draws the old pair, up to 13 m from the tracks trains have used since 5 October 2026. OSM has the new ones.
- It numbers the platforms at Kilo, Kera, Koivuhovi and Tuomarila 1 and 2. HSL's maps and timetable say 3 and 4.

No passenger track changed in OSM between the pinned extract of 12 December and the one of 19 December, so the pinned extract stays.

What Fintraffic still has, and what went:

| Data | State on 22 December 2026 |
| --- | --- |
| Tracks | Position and speed limit by train type. No heights and no gradients. |
| Platforms | Length, side and height class. Most are 270 m. Kilo to Tuomarila are 230 m, except 270 m for Kauniainen 3. |
| Bridges and tunnels | 55 bridges and one tunnel from Huopalahti to Kauklahti. Trains run over 41 bridges and under 14. In the north there are 23 bridges, two of them over the tracks. |
| Crossings | Service crossings and one boarding place. No public road crosses either line on the level. |
| Signals | Gone. The answer is empty. OSM still has 117 west of Huopalahti. |

[Fintraffic announced the change](https://www.digitraffic.fi/en/news/2026/07/03/rail-infra-data-reduction-en.html) in July 2026. The files and hashes are in the [source inventory](sources.md#coast-line-snapshots).

## What the city already has

The published city already draws these tracks as scenery. `compiler/regional_rail.py` added them with their overhead line, masts and signals: the coast line to x −19196 and the main line to z −19005. So #769 and #775 replace scenery with a railway trains can use. They don't start from an empty field.

In the published city the scenery isn't good enough to drive on:

- About a quarter of the coast line is steeper than 1.2%, and some of it reaches the 3.5% limit in the code. It follows bumps in the ground. The [new profile](#the-profile) fixes this in the first city that is built with it.
- The coast line tracks drop 8 m onto the Ring Rail where they should cross over it, west of Huopalahti.
- `survey` skips every way with a `tunnel` tag. That leaves a gap of 25 m under the station hall at Espoo and of 105 m in the tunnel about 500 m west of it. The [new tunnels](#tunnels) close both.
- West of x −12206 and north of z 466 the ground comes from the 10 m height model. Under the rails it differs from the 2 m model by −0.8 to +0.6 m for 90% of points, and by more than 1 m for 5%.

## Build plan

### Order

The railway can be added to a finished city without a full bake. `ring_city` copies a city and writes new tracks, network, timetable and ground into the copy. Three things limit that:

- It needs the city **before** `regional_rail` and `compact_tiles`. The first refuses to run twice, and the second packs the heights in a form `ring_city` can't read.
- New tiles made this way have ground but no streets, houses or trees. That is fine for a far strip, but not beside Kauklahti station.
- Better heights in the west change ground, streets and houses together, so they need a full bake.

So take the wider map and the 2 m heights into the next bake that happens anyway. Build and test the railway on the kept base of the present city until then. The order becomes: base bake, `ring_city`, a new coast step, `regional_rail` for the tracks that remain scenery, `under_tracks`, `over_tracks`, `compact_tiles`.

### Map edge

| Side | Now | Proposal |
| --- | --- | --- |
| West | Last column −100, x −19200. Kauklahti's centre is at x −19173, so about half of its platforms lie outside. | Eight more columns, −108 to −101, to x −20736. That is the same 1.5 km margin the Ring Rail has. |
| North | Last row −99, z −19008. Rekola is 900 m inside. | Players stay inside the same edge. The track runs on [past it](#past-the-edge). |

The BBBike extract ends at x −20047, so the outer four columns come from a [second OpenStreetMap file](sources.md#western-strip). The height sheets L4131D and L4131F cover the west to x −24203.

#### Past the edge

A train is drawn up to 520 m from the camera. To let it leave out of sight, the regional extent has three more rows in the north and three more columns in the west, 576 m each. Players can't get there.

- **The strip** is the 10 tiles the open tracks cross, 5 in the north and 5 in the west. They are baked in full, with one wall round each so that nobody walks there. The `blocked` mask alone does not stop a player. A tile near the present edge is 36–49 kB, so expect about 0.4 MB.
- **The rest of the margin** has no tiles. The bake only adds its ground, houses and trees to the far view, so the strip doesn't stand alone in the haze. That is 4% more area in the far view, at most about 2 MB of 57 MB.

`REGIONAL_INNER` and `REGIONAL_STRIP` in `compiler/sources/extent/build.py` hold the numbers, and `inside` in `compiler/geo.py` tells the bake where players can be. The freight tunnel at x 9150 also crosses the northern edge, but nobody sees it.

### Inputs for the next full bake

The bake after version 2.3.0 takes these together. `python compiler/sources/extent/build.py --regional` checks the hashes and stops if a file is missing or different.

| Input | Copy into the source cache as | Why |
| --- | --- | --- |
| L4131D and L4131F, 2 m heights | `extent/raw/L4131D.tif`, `extent/raw/L4131F.tif` | Replace the 10 m model west of x −12206. The assembler can also download them. |
| OpenStreetMap strip | `coast/osm/west-strip.osm` | The pinned extract ends at x −20047 |
| HSY land cover, fetched again | `hri/landcover/` | The present files start at x −19200. Run `python compiler/sources/hri/fetch.py` with `--bbox 25475496 6668008 25509864 6692776`. |

The new columns and the strip raise the cell count. `scripts/stage_region.py` and the client accept a city that has every published tile and more. Use the joined extract in `extent/osm/` as the PBF for `ring_city` and `regional_rail`. Hashes are in the [source inventory](sources.md#coast-line-snapshots).

### The profile

`compiler/rail_profile.py` fits the height of all scenery tracks together. It takes the smoothest line that follows the ground, ignores the ground within 12 m of a bridge, and keeps main tracks within 1.25% and yard tracks within 3.5%. A track that meets the passenger railway takes its height. One that passes 3 m or more above or below keeps its own.

Give `regional_rail` the tiles from before `ring_city` with `--ground`. The passenger railway's cutting is otherwise read as the height of a line that crosses over it.

| Measured from Huopalahti to Leppävaara | Before | Now |
| --- | ---: | ---: |
| Steepest main track | 3.5% | 1.27% |
| Tightest vertical curve on a main track | 139 m | 1,726 m |
| Decks under the rails | 0 | 37 |

In the whole city the steepest main track goes from 3.52% to 1.28%. The decks agree with Fintraffic's bridge list, except at Angervotie and Mätäjoki. Mätäjoki is a river in a pipe under the bank, so it needs no deck. At Angervotie a cycleway tunnel (`w25595808`) runs under the tracks, but the height survey has a closed bank there. The station Huopalahti draws the tunnel, its slab under the tracks and the ramp up to Angervotie, and opens the ground for them. So the bake leaves this tunnel alone (`MODELLED` in `tunnel_mouths.py`).

### Tunnels

`regional_rail` lays a track through a tunnel when a train route in OpenStreetMap uses it. Freight tunnels stay out. Tracks side by side share one bore: `rata.tunnels` holds its middle line and half its width, 4 m past the outer track. The client draws it with the airport tunnel's lining, opens the ground at both mouths and hides the hill for a camera inside. The first is the tunnel west of Espoo, 105 m long. `rail_tunnels` adds those on the I and P route that have no station model, such as the 76 m tunnel under the coast tracks at Huopalahti. It keeps the hill over them when the railway corridor is cut.

A track under a building, like the one through the station hall at Espoo, is an ordinary track. `raise_halls` lifts every building a passenger track runs through to 6.2 m above the rails and removes its walls below. The bake only guesses such a building's height from its storeys. Ten buildings change, among them the hall at Espoo.

### Platforms and roofs

`station_decks` packs its own triangles. Without them the client cut a long platform into slivers, and at Pitäjänmäki the middle sagged by 0.5 m where the track curves over a crest.

The base bake turns every mapped open roof into a solid house. `canopies` turns every such roof over an added platform into a shelter with posts, no wider than the platform, and the client then leaves the house out. The real shapes and materials belong to step 6.

The bake also has the houses over platform stairs as solid blocks. `stairwells` opens a mapped `building=transportation` when it stands on an added platform and holds stairs, or a footway in a tunnel, and the ground drops at least 2.5 m from one end to the other. Each island then lists its `wells`, and [`stairwell.ts`](../src/stations/rail/stairwell.ts) draws the way down, the walls and the glass, and cuts the paving and the ground. There are three flights of stairs and a ramp, two ways down each at Koivukylä and Rekola, and a player can walk all of them to the street. The bottom of each is the bake's own ground, and the step counts are the mapped ones. No open photo shows the houses, so their glass, roof and height are estimates. The white tiles and the blue row follow photos of the stairs at Rekola.

### Trying the trains

`python -m compiler.coast CITY OUTPUT HSL_ZIP PBF` adds the trains to a city that already has its tracks. It writes new paths, network, timetable and service files, and no tiles. A line ends where the track ends. The present map stops 23 m past the middle of Kauklahti, which is enough for one unit. `scripts/stage_region.py --hsl` runs it.

Both lines were driven through all stops both ways at 15 and 60 Hz steps. The train stopped within 0.4 m of every mark, and no track is steeper than 1.3%. At every stop a player could wait, board, get off and walk along the platform, with the floor within 0.07 m of the doors. One door of an E train at Pasila opened past the end of platform 8. In a later trial city that platform reaches from 72 m behind the middle of the train to more than 100 m ahead, and the train is 38 m each way. Look at it once more in the finished city.

### Trains past Tikkurila

`compiler.coast` also adds the K, R, Z, T and D trains, with the tracks from their OpenStreetMap relations and the times from the HSL timetable. K and T use the slow pair, R, Z and D the fast pair, and each train stops only where it really stops. A route marked `passing` is for looks: nobody can board it, and no platform display, line list or map shows it.

These lines run on past the map. Their route has a last or first stop with `edge: true`, 38 m inside the end of the track (54 m on R, Z and D, which get the longer Sm7), where the train enters or leaves at line speed. Its name is the next real station, such as Korso or Kerava. `times` works out when the train is there from the line's median speed.

To let players ride on later ([#776](https://github.com/emiliarepo/ratikka/issues/776), [#777](https://github.com/emiliarepo/ratikka/issues/777)), extend the map and take the line out of `PASSING`. The edge stop then goes away and the real stops take its place.

North of Hiekkaharju the steepest main track is 1.25%.

Vehicles are drawn up to 520 m from the camera, and Rekola's platform is 900 m from the edge, so nobody sees a train vanish from a station. From the forest beside the line, and from the air to the side, trees hide the end of the track. In a city without the [strip past the edge](#past-the-edge), a player who stands on the track or flies right above it within about 500 m of the edge can see the train disappear. The next full bake adds the strip.

### Tracks at Helsinki

A train stands at Helsinki for about ten minutes, so the next one comes before it leaves. `compiler/rail_berths.py` gives every train a track, and says which run it makes next. The same train then stays at the platform and leaves from there.

| Trains | Tracks | Goes on as |
| --- | --- | --- |
| K in, I out | 3, 4 | K arrives, I leaves |
| I in, P out | 18, 19 | I arrives, P leaves |
| P in, K out | 1, 2 | P arrives, K leaves |
| A | 16, 17 | A |
| E, U, L, Y, H | 14, 15 | E, U, L, Y and H among themselves |
| R, Z, D, T | 5, 6, 7 | R, Z and D among themselves, T as T |
| InterCity, Pendolino and Pendolino Plus ([#776](https://github.com/emiliarepo/ratikka/issues/776)) | 8 to 13, only up to 310 m on 13 | [Themselves](#long-distance-trains), or the depot |

The pairs and stays come from the actual tracks of every train on 15 and 19 December 2026, in [Fintraffic's train data](sources.md#train-tracks). At most six long-distance trains stood at Helsinki at once on those days, so six free tracks are enough for them and their longer waits.

- A train turns in no less than 5 minutes, and stays no more than 16, or 32 on R, Z, D and T, and on E at Kauklahti. Otherwise it comes from the depot up to 5 minutes before it leaves, or goes there 3 minutes after it arrives. It then appears or vanishes at the platform.
- Trains stop with their middle 42 m from the buffers, and R, Z and D 58 m.
- A and E also turn at Leppävaara and Kauklahti, on the one track that they have there.

A line that uses several tracks has one route for each pair of them. The most common pair keeps the key, such as `I-0`. The others are `I-0b`, `I-0c` and so on, with `of: 'I-0'`. They only store their own metres near Helsinki, and `wholeRoutes` in `src/core/route.ts` fills in the rest. Lists, maps and boards show the line once. `Timetable.next` counts all its trains, and `nextAt` only those at that platform.

Trains keep their distance in these ways:

- `sharing.spans` lists where two lines run on the same rails, as for trams. The routes with a letter follow from the ones they come from.
- `sharing.meets` lists where a way out of Helsinki touches a way in, and the same where A and E turn at Leppävaara and Kauklahti. A departing train waits until the arriving one is past, and makes up the time later. In the week from 14 December 2026, 62 of 6,649 runs wait, for 56 seconds at most. At most 37 trains are out at once.
- `sharing.opposed` lists the other places where two trains would run towards each other on one track. Long-distance trains change sides in some places between Pasila and Tikkurila. It also lists where two trains that go the same way cross each other's track, mostly outside Helsinki. The stored timetable keeps them apart in all these places, so only late and early trains look at it.
- A train that finds its track taken, for example by a player, stops with 4.8 m between the couplers: 80 m from middle to middle for two Sm5, and 111 m for two Sm7. At the end of a line it waits outside the switches, because the train at the platform leaves over them.
- A late or early train, such as a player's, uses `sharing.meets` and `sharing.opposed` in live traffic too. `crossingDistance` in `src/travel/separation.ts` lets the train go first that is in the switches or too close to stop, and the other one waits 10 m before them. A train also waits 60 m and that spacing before the point where its track joins another, because the two run less than a train's width apart for the last stretch. The same holds for 60 m after the point where two lines part.
- A late or early train only enters switches that it can leave again, or whose platform is free (`clearOfSwitches`). Before that it waits outside, where no other line needs the track. Otherwise a queue behind it could block the train that it waits for, and all of them stood still for the rest of the day. The player's train follows the same rule. [`verify-traffic-protocol`](../.agents/skills/verify-traffic-protocol/SKILL.md) has the check that tries every order of moves.

`node qa/trains.mjs CITY [DAY]` checks the whole week in 2-second steps, and fails if two trains ever touch. It finds none. Allow 10 to 20 seconds a day.

Still open:

- Between Ilmala and Valimo two mapped tracks are only 3.26 m apart for about 45 m, and north of Pasila the tracks of E and I less than 3.2 m for 20 m. A train is 3.2 m wide.

### Real delays

Every train runs as the real one does now, also those that nobody can board. `LiveService` in `src/travel/live-service.ts` asks for whole trips at Pasila, which every train passes, or at the airport on the tracks that only I and P use. It finds the real trip of a run by line and departure time, whichever track the run has, and that of a long-distance train by its number.

- A delay passes on to the next run of the same train, on other lines and past Kauklahti too. The train takes 120 seconds to turn, and makes up time at the stops.
- A train less than a minute late keeps its stored times, which hold trains apart in the switches. A run at other times has `live`, and then `crossingDistance` checks them.
- A stop that the answer lacks, such as the edge of the map, is as late as the nearest stop that it has.
- When a run is cancelled, the next one starts at its platform 3 minutes before it leaves.
- A trip that is cancelled for part of its way runs the rest. The train goes on past its last station until nobody sees it, and joins the line before its first one.
- A real train that the timetable lacks gets the route with the most of its stops, so a night train that loads cars at Pasila waits beside the main line and not on it. Then come a platform at Helsinki where no other train stands, and the real tracks. It gets a second run past Kauklahti when it goes on there.
- Long-distance trains get the vehicles and length of the day, asked four times an hour, as long as they fit their track at Helsinki. The next run of a train has the same vehicles. They change only out of sight.
- News moves a train at once only when the game begins to follow the real ones, and never within 1500 m of the player. Later it leaves its next stop late, wherever it is.

`node qa/live-trains.mjs CITY [MINUTES]` runs a city beside the real trains and prints how far apart they are. With the recorded trains of 22 December 2026 in a city for the week before, 1,000 arrivals at Pasila between 5 and 24 o'clock were 19 seconds from the real ones in the middle, nine in ten within 41 seconds, and the worst 287 seconds. No two trains touched. The longest wait between two stops was 376 seconds, for a platform at Helsinki that another train still had.

Still wrong:

- Two trains that come in side by side and cross each other's way at Helsinki don't know of each other. That did not happen on the recorded day, only once or twice on days with made-up delays of up to 27 minutes for a third of the trains.
- A train stays on its stored track at Helsinki when the real one gets another. The boards show the real track.

### Trains past Kauklahti

U and L go on to Kirkkonummi, Y to Siuntio and H to Hanko. Each has one stop pattern in each direction inside the map.

- Players can ride and drive U, L, Y and H between Helsinki and Kauklahti. `onward` in `compiler/coast.py` splits each run there: `U-0` ends at Kauklahti and `U-0x` goes on to the edge of the map, `U-1x` comes from the edge and `U-1` goes on to Helsinki. The timetable row has `next` and `through`, so it is one train that stands for 20 seconds and goes on in the same direction. A player's trip ends at Kauklahti, as it does when a P goes on as a K.
- The H train's key is `h-0`, because `H-0` is a tram on its way to a depot.
- They need track past Kauklahti, so they come with the wider map. The present one ends too close to Kauklahti for a passing train, so `coast` splits them at Espoo there.

### Long-distance trains

`python -m compiler.coast ... --long-distance TRAINS` adds InterCity, Pendolino, Pendolino Plus and night trains. [TRAINS](sources.md#long-distance-trains) is a week of real trains with their tracks and vehicles. `scripts/stage_region.py` takes the same option.

- **Way.** `compiler/long_distance.py` looks for the shortest way through the switches from Helsinki over the real platform tracks at Pasila, and at Tikkurila or Leppävaara. Keys are the direction and those two tracks: `N32-0` goes north over Pasila 3 and Tikkurila 2, `W` goes west, and `M` goes north over the car loading tracks.
- **Place on the route.** Trains are 99 to 355 m long. `far` routes count from a point 54 m from the end at the buffers, so every train stops at the same mark and stays in place when it turns. `ahead` and `behind` in `src/vehicles/long-distance/spec.ts` give the length on each side.
- **Helsinki.** A train comes in 60 to 150 seconds early, when the one before is far enough, and waits. It goes on as the first train with the same vehicles, or stands up to 15 minutes before it goes to the depot. Two trains that leave as one are one train.
- **Night trains** stand about 35 minutes at the car loading station beside Pasila with their doors shut. They cross the track into Helsinki on the way there, so they leave Pasila between the trains that come in.
- **Looks.** `src/vehicles/long-distance/models.ts` builds each type once and shares it between trains, in three variants with different numbers and passengers. `front.ts` has the six faces: the double-deck driving coach, locomotives Sr1, Sr2 and Sr3, Pendolino Sm3 and Pendolino Plus Sm6. `print.ts` paints the sheet of windows, seated passengers and texts. The shapes follow open photographs, and the trains have no operator marks. A vehicle costs about one draw call, and one more for each side with open doors. `doorsOf` in `spec.ts` says where the open doors are.
- **Passengers.** Everybody on foot uses `atPlatforms`, one list of the standing trains and their doors. At Helsinki (`src/life/central-passengers/flow.ts`) people get off and board through those doors, only while they are open. On other platforms those who wait within 22 m of a door walk to it if the way is clear, and the rest wait for their commuter train (`src/stations/rail/waiting.ts`). At Pasila more people come up to the hall after each arrival (`src/life/tripla/hall.ts`).
- **Passing.** Nobody can board, and the lists of the game leave them out. The signs at Helsinki, Pasila and Tikkurila show them with their name and town.

### Compiler

| Part | Takes the new lines now | Must change |
| --- | --- | --- |
| `ring_rail` | Walks a train relation through OSM ways and finds its stops, in any direction. `coast` uses it for every train of the coast line. | Nothing. |
| `ring_city` | Writes routes, islands, network and timetable | Platform sides, Swedish names and platform lengths are lists for I and P. `extend_horizon` only grows north. |
| `ring_north` | Fits ballast, banks and platforms into tiles | Its height profiles are measured by hand for the Ring Rail, and it only touches ground north of z −3480. The coast line takes its heights from `rail_profile`. |
| `ring_tiles` | Adds ground tiles in the north | West |
| `regional_rail` | Scenery tracks, masts, wires and signals | Leave out tracks that have become passenger track |
| `rata` | Helsinki to Pasila | Nothing |
| `compiler/sources/extent/build.py` | The regional extent from column −108, with the two sheets and the OSM strip | Nothing |

The height model is older than the building work. In 2025 [34,000 m³ of rock was removed](https://vayla.fi/en/-/massive-amount-of-work-carried-out-in-the-espoo-rail-line-project-in-five-weeks) west of Espoo station, and Kilo to Tuomarila got new embankments. Those places need heights from the design maps or a dated photo.

### Client

- `signedBerths` in `src/stations/rail/berths.ts` gives every track where a coast line train stops a sign. The timetable says "2-3" where it only knows the island, so `nameTracks` finds the number: that of another line on the same track, or else the next free one from the north.
- `src/stations/rail/index.ts` builds the station sites only when routes `I-0` and `P-0` exist.
- Trains need two or three coupled units.
- Trains that only pass use the normal timetable with a [`passing` route](#trains-past-tikkurila).

### Station parts

[`coast-plan.ts`](../src/stations/rail/coast-plan.ts) lists the stairs, ramps, lifts, passages, footbridges and missing roofs of all eleven stations, and some of the solid houses that give way to them. [`coast-clearance.ts`](../src/stations/rail/coast-clearance.ts) removes every other house, bush and tree that stands where people walk at a coast station, so new map data needs no new list. [`coast-crossings.ts`](../src/stations/rail/coast-crossings.ts) drops the city's copy of a bridge that a station draws, and opens the railing of a road bridge where a station walk joins it. [`coast.ts`](../src/stations/rail/coast.ts) builds them from the shared parts. They appear only in a city that has the A train, so the city without coast trains is unchanged. A test walks every way down and checks the slopes and lifts without a city.

Positions, step counts and lift doors come from OpenStreetMap, and floors from the height survey. The two agree: all six flights with counted steps between two surveyed heights come out at 14 to 16 cm a step. In a trial city all eleven stations build. Every way in the plan can be walked, except that some stairs start on the street or beside the platform, where only the ground carries you.

Handrails on open stairs reach the first and last steps where the stairs join a railed landing. People can turn on the landing. The steel frames on glazed stairs already guard both ends. The lift approaches at Mäkkylä, Kera and track 4 at Kauniainen use an estimated width of 2 m. The city walk measures 1.4 m clear between the rails.

**These heights are estimates.** Check them first in the finished city:

- Ring I at Leppävaara: 16.35 m, the height of the bridge in the city. The 53 steps suggest about 17.6 m.
- The footbridge at Pitäjänmäki (29.6 m) and the one at Kera (35.2 m), from their step counts. The plan draws the one at Pitäjänmäki. At Kera the stairs wind around the end lifts. Handrails run the full length of each flight because the turns have separate landings.
- The hall floor at Espoo: 16.4 m, from the clearance over the rails.
- The map joins Valimo's stairs to the middle of the path. The plan starts them at the east wall, 3.2 m from there, behind the lift, as in the photos. The stairs also end 8 m earlier than on the map, because 30 steps need no more length.
- Mäkkylä's west stairs start at the wall for the same reason, and the lift moves 1.9 m east, out of the path. Its walls, ceilings and lights are guesses, because no photo shows them.
- The raised pavements under the bridges at Pitäjänmäki: 16.1 m west and 15.95 m east, from the step counts and the clearance under the bridges. The hall on the footbridge has glass walls and a flat roof, because no photo shows it up close.
- Kilo, Kauniainen, Koivuhovi, Tuomarila and Espoo: the number of steps, from the climb.
- Kilo: the floor of the passage (15.6 m) follows the survey, the ceiling (18.3 m) the clearance under the bridges.

**Still missing from the plan**, because no source gives a position:

- The ramps and stairs beside the underpass at Tuomarila. HSL's map shows them, and OpenStreetMap still has them as building sites.
- The road beside the cycle path under Hansatie at Kauklahti, the 50 steps from that path up to the square, and the path from the western underpass to the north-east. The game has the cycle path as a tunnel of its own.
- The long roof that HSL's map draws on platforms 2 and 3 at Kauklahti. The photo from the air of 22 November 2026, four months after the map, shows none.
- Escalators at Espoo, for now ordinary stairs. The stairs and lift on the south side of the hall are left out, because that way is closed.
- The steel mesh round the stairs and lift at Valimo, which have glass instead.
- The ways past the temporary fences.
- Lists of trains at the ways in of Kera and Huopalahti. The footbridge at Kera has no walls for one. At the other ten stations the places of the lists are estimates: at the foot of the stairs, as at similar stations.
- Ground that was dug away. In the trial city the old height model still covers parts of five platforms: 3.7 m deep at the end of Leppävaara 4, 3.3 m at the east end of Koivuhovi, 0.7 m at Pitäjänmäki, 0.6 m at Kera and 0.2 m at Valimo and Mäkkylä.

#### Finish a station with data

Leppävaara is the pattern: [`leppavaara-plan.ts`](../src/stations/rail/leppavaara-plan.ts) holds only data. Give each station a file like it and use the same fields.

| Field | What it makes |
| --- | --- |
| `rooms` | Floor, walls, ceiling, lamps, pillars and lanes of a passage or ramp, the cut in the ground and where people can walk. Neighbouring rooms share the corners of their opening. A room with `height: {walls}` is open to the sky. A number in `open` hangs a wall over the opening, up to that height, and `'rail'` and `'window'` put a railing or glass there. |
| `signs` | Blue signs with two faces, arrows and square track numbers. One picture and one draw for the station. |
| `roofs` with `glass` | A glass roof on one row of posts, with name boards and track numbers. `ownRoofs` drops the roofs of the city. |
| `roofs` with `wood` | Dark roofs with a wooden ceiling, on slabs or round posts. They lean up to the track, or up to both sides, and can have a line of light, glass panes or light metal along the edge. |
| `trusses`, `towers` | Footbridges and stairs between dark steel trusses with glass and a roof, and lattice towers around stairs and a lift |
| `vaults`, and `vault` on a way | A round glass roof over stairs and the lift beside them, with a clock in a tall arch round the lift. |
| `screens` | A screen on the wall of a room with the next five trains from all tracks, metres along a side of `rooms`. It shares the picture of the platform displays. |
| `edges`, `fences` | The new light paving with its bands along the track, and a black fence between the tracks, or straight across the end of a platform that drops to the ground over its whole width. Ends with paving behind them have no fence. |
| `walks` with `glass` | Stairs under glass on a white lattice. |
| `walks` with `rail` | Railings along both sides of a walk above a drop, except where another floor joins it. `'round'` adds its ends. |
| `walls`, `windows`, `covers`, `frames`, `fronts` | Walls beside an entrance and other plain blocks, glass walls, glass over a ramp that is level or rises, blue frames over the tracks, a lit shop front. |
| `trims` | The side of a city bridge that stays, when its map is too wide and it hangs over a passage. |

A walk needs no `dug` where a room covers it. `walls` are drawn with `m.solid`, which also stops people. A wall or slab that would come through the platform over it by less than 35 cm ends just below the paving, so a plan need not follow the slope of the platform. End a street room past the foot of the bank beside it, or the edge of the ground stands up in the opening. `tests/coast-stations.test.mts` checks that every opening leads somewhere and that signs hang above people's heads. For each new station, add a walk like Leppävaara's to every stair, lift and street. Run it with `RATIKKA_CITY=path/to/city` to compare the street ends with the ground of a baked city.

[`espoo-plan.ts`](../src/stations/rail/espoo-plan.ts) shows a hall over the tracks, with stairs that come up through openings in its floor. Its outline, stairs and lifts are mapped. The finishes inside, the ceiling of 3.4 m, the size of the openings and the columns are guesses, because no photo shows them. The closed south side is a plain block.

[`kilo-plan.ts`](../src/stations/rail/kilo-plan.ts) measures along and across the passage from the foot of the stairs. OpenStreetMap has the passage, the stairs, the lift and both roofs. The photo from the air shows that the vault goes on past the lift, over the passage. These are estimates:

- The vault: 34 m long and 6.2 m wide, measured on that photo.
- The arch: 10.6 m high, from the photo towards Kera.
- The passage: no photo shows it, so it has plain concrete panels and two rows of lamps.
- The bridge for the new tracks: a plain slab.
- The stairs to Kilonkartanontie: 33 steps, from the climb to the cycle path. HSL's map shows a roof over them. The game has the same glass stairs as at Ring I.
- The letters A to D: where they hang.

[`kauniainen-plan.ts`](../src/stations/rail/kauniainen-plan.ts) measures from the middle of Tunnelitie. OpenStreetMap has the platforms, stairs, lifts and paths. Platform 2 has no trains yet, but the game has its floor, because the roof covers both sides of the island. These are estimates:

- The roofs: their ends are measured on HSL's map, which is a drawing, against the paths under the bridge. They can be about 5 m off. The widths follow the platforms.
- The passages: 2.9 m high. The photo of the work site gives the board-marked concrete.
- The landings and the ramp from the southern stairs to Kauniaistenraitti. The stairs at the western end are mapped, and their steps follow from the height.
- The banks beside the street under the bridges are ground. The real ones are probably walls.
- Platform 1 and its stairs are left out until trains call there.

[`koivuhovi-plan.ts`](../src/stations/rail/koivuhovi-plan.ts) takes the outline of the roof from OpenStreetMap too. These are estimates:

- The hall by the stairs and the lift: 4.1 m high, up to the underside of the bridge. No photo shows it. OpenStreetMap has the paths through it.
- The width of the glass along the roof, 0.5 m, from the photo of the platform.
- The letters A to D: where they hang.

[`tuomarila-plan.ts`](../src/stations/rail/tuomarila-plan.ts) has a roof in three straight parts, because the platform curves. These are estimates:

- The roof: 106 m long and 6 m wide, measured on HSL's map against the platform and the underpass. Its ends can be about 10 m off. The photo from the air shows the dark top with light metal around it. The wooden ceiling and the round posts are taken from Koivuhovi, because no photo shows them.
- The underpass: 9 m wide and 2.6 to 2.85 m high, below the bridges of the tracks in the city. Its floor climbs to the north to meet the ground of the old height survey. No photo shows it finished.
- The letters A to D: where they hang.

[`kera-plan.ts`](../src/stations/rail/kera-plan.ts) has the temporary footbridge. OpenStreetMap has its line, the towers, the stairs with their step counts and the lifts. These are estimates:

- Heights in the photo of 6 May 2026: 3 m from the floor of the bridge to its roof, and the towers 2.7 m above that. The legs north of the tracks stand where the photo shows them.
- The stairs in the towers wind around the lift, as on the map, with one flight of 8 or 9 steps on each side. The map draws them through the lift, so one side moves about 1 m out and the northern lift 2 m south.
- The mesh around the lower part of the towers is a dark pane.
- The letters A to D: where they stand.

[`kauklahti-plan.ts`](../src/stations/rail/kauklahti-plan.ts) has two underpasses, 435 m apart, each with its own frame. OpenStreetMap has the paths, stairs and glass roofs. Sheets 8 and 9 of the [design maps](#photos) show both lifts at Vantinportti, the western underpass (8 m wide) and its yard.

The house at Vantinportti for platform 1 has three levels, and the map's step counts agree with the survey. From Hansatie (11.2 m) 19 steps go down to the path to platform 1 (8.25 m), and 36 more to the cycle path (2.5 m). The 35 steps from platforms 2 and 3 (7.75 m) end at the same height. That is 15 to 16 cm a step. An earlier plan had the first stair 2 m too high.

The western underpass is 2.6 m high in the game. No photo shows it inside, so this rests on heights: the rails lie at 6.45 m, and the agency's [plan report](https://www.kauniainen.fi/wp-content/uploads/2021/05/Ratasuunnitelma_A3_Raportti1.pdf) (section 3.3, SHA-256 `b2d7b600a45bf622219b0f3df6be40eccaff0063f8677f9489a5a34a972023eb`) describes a flat slab under the tracks. The city's [terminal study](https://static.espoo.fi/cdn/ff/sA4hFGK2nxO3yXTUEinjFbkWNUVWp57-Mlua-TpQfw8/1681281506/public/2023-04/10%20Kauklahden%20joukkoliikenneterminaalin%20tilavaraussuunnitelma%202020%20saavutettava.pdf) (SHA-256 `790ac1b7c37fdd7b8aa5f444b2d3582f1b4dc89bab76d619d8661a04c41d1c23`) says that it lies below the flood level of 4.4 m and needs a pump. Both reports are evidence only, and nothing from them is in the game.

These are estimates too:

- The floor of the western underpass, 2.7 m. The height survey shows no way down there. The ramp then climbs 8.3 %.
- The ramps from its ends up to Hansatie and to the path by the river, 7.4 % and 2 %.
- The glass house over the foot of the ramp and the glass over the stairs, measured on the photo of 22 November 2026.
- The houses at Vantinportti: glass on dark steel under a flat roof. The photos show them only small and from the air.
- The cycle path under Hansatie climbs evenly to the street on the far side, 7.9 %.
- The letters A to D: where they stand.

At Leppävaara these are estimates: the ceiling of 2.7 m, the slope and shape of both ramps, and the pillar spacing. The way to Ratsusola runs straight along Sello's front, up to 5 m north of the map line, because Sello's walls in the city stand there. The landings before the eastern lifts, up on Ring I, are 2.5 m deep, so the mapped stairs beside them end about 2.5 m earlier.

[`koivukyla-plan.ts`](../src/stations/rail/koivukyla-plan.ts) and [`rekola-plan.ts`](../src/stations/rail/rekola-plan.ts) add the ways in that the map lacks at these two stations. They use the same data as the coast stations, in the list `mainPlan`.

- Koivukylä's middle entrance: the underpass from the west, two escalators, a lift with three stops and the covered bridge to the east. OpenStreetMap has their lines, and the counted heights fit the survey. The size of the windows, the lamps and the mesh are estimates from the photos.
- The escalators move. People stand on them or walk, and one goes up from the platform while the other goes down.
- Rekola's underpass between the stairs, the ramp and both streets. Its floor falls from the west to 23.3 m near the eastern yard. The yard’s walls hide a step between the survey and the floor. The bridge of the western tracks leaves 2.1 m there, because the city’s bridge hangs that low.

What gives each place its look, from the [photos](#photos):

| Station | Look |
| --- | --- |
| Valimo | Dark steel roof on paired posts with concrete feet, on both sides of a glazed stair house. White lift tower. Underpass with sand-coloured tiles. Red brick and glass offices around it. |
| Pitäjänmäki | Red sheet-metal roof with cream timber rafters on blue-grey steel posts. Long glazed stair up to the footbridge. Painted landscape on the hall wall south of platform 4. Old station house with a red roof to the north. |
| Mäkkylä | No recent photo. |
| Leppävaara | Wide glass roofs on one row of dark blue posts, blue beams over the tracks. White steel stairs with glass roofs up to Ring I. Passage with brown and green floor tiles, dark walls with round pictures, white ceiling. |
| Kilo | Dark roofs with a warm wooden ceiling on dark slabs. Ribbed glass vault over the stairs, and a clock in a tall arch of pale stone with steel braces. Black fence between the tracks. |
| Kera | Dark steel footbridge between three glazed towers, no platform roof. Work sites all around. |
| Kauniainen | Dark roofs with a wooden ceiling and a light strip along the edge, thick black round posts. Board-marked concrete in the passage. Old station house in yellow with a red roof. |
| Koivuhovi | One wide roof like a shallow V, with a wooden ceiling, black round posts and glass along the edges. |
| Tuomarila | One dark roof along the middle of the island, seen only from the air. |
| Espoo | Grey hall with large windows across the tracks. No photo at eye level. |
| Kauklahti | Light blue wooden station house from 1903 with white trim. Ribbed glass over the ramp, its foot and the western stairs. Flat roofs on glass houses at Vantinportti. A red-framed shelter, no long roof. |
| Koivukylä | White steel and pale panels on round posts with grey sleeves, glass along the edges. Red brick paving with rows of white. Wooden slats around the escalators, and a covered bridge. |
| Rekola | Flat white roof on piers with small black tiles. In the underpass black tiles climb across white ones, and the railings are light blue. |

All the new platforms from Kilo to Tuomarila share light paving, a white edge, a dark band, a yellow line and a grey guide strip.

### Order of the stations

Boardings on a weekday in November 2016, the newest open figures by station ([HSL](https://hri.fi/data/en/dataset/hsl-n-nousijamaarat-pysakeittain)). Kilo to Tuomarila have been rebuilt since.

| Station | Boardings | Station | Boardings |
| --- | ---: | --- | ---: |
| Leppävaara | 13,417 | Kauniainen | 1,878 |
| Espoo | 4,913 | Tuomarila | 1,706 |
| Kauklahti | 2,198 | Kera | 1,472 |
| Kilo | 2,172 | Koivuhovi | 1,144 |
| Valimo | 2,133 | Mäkkylä | 547 |
| Pitäjänmäki | 1,905 | | |

Two people can work side by side, because the stations fall into two families:

1. **Leppävaara**, then Espoo, Valimo, Pitäjänmäki and Mäkkylä. Each has a roof of its own.
2. **Kilo**, then Kauniainen, Koivuhovi, Tuomarila and Kera. The first builds the wooden roof, the paving and the lamp posts that the next three share.

Kauklahti comes last. Espoo and Kauklahti need photos at eye level first. Give each station its own file for its look, and touch only its own entry in the plan.

### Steps

1. Sources: pin the sheets and the OSM strip, and widen the extent for the next bake. **Done.** The bake itself comes after version 2.3.0.
2. Track, Huopalahti to Leppävaara, with a general profile fit. Four tracks, no building work, on the present map. **Done in the compiler**, and tried with an A train in both directions. Players see it with the next city.
3. Track, Leppävaara to Kauklahti, with the tunnel and the hall at Espoo. **Done in the compiler and client as far as Espoo**, and tried with an E train. Kauklahti waits for the wider map.
4. Main line north: tracks, platforms and roofs at Koivukylä and Rekola, and the way trains leave at the map edge. **Done in the compiler and client**, and tried with the K, R, Z, T and D trains. Players see it with the next city.
5. Timetable. Tracks, turns and distance for the trains above are **done in the compiler and client**, and tried for a whole week. U, L, Y and H are done the same way, and wait for the wider map. The long-distance trains are left.
6. Stations, one owner each, in [this order](#order-of-the-stations). The [parts](#station-parts) of every station are written as data and wait for the city.

Steps 2 and 4 don't need the wider map. Step 3 can be written before the bake, but is only finished after it.
