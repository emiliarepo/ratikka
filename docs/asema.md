# Helsingin päärautatieasema

The station is modelled on all four sides including the railway approaches. Acceptance covers the Kaivokatu arch, four Lyhdynkantajat, live clock faces, eastern and western entrances, hotel wings, platform walls and night lighting. The four entrance vestibules were added after the first platform inspection found four opaque municipal blocks covering the doors.

## Integration

[createAsema()](../web/landmarks/asema/index.js) returns a Three.js group, update(ctx) and dispose(). Attach once, pass decimal local simulation hours in ctx.hour and the sky's 0–1 night blend in ctx.night before rendering. Remove the group and dispose on teardown. The model generates its own geometry and materials. No station texture, font or network request is required.

Use the exported replacedIds for both near and horizon buildings. Exclude RATU 324 from the survey loader at all distances. Preserve the compiler's ground and collision data. The terminal and administrative ranges use b739621. The four glazed wind lobbies, west to east, replace b873275 through b873278. Platform slabs, rail equipment and open-air platform vaults belong to the separate station works.

## Survey and interpretation

Helsingin kaupunki, Kaupunkimittauspalvelut, [Helsinki 3D textured LoD2 buildings](https://kartta.hel.fi/3d/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). RATU 324, BID_f611438e-70a7-4e59-8c50-41b90a0bd90d, Kaivokatu 1. Selected, reprojected and measured for an original simplified architectural model. Keep the municipal credit and licence visible when distributing. See the [extraction procedure](textured.md) and [municipal building inventory](helsinki-sources.md).

- [Municipal tile](https://kartta.hel.fi/3d/datasource-data/e5e7158a-52df-45a1-9be0-1be8f2828abd/18/149234/75875.glb) SHA-256 `35160d12a7a2e4746184266154d42f04e3c53b8c3ce8f405c4a7eb50bcddbf09`.
- Extracted 324.glb SHA-256 `7722de971983a2e39610ce232be74238ed028f8da37017a9a1706a6473db46e5`. EPSG:3879 bounds E 25496686.631–25496855.275, N 6673093.138–6673334.546 m. N2000 spans 1.54–52.00 m including buried skirts.
- The station frame originates at E 25496800, N 6673100, height zero. Position (-200, 0, -100) and Three.js Y rotation +0.052 radians align the long walls with the city. Positive local Z faces Kaivokatu. The tower apex is (4.49, 52.00, -32.02) in this frame.
- The north hall wall runs from X −82 to −13 at Z −53.3, eaves near +15.1. The west side steps back from X −82 to −86.1 above +9.9. The east side follows X −13. The four vestibules project to Z −58.07, −57.18, −57.18 and −58.10. The compiled surface sampled +4.10 at (−39, −54), +4.05 at (−81, −90) and +4.04 at (−14, −90). Low door skirts allow for the uneven surface.

The [station history](https://paarautatieasema.fi/info/historia) gives a three-metre dial and hands of 1.19 and 1.50 m. The smaller entrance clock scales those proportions. The [station's west wing plans and photographs](https://paarautatieasema.fi/dataflow/paarautatieasema/files/media/paarautatieasemantoimistotilat_lansisiipi_2ja3kerros_572.pdf) on pages 5, 7, 12–16 and 18 and [Asema ja Elielinaukio](https://www.schnitzler.fi/schnitzler/wp-content/uploads/2020/08/asema-ja-elielinaukio-yhs_pieni.pdf) on pages 55 and 59 informed the portico, attic windows and curved parapet. [Betoni's Grand Central photographs and drawings](https://betoni.com/blog/referenssi/scandic-grand-central-helsinki/) include the [north elevation](https://betoni.com/wp-content/uploads/2022/09/Scandic-Grand-Central-Helsinki_11-940x359-1.jpg) and semicircular courtyard plan.

Further visual checks used the [south portal](https://commons.wikimedia.org/wiki/File:Helsingin_p%C3%A4%C3%A4rautatieaseman_p%C3%A4%C3%A4sis%C3%A4%C3%A4nk%C3%A4ynti.jpg), [lantern bearers](https://commons.wikimedia.org/wiki/File:14-08-12-helsinki-RalfR-N3S_0429a-059.jpg), [tower](https://commons.wikimedia.org/wiki/File:Estaci%C3%B3n_central_de_FF.CC._de_Helsinki,_Finlandia,_2012-08-14,_DD_01.JPG), [1911 administration building](https://commons.wikimedia.org/wiki/File:Helsingin_rautatieaseman_hallintorakennus_1911.jpg) and [platform view](https://commons.wikimedia.org/wiki/File:Helsinki_Central_Station_2018.jpg). Several Commons thumbnails failed, including the first sculpture detail. The linked close-up was available. All photographs and drawings served as visual references only.

## Local checks

Use [qa/stage.py](../qa/stage.py) with these camera tuples after integrating the model. Positions and aims are game east, N2000 height and south, in metres. The scratch capture used Chromium on Metal, M1 Max, 1440 × 900.

| View | Eye | Aim | Vertical FOV | Hour, season, weather |
| --- | --- | --- | ---: | --- |
| Hall | −244,4.9,−51 | −247,12,−99 | 47 | 12 summer clear |
| Kaivokatu | −182,4.85,−68 | −231,18,−122 | 52 | 14 summer clouds |
| Figures | −233,6,−85 | −232,11.38,−93 | 44 | 12 summer clear |
| Tower | −170,33,−108 | −197,41,−132 | 37 | 10 summer clear |
| Rautatientori | −107,4.65,−175 | −198,17,−169 | 46 | 9.3 summer clear |
| Elielinaukio | −343,5,−151 | −306,11,−153 | 57 | 17 summer clear |
| Hotel | −140,4,−219 | −168,13,−252 | 51 | 9 summer clear |
| Track end | −245,5.1,−217 | −250,10,−155 | 52 | 13 summer clouds |
| Platform | −235,5,−299 | −228,10,−167 | 55 | 18 summer clouds |
| Rain | −225,5,−57 | −246,15,−109 | 48 | 16 autumn rain |
| Night | −219,5,−47 | −236,17,−104 | 51 | 23 autumn clear |
| Skyline | 120,88,103 | −240,10,−190 | 24 | 18 summer clear |

The isolated model drew **71,740 triangles in six calls** with 6,112,224 bytes of geometry buffers. Goals were below 140,000 triangles and 12 draws. A local build took 34.1 ms in one browser run. Two-way camera sweeps along Kaivokatu with simulation increments of 1/15 and 1/60 s measured 1.1–1.5 ms median and 1.7–4.8 ms p95 per isolated render across four runs. Each used 30 measured frames after two warm-ups, one hemisphere light, antialiasing and synchronous pixel readback. Full-game route timings and the extra shadow pass require separate measurement. All ten hand tips matched the time at 0, 3.25, 12.5, 23.75, 24, 1.3 and 9.9 hours. Geometry values and indices passed bounds checks. Disposal returned renderer geometry count to zero.

Remaining visual limits include simplified courtyard roofs, inferred hotel bays, stylised faces and static reflections. The lit panes suggest depth without walkable rooms. The scratch city still shows exposed grass near the tower steps and hotel thresholds, and lacks the separately built platform decks and canopy. Recheck those seams in the combined build. No change to the public edition is implied.
