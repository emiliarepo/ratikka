# Helsinki landmark backlog

**Future modelling only.** Check the sightline from a moving tram before assigning a building. The [route table](roadmap.md#regular-routes-and-scenery) records the current level of detail on each line. Keep fixing broken streets, passages and foundations before adding decorative work.

## First shared corridor

Start with **Musiikkitalo** and **Oodi**, then look at Kiasma and the National Museum as a group. Use both travel directions on 1, 1T, 2, 4 and 10. Parliament and Finlandia Hall already anchor this stretch.

| Building | Check first | What would make the model useful |
| --- | --- | --- |
| Musiikkitalo · w58023634 | Closest mapped edge about 26 m from the alignment | Stepped lawns, dark metal fins and the long glass foyer. Preserve the walking connection across the plaza. |
| Helsinki Central Library Oodi · w596937289 | About 175 m from the same lines. Check across Kansalaistori, from the station side and on foot. | The long timber arch, open pedestrian passage and undulating white roof. Keep the low view through to the square. |
| Kiasma | Check the curved western frontage and views between buildings | Treat the long curved roof and entrance as a single silhouette. |
| National Museum of Finland | Check the tower beyond the tracks and the entrance level | Fit the stone base and steep copper tower to the current site survey. |
| Lasipalatsi and Amos Rex | Check the tram street first, then the courtyard on foot | Keep the low roofline, arcade and cinema sign. Only add the courtyard domes if the route into the square works. |

## Other candidates by line

The first column after the line lists places to check from a cab or window. The last column also includes places better seen on foot, from above or through gaps. A shared building needs just one model. Names in the table are leads for a visual check, not promises of an unobstructed view.

| Service | Tram views to check | Further views and short walks |
| --- | --- | --- |
| 1 | Mikael Agricola Church, Svenska Teatern, Finnish National Opera and Ballet | Käpylä Church, Puu-Käpylä street groups, Kulttuuritalo |
| 1T | Hietalahti Market Hall, Alexander Theatre, the Opera | West Harbour warehouses and Käpylä workers’ hall |
| 2 | City Hall, Havis Amanda with its square, Helsinki Ice Hall, Messukeskus, Pasila Library | Olympic Stadium tower, the National Library steps |
| 3 | Kallio Library, Svenska Teatern, Helsinki Ice Hall | Mikael Agricola Church, Meilahti Church, Kulttuuritalo, Linnanmäki skyline |
| 4 | Munkkiniemi Church, Ritarihuone, the former customs and packing house | Kalastajatorppa, Katajanokan Laituri, a street-level upgrade to the existing Uspenski silhouette |
| 5 | Katajanokka ferry terminal, old customs house, Ritarihuone and Kaapelitehdas | Tanssin talo, Helsinki Conservatory and Katajanokan Laituri |
| 5T | The same eastern landmarks as 5, plus views toward the cable factory from the weekend approach | Check the harbour warehouses against the existing West Terminal 2 and boarding gallery |
| 6 | Alexander Theatre, Paavalinkirkko, Arabia shopping centre, former Arabia factory complex | Kumpula campus and the Kaisaniemi greenhouse group |
| 7 | National Archives, Kamppi Chapel, City Hall, Helsinki Ice Hall | Messukeskus across the Pasila approach, the National Library and Senate Square edges |
| 8 | Opera, Paavalinkirkko, former Arabia factory complex and its chimney | Töölö Library, Töölö Church and the Kumpula campus skyline |
| 9 | Kallio Library, Pasila locomotive works, Ilmala station and Yle Mediatalo | Yle Studiotalo and remaining machine-shop halls |
| 10 | Johanneksenkirkko, Kirurginen sairaala, Kamppi Chapel, Kela headquarters | Meilahti Church and the terraced residential buildings in Pikku Huopalahti |
| 11 | Kruunuvuorenranta’s Helmi community building, Korkeasaari wildlife hospital, Kalasatama school | Suvilahti gas holders and the shore toward Stansvik |
| 12 | Korkeasaari wildlife hospital and the Yliskylä shopping centre approach | Kaisaniemi glasshouses and the distant Töölönlahti landmarks from the station end |
| 13 | Kalasatama school, remaining Suvilahti industrial buildings and the Pasila exhibition halls | The two gas holders and the Teurastamo courtyard. Check occlusion from REDI and the elevated roads. |

## Evidence and scope

The initial proximity check used the compiled 30 directions in `web/city/paths.rc` and the [Kaari](kaari.md) OpenStreetMap extract. Clip each direction to its first and last stops, convert city coordinates to the survey grid with east = 25497000 + x and north = 6673000 − z, then measure the shortest horizontal distance from either direction to a named outline. A stop node, district boundary or point of interest cannot establish the exact façade location. Distances are approximate horizontal offsets, not walking distances.

Useful checks include Messukeskus w705744944 at about 16 m on 2, the Opera w124699859 at 27 m on 1, 1T and 8, Kallio Library w20010806 at 24 m on 3 and 9, and Yle Mediatalo w27615999 at 72 m on 9. Suvilahti’s gas holders w8097628 and w8097629 are roughly 260 and 274 m from 11 and 13. Check their skyline before investing in close detail.

Before modelling, match the municipal building ID, verify the terrain and roof height, inspect low and high game settings, and keep public paths and rail clearances intact. Reuse an existing model or improve the generic building when that covers the useful view. Keep the National Theatre, station, Ateneum, Hakaniemi Market Hall, Paanu and other existing landmarks in place. Uspenski already has a skyline model.

Source geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Route and survey sources are recorded in [the source inventory](sources.md).
