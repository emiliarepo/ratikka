# Landmarks

Check the sightline from a moving tram before assigning a building. Generated fronts still carry most of Telakkakatu and Käpylä (1), the west harbour (1T, 5, 7, 9), Alppila and Kuusitie (3), Katajanokka and Munkkiniemi (4), the south waterfront and Hämeentie (6), Meilahti (7), Töölö (8), the station side of Ilmala (9), the outer northwest (10) and everything east of Kruunuvuori (12). Keep fixing broken streets, passages and foundations before adding decorative work.

## Add a landmark

- Name the packed building IDs it replaces in `src/town/landmarks/replacements.ts`. Each ID has one owner in the street view and one in the skyline.
- Fit the model to the mapped footprint and roof survey. Mark a guessed dimension as an estimate.
- Check supports and clearances with `node qa/anchors.mjs`, then walk past it and ride past it in both directions.
- Add its links, dates and measurements to [landmark evidence](landmark-evidence.md).

## Custom 3D coverage

Expand beyond individual landmarks to recognisable apartment blocks, station entrances, bridge approaches and street frontages. Prioritise long stretches of generic scenery and places visible from several services. Use simple, accurately shaped models where a roofline, façade or entrance carries the view. Reuse shared details and reserve elaborate modelling for the most distinctive sites.

Track the share of the route with custom 3D work in view. Sample the same cab and side-window positions in both directions, record which authored models are visible and map the longest remaining gaps. Report per-line coverage alongside unique model counts so a shared landmark counts once citywide. Keep distant silhouettes distinct from street-level replacements. Run [alignment, support and access checks](testing.md) on every replacement.

### Registration checks

Run `npm run build` and `node --test tests/landmark-replacements.test.mjs tests/civic.test.mjs` before merging a landmark replacement. Give every packed building ID exactly one renderer owner, even for sites that touch several tiles. The skyline keeps only the IDs for models it still renders; the separately built churches are owned by the street landmark layer. This registration check does not establish a clear cab view, foundation contact or pedestrian access.

## First shared corridor

The [Music Centre, Oodi, National Opera, Kallio Library and St Paul’s Church](landmark-evidence.md#five-landmarks-along-the-inner-network) are built. [Kiasma](landmark-evidence.md#kiasma) also uses its measured shell in game. The [National Museum](landmark-evidence.md#national-museum-of-finland-from-mannerheimintie) is on main. Next look at Lasipalatsi. Use both travel directions on 1, 1T, 2, 4 and 10. Parliament and Finlandia Hall already anchor this stretch.

| Building | Check first | What would make the model useful |
| --- | --- | --- |
| Lasipalatsi and Amos Rex | Check the tram street first, then the courtyard on foot | Keep the low roofline, arcade and cinema sign. Only add the courtyard domes if the route into the square works. |

Both [Ilmala water towers](rails.md) are built beside the line 9 terminus. The Arabia factory is still a candidate, though closer buildings screen much of it on the tram approach.

## Other candidates by line

The [Messukeskus south-entrance treatment](landmark-evidence.md#messukeskus-southern-front) adds one nearby landmark detail on line 2. The hall shell and walkable approaches are unchanged. This is not a full replacement or a confirmed line 13 view.

The first column after the line lists places to check from a cab or window. The last column also includes places better seen on foot, from above or through gaps. A shared building needs just one model. Names in the table are leads for a visual check, not promises of an unobstructed view.

| Service | Tram views to check | Further views and short walks |
| --- | --- | --- |
| 1 | Mikael Agricola Church, Svenska Teatern | Käpylä Church, Puu-Käpylä street groups, Kulttuuritalo |
| 1T | Hietalahti Market Hall, Alexander Theatre | West Harbour warehouses and Käpylä workers’ hall |
| 2 | City Hall, Havis Amanda with its square, Helsinki Ice Hall, remaining Messukeskus frontages, Pasila Library | Olympic Stadium tower, the National Library steps |
| 3 | Svenska Teatern, Helsinki Ice Hall | Mikael Agricola Church, Meilahti Church, Kulttuuritalo, Linnanmäki skyline |
| 4 | Munkkiniemi Church, Ritarihuone, the former customs and packing house | Kalastajatorppa, Katajanokan Laituri, a street-level upgrade to the existing Uspenski silhouette |
| 5 | Katajanokka ferry terminal, old customs house, Ritarihuone and Kaapelitehdas | Tanssin talo, Helsinki Conservatory and Katajanokan Laituri |
| 5T | The same eastern landmarks as 5, plus views toward the cable factory from the weekend approach | Check the harbour warehouses against the existing West Terminal 2 and boarding gallery |
| 6 | Alexander Theatre, Arabia shopping centre, former Arabia factory complex | Kumpula campus and the Kaisaniemi greenhouse group |
| 7 | National Archives, Kamppi Chapel, City Hall, Helsinki Ice Hall | Messukeskus across the Pasila approach, the National Library and Senate Square edges |
| 8 | former Arabia factory complex and its chimney | Töölö Library, Töölö Church and the Kumpula campus skyline |
| 9 | Pasila locomotive works, Ilmala station and Yle Mediatalo | Yle Studiotalo and remaining machine-shop halls |
| 10 | Johanneksenkirkko, Kirurginen sairaala, Kamppi Chapel, Kela headquarters | Meilahti Church and the terraced residential buildings in Pikku Huopalahti |
| 11 | Kruunuvuorenranta’s Helmi community building, Korkeasaari wildlife hospital, Kalasatama school | Suvilahti gas holders and the shore toward Stansvik |
| 12 | Yliskylä shopping centre approach and the most visible apartment blocks on the [eastern run](https://github.com/emiliarepo/ratikka/issues/698) | Korkeasaari wildlife hospital, Kaisaniemi glasshouses and the distant Töölönlahti landmarks from the station end |
| 13 | Kalasatama school, remaining Suvilahti industrial buildings and the Pasila exhibition halls | The two gas holders and the Teurastamo courtyard. Check occlusion from REDI and the elevated roads. |

## Evidence and scope

The initial proximity check used the compiled 30 directions in `web/city/paths.rc` and the [Kaari](surveys.md#kaari-the-default-central-network) OpenStreetMap extract. Clip each direction to its first and last stops, convert city coordinates to the survey grid with east = 25497000 + x and north = 6673000 − z, then measure the shortest horizontal distance from either direction to a named outline. A stop node, district boundary or point of interest cannot establish the exact façade location. Distances are approximate horizontal offsets, not walking distances.

Useful checks include Messukeskus w705744944 at about 16 m on 2, the Opera w124699859 at 27 m on 1, 1T and 8, Kallio Library w20010806 at 24 m on 3 and 9, and Yle Mediatalo w27615999 at 72 m on 9. Suvilahti’s gas holders w8097628 and w8097629 are roughly 260 and 274 m from 11 and 13. Check their skyline before investing in close detail.

Before modelling, match the municipal building ID, verify the terrain and roof height, inspect low and high game settings, and keep public paths and rail clearances intact. Reuse an existing model or improve the generic building when that covers the useful view. Keep the National Theatre, station, Ateneum, Hakaniemi Market Hall, Paanu and other existing landmarks in place. Uspenski already has a skyline model.

Source geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Route and survey sources are recorded in [the source inventory](sources.md).
