# Itäkeskus western covered passenger approach

Private east preview only. This is the common section west of Itäkeskus,
not the separate fitted non-public M1/M2 branches on the east side.
No timetable, vehicle pose, player route, city archive, terrain height,
walking access, collision or activation flag changes in the shell patch.

## Evidence and bounds

- The [City of Helsinki's published geotechnical appendix, existing
  conditions p.147][levels] names the Marjaniementie road bridge over
  the railway, parking on both sides under the existing traffic deck,
  N2000 rail +5.205 m and road/bus deck about +10.9 m. It distinguishes
  the existing station from the future construction proposal.
- The [City's 2026 5 cm orthophoto service][city-ortho] shows continuous
  existing construction over both rails, ending at a single skewed
  bridge lip, then openly visible rails and a depressed formation.
  BBOX for the inspection in EPSG:3879 is
  `25504090,6677375,25504335,6677530`; 2025 is an independent previous
  imagery layer for the same limit. The parking hall partitions and
  soffit elevations are not resolved by aerial imagery.
- City all-return LiDAR from 2021 [tile 677504a][laz], SHA-256
  `1234ccd12e5aeeabb6941f3e6170f9188af631c1546f72336273d5dae14c9708`,
  distinguishes an upper road/crown near +10.7–11 m from exposed
  lower rail-corridor point returns about +5.0–5.1 m N2000. It shows
  the westbound lower corridor by s281–282 and the eastbound lower
  corridor roughly 11–14 m farther west in the westbound-normal
  projection. This is not a railhead or an as-built clearance survey.
- Exact 7ce1eb8d V2 rail ways 300905151 W / 7970703 E name those two
  covered spans. The latter's portal projects to s294.6723 along the
  westbound axis. Fit the two roof edges conservatively at W279.35
  and E21131.4, both before their respective mapped open boundaries.
  Start inside the aligned last station structure at W174 / E21254.
  Separate transverse normals leave both rails and the real width
  **unchanged**. The filled volume is render only. There are no
  mid-tunnel partitions, passenger routes, artificial barriers or
  sidewall openings. The active two are represented; any appearance
  of the exceptional third track remains separate evidence/asset work.
- Finish and cross-section dimensions are deliberate approximate game
  art: common concrete shell, standing outside both physical stock
  envelopes. No competition proposal assets or mistaken western
  extension design profile were used.

The open side of the measured road lip is a local visual clipping
plane for street scenery when the covered camera is within 133 m,
below deck, and facing the open direction. The exact track/lining
groups are submitted once to the Metro scene, not drawn a second
time in the clipped street pass. Outside already-covered maps the
ordinary rendering path is unchanged. No artificial fog, darkness,
surface hole or motion gating hides the portal.

## Verification

- Exact native matching High and Light M1 westbound cab views at
  s127.123 with and without the enclosure preserve the very same eye,
  angle, clock and position. At the second approach capture the
  actual sky/streets are visible through the mouth before emerging.
  The normal outdoor pass resumes past the mouth and renders existing
  rails once. The existing actual open bridge has 42 street track
  submissions, no indoor duplicate. Regular scheduled Ride uses the
  same scenery and retains its separate 876 turnback duties.
- Actual authored meshes vs the padded articulated stock sweep:
  79,200 rays, minimum 4.212 m floor-to-roof from rail, 0.299 m
  rail-to-formation, 1.426 m lateral remainder beyond the padded
  stock. Existing volume/pose data was not altered. Reject mutated
  axis slices and ordinary/13-stop data.
- Browser ordinary twelve and Tapiola thirteen both still decline
  this enclosure, extra pin/assets and eastern cab mode even when
  run on this private app source. No deployment.
- A separate observed low-level **outdoor terrain** defect is now
  visible near the real exit. It was present in the base pack:
  packed mesh can reach +6.27 m on the westbound body margin
  compared with rail +5.334 m and independent raw ground +5.01 m.
  The shell patch deliberately does not change it. The separate
  correction below preserves the real bridge road and adjacent
  tile seams.

[levels]: https://www.hel.fi/static/public/hela/Kaupunkiymparistolautakunta/Suomi/Paatos/2020/Kymp_2020-06-09_Kylk_19_Pk/38121E4C-45C7-C5A3-B9A4-72A294F00000/Liite.pdf#page=147
[city-ortho]: https://kartta.hel.fi/ws/geoserver/avoindata/wms
[laz]: https://ptp.hel.fi/DataHandlers/Lidar_kaikki/Default.ashx?q=677504a&y=2021

## Separately qualified open-trench terrain receipt

The shoulder was not just too close in the screenshot: the existing
1 m tile produced actual old wheel and side-skirt intersections. The
private optional terrain asset is
`itis-west-trench-study.rc`, SHA-256
`7b2f1381c8e7b7957345dfdc5d08221a973f9431441465d019e4edd45117ecf1`.
It also requires the exact original compressed tile bytes `36_-23`,
`37_-23`, `37_-24`, the intact city manifest and the exact reviewed
16-stop railway. They are separate from base release authorization.

The reproducible generator uses the hash-checked local Helsinki 1 m
N2000 raster with a narrow tapered mask next to the stock rails. At
ten overlap vertices only, the raster saw an overlying bridge and
could not describe both levels; the separately pinned classified
LiDAR supplies 32–94 reliable lower returns there. That evidence
changes only a demonstrably wrong *existing lower* terrain vertex,
never an upper road vertex or the separately drawn upper geometry.
No road, building, plants, walls, walking access flags, material
IDs or neighboring cell bytes change. Three exact source fields
use the original 1 m triangles, not 2/4 m diagonals across the shoulder.

Final verification used actual M300 bogie centres, body poses and sized
wheel/axle/skirt sampling: 3,508,446 projected stock points at 0.1 m
train-centre steps in both directions. The original shows 125,640
wheel and 4,942 skirt contact witnesses; all candidate points remain
at least 0.08789 m above the exact lower terrain. The source per-vertex
and fixture tests witness exactly 1,030 lowered values, matching shared
1 m tile edges and unchanged complete non-height fields (including
traffic-level structures and source public-road data). Browser High and
Light snapshots confirm those three exact 1 m meshes, at the same
actual moving camera as the original. Scheduled Ride still works.
Both older modes refuse the extra terrain asset and all eastern scenery,
and the private terrain receipt never modifies its source files.

Reproduction: generate the optional bytes with
`qa/metro_itis_trench_receipt.py CITY TERRAIN_TIF LIDAR_LAZ OUTPUT`
and run `qa/metro_itis_west_cover.py CITY --require-trench` under the
separate reviewed local pin. The approximate wall and terrain art are
not an engineering survey or a public release qualification.
