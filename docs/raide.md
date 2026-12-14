# Helsinki Central platform signs

The station verification covers tracks 1–19, both platform directions, hall and cross-concourse approaches, open-air supports, clear walking space, seven static Sm5 destinations and no simulated departures.

## Fit and references

The [2018 Helsinki platform photograph](https://commons.wikimedia.org/wiki/File:Helsinki_Central_Station_2018.jpg) in the station contact sheet shows paired cases on column arms. The number sits above a white dial at the track end of each blue screen. The second glass-hall reference in the [canopy study](laiturikatos.md) helped check the mounting height against people and trains. The graphics, hands, housings and arms are original. No photographic pixels ship. The photographs establish the visual arrangement. Exact current sign locations, typography, screen layouts and translations have not had an on-site audit.

Use [createRaide](../src/raide/index.ts) after populating the terminus stock array. Add the returned group to yard.group, append its posts to the station-local collision list, call update(ctx) while visible and dispose before disposing the yard. The module detaches itself. Its one new support is at (0.46, −270) on the eastern island. All other cases use the glass-hall columns, western concrete piers or existing overhead-line masts. Keep the axes in sync if these models change.

The two-sided displays use pad.track, pad.side and pad.ref. A parked set contributes its line and destination from the Sm5 group name. The empty screens stay dark blue. A clock shows the same simulated hour as the tower, rounded down to a minute. Only the hands move. There are no scheduled times or boarding prompts. Platform repeats use the same atlas. Bilingual direction signs distinguish the central hall from the east and west approaches.

## Reproduction and measurements

Run `node --test tests/raide.test.mjs`. With a compiled yard the third test checks the eastern foot against deck spans and housing vertices against the mapped tracks and branches. The fallback fixture exercises numbering, destinations, clocks and disposal. In the combined terminus copy all three passed. Minimum measured horizontal distance from metal vertices to a track centreline was 1.824 m. Except for the new post, all hardware cleared 2.5 m above the +4.10 m deck.

Run `.venv/bin/python qa/stage.py platforms platform7 western hall` after integration. Additional repeatable views use the stage helper `inside(eye, aim, lens, hour)` with summer and clear weather.

| View | Local eye | Local aim | Lens | Hour |
| --- | --- | --- | ---: | ---: |
| 5 and 6 | −32, 5.75, −66 | −32, 7.36, −81 | 47 | 15.2 |
| Return | −31, 5.75, −96 | −31.6, 7.5, −81 | 48 | 22.6 |
| East | 1, 5.75, −254 | 0.46, 7.35, −270 | 43 | 14 |
| West | −111, 5.75, −211 | −111.9, 7.37, −226 | 44 | 14 |
| Across hall | −34, 5.75, −66 | −71, 7.2, −69 | 57 | 14 |

Chromium WebGL 2 on Apple M1 Max Metal at 1440 × 900 rendered ten views. Toggling the sign group in the combined city added 3 draw calls and 5,652 triangles, with one mipmapped 2048 × 1024 sRGB atlas. A three-metre camera move with the game hour advancing from 15 to 15.1 gave matching final clock positions and no GL errors at 15 and 60 update/render steps. These are fixed-step checks, not measured frame rates. The scratch harness exercised CityView and the terminus without the driving HUD or a full line 12 journey.

The full numbers remain visible farther away than the Swedish subtitle. At grazing angles a column can hide the inner edge of a screen, and the long-distance views reduce clock ticks to a white disk. The wing guides indicate routes to groups of tracks, without modelling every intermediate sign.
