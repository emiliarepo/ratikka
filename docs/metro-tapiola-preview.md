# Tapiola public spaces: isolated architecture fixture

This describes the **standalone fixture** and is not a public station in the current pack. For the later guarded loopback H walkway, see [passenger acceptance](./metro-tapiola-passenger-route.md). It does not register entrances, change the route selector, rebuild a city tile, alter stations on the ten-stop baseline, or enable a terminal. The test scene uses the game ESCALATOR/M300/Three.js assemblies with a separate provisional berth. The rail owner must supply the eventual surveyed fit and approve the physical landing.

## Public layout evidence

- The [current HSL station sheet][hsl] and [Länsimetro’s station entry][operator] show one island **M**, the long connected **L** ticket level, paired halls/banks at its two ends, west terminal/Heikintori/1–7 and east Helmakuja/Itätuulenkuja/10–11 approaches. L is the floor name, not a letter-shaped generic mall. In the pinned OSM source the L connection follows way 474426741: a 118.57 m longitudinal gallery plus about 14.10 m of turns/returns at both ends. The model shares the same floor across its walkable intersections. OSM levels are not HSL levels or heights.
- The authored horizontal lower banks use 474426740 (western, 14.06 m) and 474426732 (eastern, 16.58 m). The west belongs to two successive upper runs (474426748 / 474426747, 35.69 / 17.43 m), with a half-level switchback between them. The 53.27 m east upper run uses 669641881. These distances are planar OSM traces, not stair hardware measurements. Commercial paths to the termini are scaled down to bounded prototypes, not a full AINOA or bus-terminal navigation/traffic model. Don’t imply that every inferred width/height is as-built.
- The [Espoo/HKP 2018 section][section] marks +12.8 at the mall, +7.8 at the lower street level and +1.0 at the buses. The [2025 Länsituuli zoning drawing][plan] uses N2000 and gives the nearby deck an approximate +12.0. These are levels for reference, not a measure of B’s door sill; construction has changed the bridge and deck. The [2022 Itätuulenkuja–Sammonsilta plan][kansi] lists N60 for the design and N2000 for the base map. Don’t combine its values as though they had one datum.
- The section is consistent with the separate rail team’s provisional M = −24 ±1 m hypothesis. Our native fixture uses M −24, L −17.2, the west intermediate −9.0, and T +1.0. These keep the actual escalator tread profile within the 30° design study limit, using the untrimmed source run and the game’s end transitions. L, the west half-level, and underground shell dimensions are fitted, not measured; the parking-link slab visible on the section is not identified as HSL L and cannot establish the exact gallery height. B +12.0 is a shape study. H +8.097 is now the source deck sample at the exterior anchor only, used provisionally for the smaller indoor study. It does not measure interior sill or floor. Neither grants a transfer.
- [Platform][deck], [bank][bank], [west AINOA connection][west] and [east walk from the platform][elo] were visually compared. Implemented the [108-light acoustic field][domes], long bright train wall above the red fascia, white columns, steel and glass ledges, distinct near-bank halls, directional terminal strips, fare lines/reader furniture, and a compact dark-ceilinged bridge threshold for B. Materials, dimensions, glazing and shadows are stylized; dedicated reference lighting/photo textures and the commissioned sculpture are not reproduced. The [B photograph][bphoto] supports the rectangular doorway, floor mat, and blue Sammonsilta strip. It does not establish sill height or present closure hours.

## Gates left deliberately inactive

| Source | HSL role | Playability finding |
| --- | --- | --- |
| A n5002657888 | West terminal / AINOA M group | The exact current packed coordinate is +7.843 m at the DEM and blocked in the shell bw408585872. The terminal level is a different surface; no playable spawn. |
| B n4104748835 | Sammonsilta upper level 2 | DEM +7.322 m is blocked at grade. At +12.0 N2000, all 60 samples on the 14 m area centreline also intersect a visible extruded building when tested with a 0.32 m, 1.79 m body envelope. One source-specific opening/covered-walkway floor and a verified sill are required; do not just spawn above the roof. |
| G n6295234700 | Lower Itätuulenkuja street (lift U, below H) | Packed ground at +3.069 m is open, but it does not prove a usable lower door or access. The [2024 street U closure][clos] and [2025 route notice][helma] distinguish this street level from terminal T and upper Helmakuja. The model no longer draws a bus-level corridor terminating there. |
| H n6901808975 | Upper Helmakuja level 1 | Dated CityGML deck geometry supports +8.097 m N2000 at the mapped position; none of 66 outside-threshold samples agrees with packed grade (3.29–3.62 m lower). No public lift or ordinary-street connection. [Source, construction limits and next steps](./metro-tapiola-helma.md). |
| C/D, E, F/I | Other mapped public portals | HSL map only for this branch. Need exact alignment, levels, surfaces and verified route status. F in particular is not individually resolved in the floor diagram. These are not playable labels. |

Packed shell measurements concern the archived simulator geometry, not a claim that the real facilities are blocked. The version under review still needs terrain/shell cuts, level bridges, lower-bank collision and street-to-platform traversal proof, fare-post/glass collisions, boarding clearance, in-service destination signs, player return/Continue and both direction handoffs. Preserve surrounding AINOA buildings and footways. Rebuild only identified threshold volumes and include the actual updated tile hash in re-testing. A continuous common L floor is not the same as a fully navigable multilevel public station with working lifts.

## Proof

```sh
npm run ignores:sync && npm run build && npm run typecheck
node --test tests/metro-tapiola-architecture.test.mjs
.venv/bin/python -m qa.metro_tapiola_access web/city --study-y 12
.venv/bin/python qa/metro_tapiola_preview.py --quality high
.venv/bin/python qa/metro_tapiola_preview.py --quality light
```

The geometry suite checks entrance inventory, explicit elevated ledges only if supplied, bank endpoints/run lengths, fitted end transitions, approximate common floor coverage and no internal wall across the long aisle. `--fixture PATH` optionally loads the independent rail study's explicitly display-only JSON (only the Tapiola schema, both static track positions, no entrances, both playable and accepted-for-runtime flags false). This fixture cross-checks both lower flight end anchors and measures the renderer's real M300 door centres and both jambs on both tracks, 72 total samples with 7.86–8.15 cm horizontal distance and <4 mm floor-height difference in the static configuration. It does not create `metro.rc` or change the 3.5 m compiler acceptance gate. Separate native WebGL screenshots are **not** tests that the actual player walks in or boards at these entrances. Grey empty background behind the B fixture marks absence of the surrounding live city, not a dark backdrop to use in production.

Source 2D coordinates © OpenStreetMap contributors, ODbL. No photographs, floor maps or raw city bundles are staged.

[hsl]: https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_11082025.pdf
[operator]: https://www.lansimetro.fi/asemat/tapiola/
[section]: https://espoo.oncloudos.com/kokous/2022722-27-152537.PDF#page=2
[plan]: https://admin.espoo.fi/sites/default/files/2025-12/210430%20Tapiolan%20keskus%20asemakaava%20KH%2015.12.2025%20Ei%20saavutettava.pdf
[kansi]: https://admin.espoo.fi/sites/default/files/2022-09/7323_005.pdf
[deck]: https://www.lansimetro.fi/wp/wp-content/uploads/2020/05/tapiola-1.jpg
[bank]: https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/24721517987_0aaa5b83b1_o.jpg
[west]: https://www.lansimetro.fi/wp/wp-content/uploads/2019/04/25719044358_500314e79e_o.jpg
[elo]: https://www.elo.fi/-/media/files/ota-yhteytta/saapumisohje-metrolta-eloon-elokuu-2025.pdf
[bphoto]: https://commons.wikimedia.org/wiki/File:Exit_to_Sammonsilta_at_Tapiola_metro_station.jpg
[clos]: https://www.espoo.fi/en/news/2024/11/changes-temporary-routes-tapiola-25th-november-2024
[helma]: https://kaupunkiliikenne.fi/uutisartikkelit/muutoksia-kulkureiteissa-tapiolan-metroaseman-etelapuolella/


[domes]: https://www.lansimetro.fi/asemat/tapiola/viilean-valkoinen-tapiola/
