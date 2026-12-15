# Uphill windows on stock tiles

Local check against 7c8e88d, 15 December 2026. The request was to inspect ordinary uphill glazing at Korkeasaari and Kultakruununkaari 1 and apply a general correction on existing packs. No city regeneration or publication.

## What changes

The detailed building pass already owns the generated window atlas. After the party-wall coverage check it can shorten a pane from below without moving the shell or cutting a hole. Invert the shader's rounded tangent on a vertical wall and trace the width of the glass on the one-metre terrain triangles. Check endpoints, grid lines and diagonal breaks both on the wall and 20 cm outside. The latter is a check for an abrupt edge near the wall. It does not sample a road deck or a roof.

Require more than 5 cm of intrusion on the wall, contact outside and peaks agreeing within 25 cm. These are conservative visual tolerances, not survey accuracy. Leave 5 cm above the higher peak plus the existing trim allowance, rounding the sill upwards to an atlas byte. Require 60 cm of nominal opening below the head to retain a usable partial basement window. Arches and byte quantisation can reduce that height. Retire a generated balcony recess and grille only when its own glazing is shortened. The head, width, row, phase, signs, wall triangles and collision data stay put.

No correction for generated entrances, fitted sashes, front manifests, Sompa details, landmark shells, roof setbacks, leaning walls or bays failing coverage. Replaced buildings still use their own kits. Invalid grid length, non-finite or out-of-cell traces and incomplete exterior support give no correction. The owner tile alone supplies heights, so loading a neighbour cannot change a choice. The skyline lacks this grid and retains its previous atlas. A distant transition can therefore change a sill. Coarser terrain levels can also differ from the detailed trace.

Packed heights alone cannot identify a planted roof, passage, buried garage, exterior stair or true floor level. No terrain, crossing, retaining edge, door, deck, route, roof or walking surface was changed. A plausible but incorrect height can still shorten synthetic glazing. Deeply buried rows, abrupt drops and glass across owner boundaries can still meet the bank. Investigate these with surveyed entrances and retaining geometry before changing floors.

## Repeat the comparison

Run `npm run build && npm run typecheck` and `node --test tests/openings.test.mjs tests/roof.test.mjs`. Set `UPHILL_CITY` to a pack directory for the optional all-cell test. Add `UPHILL_DETAIL=1` for tile, source ID, zero-based floor, per-building atlas index and old/new sill bytes. It builds each hydrated stock shell twice with the same front manifest, once without the grid and once with it. Counts include shells evaluated outside the live replacement selector and hidden or occluded bays. They are candidate counts, not a census of visible defects.

| Pack | Tiles | Shells | Nonempty bays | Shells changed | Raised | Upper rows | Ground shop panes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Kaari | 2,171 | 21,744 | 1,556,965 | 7,661 | 49,081 | 4,998 | 21,366 |
| Initial extended | 3,632 | 37,699 | 2,387,938 | 11,500 | 75,586 | 6,219 | 25,840 |

Shop counts use the two original ground shop sill bytes, 26 and 41. Ordinary examples include b740903 and b748714 in -10_-10. A local Node CPU sample used every twentieth sorted Kaari tile, 109 hydrated cells, a warm-up pair and six alternating pairs. Median mean build and geometry disposal time per cell was 0.57 ms without heights and 0.62 ms with heights. This excludes decoding and GPU work. No extra texture, vertex channel or draw pass.

## Offscreen checks

Use the [burial cameras](burial.md) with a clean base web root and a changed root sharing the same packed data. Extend `CAMERAS` in memory before calling `capture` in qa/burial_views.py with the following eye and aim pairs.

| Camera | Eye | Aim | Changed pixels |
| --- | --- | --- | ---: |
| zoo | 2198, 11, −705 | 2191.45, 9, −709.59 | 3,600 |
| court | 3897, 10, 17 | 3905.54, 8.7, 13.50 | 2,373 |
| west | 3899, 10, 26 | 3907.78, 8.7, 23.17 | 2,516 |

Nineteen paired 800 × 500 headless WebGL views, summer clear at 13:00. Count a pixel when any RGB channel changes by more than 10. The original slope camera mostly sees a roof. The closer zoo view shows b832899's second lower window clearing the path with its timber sill visible (57 to 139). The leftmost pane still intersects the path. On b878284 the centre display in court and the blue pane in west gain a masonry base. Four bays changed there including one upper window. Other low displays and the doorway near the garage remain partly obscured. The stair entrance location is uncertain.

Line 12 square (12-0) changed 8 pixels at both 15 and 60 Hz. Road (12-1) changed 337 and 112 respectively. These are simulation steps and the counts include frame variation. Threshold, deck, roof and retaining controls had zero pixels above tolerance. Tunnel changed 815 pixels, with shorter generated glazing on the building beside the approaches. The decks still obscure the portal.
