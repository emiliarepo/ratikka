# Complete upper windows on stock walls

The owner asked for a citywide check of missing and cut windows, including streets away from the tram. This local replay uses the 3,632-cell extended pack with manifest SHA-256 `56fc76f040446547b3fc99fb39cffca836837dd51b2a82bc51dbaa874e9517c8`. It changes no packed data.

## Two different cuts

On the waterfront at `21_0`, building `b793860`, plane 181, the wall ends at 4.761 storeys. All three top bays had room for glass. The [window planner](openings.md) required clearance for the largest normal design, including its surround. Failure blanked the bay. The same decision left a gap under a sloping eave on `b740903`, plane 665 in `-10_-10`.

After a failed fit, the planner now tries a single sash in the same upper bay. Its width is 45% of the pitch. It runs from 28% to 64% of the storey before byte rounding. The same union of visible triangles must cover the entire rectangle with the style's jamb, sill and lintel allowances. Interior cuts still veto it. The [uphill check](uphill-openings.md) still runs where terrain is available. Ground rows, fitted frames, landmark and Sompa shells do not get this fallback. The measured skyline shares the planner but lacks some address and terrain information.

At `-10_-10`, building `b753709`, plane 58, column 0, row 2, the glass fit under a rake. The balcony recess rose to 94.2% of the storey, above the 81.1% clearance checked for the head. Test the recess separately across its 85% width and down to 4.6% of the storey. A failed recess keeps the glass and drops the balcony decoration. Rhythm byte 85 marks a plain pane. It also keeps full-height office backing off the short sashes. The other bay ordinals, widths and lighting seeds stay in place.

## Packed comparison

The audit groups the client's near mesh by building and atlas offset. It excludes 176 ground slots masked by fitted fronts and uses the game replacement inventory. Column and row start at zero. GEOS unions each plane in bay coordinates on a 0.00001 grid with a 0.00002 outward tolerance. The reference spans 27% to 73% across and 25% to 74% up. A lost opening is a complete reference with no active pane. A partial reference intersects the wall but does not fit. For active glass, the check includes 2.5% extra at both sides and above the head.

| Measure | Before | After |
| --- | ---: | ---: |
| Planes with a grid | 260,083 | 260,083 |
| Whole references | 2,494,948 | 2,494,948 |
| Partial references | 461,420 | 461,420 |
| Lost whole references | 140,031 | 62,287 |
| Active openings | 2,355,402 | 2,441,496 |
| Glass encroachments | 0 | 0 |
| Clipped balcony recesses | 5,523 | 0 |

The 86,094 additions span 8,621 building IDs in 1,700 tiles. Of these tiles, 371 lie entirely more than one kilometre from all 32 route polylines in `paths.rc`. They account for 9,692 new panes. Across the city, 77,744 additions fill whole references. The other 8,350 fit where the larger reference did not. No previous pane changed width, sill or head. Three further recesses failed the renderer's exact fit within the audit tolerance. The comparison checks those cases separately against a 0.00005 expansion. Of the 62,287 remaining blank whole references, 46,525 are ground slots. Entrances and shop signs need their own clearance rules.

These counts describe generated candidates. They cannot establish actual windows, occlusion, correct floor heights, exposed glass above terrain or every trim pixel. Small sashes repeat across long offices. Simple distant footprint proxies still use a separate grid.

## Repeat the check

Build the baseline at `93f7c49` and the candidate with the same city. Use the candidate's camera script with `--web` pointing at each built web root. Keep the two atlas directories separate. Run the first audit in the baseline checkout and the comparison in the candidate checkout.

```sh
npm ci
python qa/whole_openings.py .local/before
python qa/whole_openings.py .local/after --baseline .local/before
npm run typecheck
node --test tests/{openings,roof,skyline-geometry,skyline-residency}.test.mjs
python qa/whole_views.py .local/views-before --web .local/base/web
python qa/whole_views.py .local/views-after
```

For one wall group, add `--tiles=21_0` to both audits. Each output contains `atlas.gz` and `bays.txt`. The latter lists category, tile, building ID, plane offset within the building, column, row and three atlas bytes. Offsets identify planes across these renderer revisions on the same pack. A rebuilt or reordered mesh can change them.

## Matched views

Headless Chromium WebGL 2 captured summer daylight at 13:00, 800 × 500, Light and High at 15 and 60 simulation steps per second. The cab and seat 1 use line `12-0` at 245 m and `12-1` at 1,400 m. Four wall views, a distant view and a threshold control complete 40 pairs. The office and setback targets are 1.74 and 2.00 km from the nearest packed route. At `26_-16` building `b740059` gained 28 panes on plane 1. At `23_-15` building `b740114` gained 24 there. The second view still shows water at the frontage and a tree crown across the roof. The camera comparison does not measure GPU cost or validate the adjoining ground.

All camera positions matched. Count a pixel when any RGB channel changes by more than 10. The office changed 14,409 pixels on High and 14,471 on Light at both rates. The short upper windows now have masonry around them. The rake changed 9,405 and 9,447 pixels respectively. The threshold control stayed below tolerance except for 542 pixels left of the door on grass and paving at High 60 Hz. The line 12 cab pairs varied by 64 to 371 pixels and passenger pairs by zero to 38. Moving scenery, shadows and streaming can also affect these counts. The distant High pair had different draw counts between builds, so use the atlas comparison for the exact opening counts.

## Street-level follow-up

The owner asked for reliable ground windows on ordinary streets, including off-route buildings. Repeat the commands above against `9335688` with the same 3,632 cells. Also run `UPHILL_CITY=web/city node --test tests/openings.test.mjs`. These results are local.

The reference rectangle misses several parts of the normal fit. A generated door needs a threshold at the floor. A shop needs almost the full pitch and 97% of the storey for its fascia. A plain window needs space below the sill for the cap and shadow. Even a complete reference can sit above a wall cut, behind a bank or on a low screen.

After normal fit fails, preserve the central entrance slot even if blank. Try the short upper sash on other ground bays without a shop sign or shop lighting. Require uninterrupted wall across both jambs from below the sill to the top of the storey. A glass-only fit admitted a low brick screen on plane 1 of `b740842` in `-13_3`. The full course requirement keeps it blank.

Use the [uphill traces](uphill-openings.md) across the entire surround. Reject either peak at or below 50 cm beneath the floor. Require the peaks to agree within 25 cm and leave over 5 cm below the trim. The 50 cm limit rejects apparent drops toward another level. These are conservative visual tolerances. Absent or partial terrain, leaning faces, roof setbacks, fitted buildings, mapped fronts and custom shells receive no new ground panes. Neither the collision mesh nor the skyline changes. A distant transition can still hide a pane. A terrain peak cannot identify a road deck or prove the real use of an interior.

### Packed ground rows

Of 46,525 blank whole ground references, 18,981 occupy the generated entrance column. Another 8,902 lack continuous wall for the smaller surround through the full course. Of the rest, 16,719 pass that geometric check but remain blank under the terrain and building exclusions. The GEOS counters group those exclusions together.

The 1,923 additions all fill whole references. Of these, 1,557 are on rows using the generated shop design and 366 on other rows. Across 850 building IDs and 508 tiles, 106 additions fall in 72 tiles entirely over 1 km from the 32 packed routes. No route information enters the renderer. The near audit counted 2,443,419 active panes, 60,364 blank whole references across all rows, 176 masked slots, zero cut panes and zero clipped balcony recesses. All previously active dimensions and rhythm bytes matched. The separate uphill replay over 37,697 stock shells raised 75,687 existing sills including 6,279 upper panes.

### Matched daylight views

The additional [cameras](../qa/whole_views.py) use the same summer 13:00 lighting and pixel tolerance as above. At both 15 and 60 Hz the classic wall (`-1_0`, `b743991`, plane 173) gained arched panes with visible sills. Light changed 14,941 pixels and High 14,889. The functional wall (`-1_-13`, `b752792`, plane 1) gained rectangular windows beside the existing door, changing 16,572 and 16,446 pixels. The screen and threshold changed zero pixels in all four pairs each. Both directions of line 12 changed 1–12 pixels in cab and 2–6 in seat 1. An exploratory courtyard view faced an intervening wall and showed no improvement.
