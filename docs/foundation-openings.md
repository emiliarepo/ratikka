# Checking doors after a foundation repair

The [stock threshold survey](stock-entries.md) counts doors eligible for a ground check. A wall can already have a door when its tilt excludes it from this count. Compare the opening texture and original wall vertices before interpreting an increase in reports as new doors.

## Reproduce the difference

Run after npm ci. The focused case contains two surveyed triangles and a two-triangle support from Yliskyläntie 2, b750450 in 30_-7. It uses flat ground to isolate plane selection. No private pack is required.

```sh
node --test --test-name-pattern='vertical threshold survey' tests/openings.test.mjs
```

The renderer groups faces in descending horizontal span, breaking ties by normal. The first face defines the plane used for grade tests. The original wall has a normal with vertical component 0.0000647173. The added panel leads the group with a vertical component of zero. Both fit the same wall within the grouping tolerance. Only the latter satisfies the grade check requiring an absolute vertical component below 0.000001. The central ground bay already has a nonzero width and sill byte 3. Its atlas bytes, survey positions and shader coordinates survive the repair.

## Packed replay on 15 December 2026

Compared the 1.4 F pack with two local repairs using the renderer at d96d78d. Both clones keep the source triangles as a prefix. For each extended building, hydrate both tiles, run buildingKit separately with the owner grid and fronts, and compare the original position and normal arrays. For each distinct original atlas offset, find its first triangle and read the corresponding offset from the same vertex in the repaired mesh. Offsets can move as planes change order. Read the bay count and levels from fieldInfo.w and fieldInfo.z. The central door starts at texel offset plus floor(0.51 × bays) × levels. Compare all four bytes and check every previously populated opening still has positive width. Review changes in fieldInfo and colour separately, including faces that split off a group.

* The approach repair appended 179 panels on 111 buildings in 89 tiles. Original positions and normals matched. All 943 populated central ground bays on the original planes retained their bytes. The survey covered 643 before and 656 after, taking the city from 53,100 to 53,113. All 13 additions on 12 buildings followed the tilt rule above. At b741847 the vertical component changed from −0.00131945 to zero.
* Three buildings changed window bytes. At b754365 a previously empty bay gained a compact pane. At b760608 two uphill sill bytes rose from 57 to 99 and 92. At b754163 one rose from 57 to 98. At b743267 a 1 cm high eave sliver separated from the main wall and took the roof finish. The eight-storey pitch changed from 3.02875 to 3.0275 m. No opening was lost.
* The hillside clone appended two panels to one building. All 13 populated central ground bays matched, with four threshold reports both times. Original shader coordinates and opening bytes matched.

The two packs use the same panel encoding as earlier foundations. Sorting every below-base triangle last would also change existing façades. Keep the current layout. A future requirement for bit-identical wall shading would need a way to distinguish the new supports from legacy geometry.

## Matched views

Use qa/burial_views.py on the original and approach packs with the same client. Keep square and road at 15 and 60 Hz. At 60 Hz use the additional cameras below with a 57 degree field of view, clear summer at 13:00, High, 800 × 500. From each centre move the eye 4 m along the outward normal at floor + 1.65 m. Aim at the centre at floor + 1.4 m.

| Building | Centre x, z (m) | Floor (m) | Outward x, z |
| --- | --- | ---: | --- |
| b750450 | 5876.2125, −1245.0875 | 6.56 | −0.975978, 0.217868 |
| b750450 | 5872.605, −1242.8325 | 6.56 | −0.218711, −0.975790 |
| b741847 | 7069.1253, −5075.6238 | 8.84 | −0.484930, −0.874553 |
| b743267 | −23.055, 1386.485 | 9.92 | −0.948683, −0.316228 |
| b754365 | −2252.331, −3324.025 | 14.92 | −0.998366, 0.057150 |
| b760608 | 6225.555, −1737.7325 | 18.22 | −0.974877, 0.222742 |
| b754163 | 6242.5317, −2811.275 | 6.71 | −0.347100, 0.937828 |

Both Yliskyläntie doors and the b741847 door were visible before and after. The b741847 pair matched exactly. The uphill panes cleared the grass in the sampled views and the compact pane fit the blank bay. At b754163 the neighbouring door still meets the bank partway up its bottom rail. The camera at b743267 checks the ground floor only. The eave change comes from the mesh comparison. Across 14 matched pairs the scene checks passed in headless Chromium. Square matched exactly and road differed by 260 and 52 pixels at 15 and 60 Hz respectively, counting differences above 10 in any RGB channel. The local menu audio returned 404 in both builds.
