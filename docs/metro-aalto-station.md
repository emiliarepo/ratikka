# Aalto-yliopisto: public passenger spaces

This models the station in the **12-stop RATIKKA preview**, not the whole university complex or the full western metro. It uses the official [HSL station and interchange map, 11 August 2025][hsl], [as-operated entrance descriptions][operator], [ALA drawings and photography][ala] and [Verstas' A Bloc photographs][abloc]. Geometry is authored; the images are references and do not ship.

## Map and direction checks

| Public threshold | Inbound, facing the door towards the platform | Arrival and reverse |
|---|---|---|
| A, Otaniementie 12 / A Bloc, beside university and light rail | A Bloc street gallery → first 17.586 m down bank → A's separate −1 ticket hall under asymmetric daylight slit → westward turn → 27.338 m down bank | East end of the island, facing along the platform westwards. From this landing face east to reverse the route, past the readers and up to A Bloc. |
| B, Tietotie 4 / Datavägen 4 | At-grade ticket hall under the copper wedge → right-hand bend → 34.504 m long bank with a pair of inclined lift tracks to its side → about 75.24 m of walking including a bend at −1 → 11.652 m final bank | West end of the same island, facing eastwards. From this landing face west to reverse through the long gallery and return at B. |
| Through platform | Use the northern side for the westbound direction; the southern side for the eastbound direction. The platform is one island, not two rooms with a shortcut between them. | A and B have different landings over 82 m apart; the halls do not connect at their levels. Both track sides can reach both public stairs. |

Names and door IDs follow the pack (A: n4050038154; B: n4104851062). [The ALA axon][axon] and [section][section] substantiate the intermediate levels. The provisional −16.5 m deck and risks of reading the drawing as a survey are documented in [the west pack notes](metro-west-next.md). The published axis traces are used to size the runs. OSM is not an indoor survey: see refs 489547977 and 489547971 at A; 410197123, 489547958 and 489547964 at B. To maintain comfortable approaches on the packed deck, the combs are fitted horizontally by a few metres rather than claiming exact plan locations. Usable island is 90 m long, not the longer outline formed by joining platform polygons with aprons.

## What to compare in the game

- [A Bloc threshold photograph][aentry]: dark opening with a station header, brick flanks, light blade ceiling and retail-side glazing. The game places a new threshold inside the existing Väre/A Bloc scene, and keeps the original tapered Väre massing, library and Line 15. It models the passage between the campus street and the A stairs, not a fully playable second mall exit or A Bloc shop interiors.
- [A low hall angle][ahall] and [A glass and copper soffit][asky]: the light cut and direction of the stairs matter. The game models the real distinction between the street gallery and the separate high, asymmetric lower ticket hall. The service glazing and floor widths are fitted approximations; signage locates the actual street and track direction, but is not a face-by-face sign inventory.
- [Tietotie from the road][bdoor], [B's upper bank][bbank]: low angled canopy, glazed long side and copper soffit meet the entry, not a generic box. The game selectively replaces HSY feature bhsy101769295F for the Aalto preview only, keeping its measured public threshold, original packed collision perimeter, adjacent older building and paved path. The hall is at street height with an HSL machine; the next machine is at the lower end of the first bank, not a second decoration in the street hall. Inclined lift tubes are visible; there is no usable lift service or simulated accessibility path. The long lower B passage is plainer and narrower than either ticket hall.
- [Operator platform photo][platform]: wide grey island, recessed strip lights in a folded perforated Cor-Ten ceiling, warm white flanks and the orange sign ribbon. The game builds these across the whole island with the dark, thin seating units, clear walking aisles and open ends. Finishes and lighting are interpretive; advertising, electric signs and furniture are not a measured inventory.

At the preview boundary westbound trains still arrive and open on the correct side at Aalto; there is no westbound boarding beyond the implemented network. Exact-same-berth reverse-side checks do not imply Tapiola works. At the real station both sides are normally usable for service. The simulation includes the two walkable escalator lanes, with the documented third visual lane where applicable. No unsupported lift, staff-only or new door routes are included.

## Reproduce

After the Aalto/Keilaniemi art is installed with the private preview pack and generated browser code:

```sh
node --test tests/metro-aalto-station.test.mjs
.venv/bin/python qa/metro_aalto_station.py --web web
.venv/bin/python qa/metro_walk.py --web web --hz 15 --frames 0 1
.venv/bin/python qa/metro_walk.py --web web --hz 60 --frames 0 1
```

The test samples floor/roof and signed belt motion at both graphics tiers; checks 24 door clearances across both tracks, eastbound boarding and westbound alighting, and does not synthesize a beyond-terminus boarding claim. The street walk captures actual first threshold and handoff positions instead of substituting a cinematic camera.

[hsl]: https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/aalto_yliopisto_865x1180_11082025.pdf
[operator]: https://www.lansimetro.fi/asemat/aalto-yliopisto/
[ala]: https://ala.fi/work/aalto-university-station/
[abloc]: https://verstasarkkitehdit.fi/projects/otaniemi-shopping-centre/
[aentry]: https://verstasarkkitehdit.fi/wp-content/uploads/2014/03/AM_VERSTAS_AALTO-UNIVERSITY_25-940x627.jpg
[axon]: https://ala.fi/wordpress/wp-content/uploads/2016/03/OTA_Aksonometria-2016_1_editoitu-1024x724.jpg
[section]: https://ala.fi/wordpress/wp-content/uploads/2016/03/LM-OTA_long-section_1_1000-1024x724.jpg
[ahall]: https://ala.fi/wordpress/wp-content/uploads/2016/03/TU-161104-otaniemen-metroasema-007-screen-1140x1140.jpg
[asky]: https://ala.fi/wordpress/wp-content/uploads/2016/03/TU-161104-otaniemen-metroasema-018-e-screen-1140x855.jpg
[bdoor]: https://ala.fi/wordpress/wp-content/uploads/2016/03/TU-180921-aalto-metro-029-1140x760.jpg
[bbank]: https://ala.fi/wordpress/wp-content/uploads/2016/03/TU-180921-aalto-metro-001-1140x760.jpg
[platform]: https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/24721770277_741221de90_o.jpg
