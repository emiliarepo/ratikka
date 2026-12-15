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
