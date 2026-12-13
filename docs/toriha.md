# Hakaniementori • entrance C and the market aisle

Local work, 14 December 2026. The request was to identify the tan block beyond the stalls, match the service week, enrich the square and retain clear walking routes and views from both directions of line 12. Tested in a scratch copy of the surfaces worktree. No main-branch change or public build.

## Identification and dates

The sightline from the aisle hits **b761168** in RC 1_-6. Helsinki register feature 761168 (WFS 48801, RATU 2063, VTJ 1031710114, GML BID_7edbf938-a27c-4aa7-b632-71f706e526e4) is Siltasaarenkatu 7, 1982, a concrete structure with a 20-triangle shell, +2.540 to +7.861 m N2000. It is separate from the hall b741097 and the small kiosk b788417 farther east. The southwest corner E 25497269.33 N 6674054.99 in EPSG:3879 becomes X 269.33 Z −1054.99. The model uses all four RC corners. Only the generic visual is suppressed. The original source feature, ground, wall collision and identification remain.

- [City of Helsinki survey and registers, Helsinki 3D](helsinki-sources.md), CC BY 4.0. Normalized buildings SHA-256 `e8e1b92c761084468f1853d2ec195e0387d036aa2a12097d1be2084566f46ffb`.
- [April 14–17, 2026 orthophoto](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi), © Helsingin kaupunki, kaupunkimittauspalvelut. Local inspection of 1_-6 shows a dark rectangular roof, equipment, scattered stalls and much open paving. Tile SHA-256 `2b2a0593065fe0f18077117b2554fc1ad31dc3f6d7227913aed33b07de6950b7`. No imagery shipped.
- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. [Station way 35373174](https://www.openstreetmap.org/way/35373174), construction stairs 18377012 and corridor 300327915 support a station entrance. Bike nodes 14175282033 and 14175273469 fall inside the municipal shell. Only a short bank of loops is interpreted just outside its southeast edge. The two seating groups are artistic additions near light nodes 1568436074 and 1568436078. Local features JSONL SHA-256 `7aa8b87a5f2ad0f1a826be9d2d1190907963b48e2d4c7718360b3c5c16251622`.
- The [December 2021 entrance photograph](https://commons.wikimedia.org/wiki/File:Entrance_to_Hakaniemi_metro_station.jpg) shows dark curtain glass, paired doors, red bilingual fascia, blue C and bins. [Kaupunkiliikenne’s notice and HSL diagram](https://www.sttinfo.fi/tiedote/72363863/hakaniemen-metroaseman-torin-puolen-kulkuyhteys-metron-ja-katutason-valilla-poissa-kaytosta-to-1.10.-alkaen?lang=fi&publisherId=17506758) confirm that C closed on 1 October 2026 for escalator transport. Retail access remained via D and E. Keep C closed for the 14 December timetable week, including when changing weather or season. Recheck before moving to spring 2027. The yellow notices interpret the closure. Actual worksite hoarding was unverified.

## Integration

Copy the new landmark directory, test and this note into the surfaces checkout. Apply the local `.local/toriha/integration.patch` from the project root using an absolute patch path in the destination checkout. The single Halli hook registers the replacement, creates the meshes once, tests furniture occupancy and updates and disposes the shared sheet. Signage inherits the parent's market visibility, including Sunday, the 06.30–15.00 interval and deferred opening around a walker. One 1024² procedural sheet covers painted reflections, notices, Finnish produce cards, cloth motifs and illustrative prices. No copied photographs or commercial artwork. There is no underground interior. The reflections are static and repeat on adjacent sides.

Use the surfaces grade rebuild before integrating. Tested tile SHA-256 `873e2cc7f79ac259bf0149f199509b299b7d50a2754f24039b4c6a2d0d5c505e`. Run `node --test tests/halli.test.mjs tests/toriha.test.mjs` there. Seven passed. The old root bundle with the excavated courtyard skips the seat-height check and would leave the northern seats floating. The rebuilt court still has a dip northeast of the pavilion near (286, −1078), about +0.8 m amid paving near +2.7 m. The north view exposes a strip of plinth. Review the west feather of compiler/market.py in a future bake. No renderer grade change.

## Repeatable visual checks

Scratch harness `.local/toriha/qa/toricheck.py` extends qa/stage.py with production decorate and fronts, without vehicles or UI. Local pre and final PNGs and logs stay outside Git. Chromium 160, ANGLE Metal on Apple M1 Max, 1440 × 900. Clear summer noon except the winter night. Times are elapsed milliseconds around three renders with animation callbacks, including first-use work, and vary with scheduling. They are unsuitable for estimating sustained frame rate.

| View | Eye → aim, vertical degrees | Calls before → after | Triangles before → after | ms before → after |
| --- | --- | --- | --- | --- |
| Aisle | 286,4.457,−1038 → 283,4.6,−1046, 56° | 195 → 199 | 683721 → 690191 | 202 → 206 |
| Court | 295,4.277,−1075 → 297,7,−1129, 45° | 179 → 181 | 733710 → 739922 | 25 → 30 |
| 12-0 | 248.215,6.132,−934.653 → 276,5,−1065, 46° | 222 → 226 | 971821 → 978291 | 31 → 28 |
| 12-1 | 311.474,5.261,−942.748 → 276,5,−1065, 46° | 210 → 214 | 947035 → 953505 | 28 → 21 |
| 23.00 | 286,4.5,−1044 → 276,5,−1064, 54° | 191 → 194 | 834401 → 840715 | 108 → 105 |

Both approach eyes use route.nearest(276,−1065).s minus 32 m with a 2.7 m lift and a look toward the pavilion. The lettering is small at this range. The aisle canopy hides the left part of the sign. Check the counter from (286,4.41,−1044) facing (281,4.23,−1044) and the north wall from (267,4.5,−1090) facing (277,5,−1070), both at 54°.

Ground.move covered X 286 between Z −1080 and −1036 both ways at 2 m/s, 15 and 60 simulation steps/s, noon and night. All eight sweeps completed. Pavilion centre stayed blocked and stall centre released at night. Separate 36-frame rendered walks from Z −1037 gave 578/584 ms by day and 574/583 ms by night after the first callback, WebGL error zero. These used fixed movement steps with normal display callbacks. The route checks were stationary approach views.
