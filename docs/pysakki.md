# Short and narrow stops

Local southern build, 14 December 2026. Preserve measured widths, clear a continuous walking route, and keep the Valmet boarding points off the ramp. No city rebuild or source-data edits are needed.

- The nine platforms below 2 m get a single shaft 0.33 m in from the back and 2.65 m forward of the stopping point. This puts it between doorways. Its 0.60 m flag uses the existing bilingual atlas on both faces. Two brackets hold the track-facing display below the flag. The player collision radius includes the shaft. Below 1.40 m the kit rejects the width.
- On kerbs below 34 m, queues use the five Valmet chord-frame entrance positions. The cab partition shifts the first entry 0.41 m rearward. A passenger may complete the final 0.16 m to an open Valmet entrance, accounting for the curved rear landing at H0431. Other vehicles retain 0.10 m.
- The 24.97 m outer-jamb span comes from the same Valmet dimensions used by the southern compiler. Ramp runs range from 0.60 to 2.30 m. The mesh splits short slabs at each crest without adding a painted joint. At H0813 the 25.40 m kerb leaves too little space for full ramps beyond the jambs. The outer edges of the openings overlap the slopes, although all five entry points land on the flat. This is a gameplay approximation, not an accessibility survey.

## Reproduce

Run `npm run build`, `node --test tests/pysakki.test.mjs` and, with the southern city installed, `python3 qa/pysakki.py` in the project environment. Captures go under `.local/captures/pysakki`. The two approaches to H0432 and the window, open doors and distant approach at H0813 use nine moving frames each. The fixture uses sample departure data. Scenery and terrain are omitted to expose the kerb.

The fitted paths file (SHA-256 `b4ba13176723ab07329df92c1c67cfe825d1cd849cc59fada0911df4bbe5ee22`) gave 26 short platforms, nine narrow, 31 distinct. All 155 entrance samples were walkable with rendered height within 15 mm of collision. All 62 longitudinal walks passed. Chromium WebGL 2 on Apple M1 Max showed correct lettering on both faces. The flag is identifiable by colour at 52 m. Text needs a close view. Check street occlusion and other traffic in the integrated game.
