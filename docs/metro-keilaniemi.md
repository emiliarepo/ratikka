# Keilaniemi: private 11- and 12-stop previews

This is an opt-in Keilaniemi station build, not a production release. The existing eight- and ten-stop packs neither register this station nor hide its four source city buildings. The preview uses the existing runtime data from [western expansion prep](metro-west-next.md). The exact 11-stop metro file tested here has SHA-256 093f7db074a24ce9806671053977ffbcd25c0eb7cc3b2334442d9090b2526dc7.

| Door | HSL plan: route | Preview |
| --- | --- | --- |
| A / Keilaniementori | South pavilion 0 → A/F hall −1 → island −2 | Separate faceted glass pavilion; upper and lower three-lane banks. |
| F / Keilasatama | Small shelter 0 → non-moving stairs / lift → long underpass → A/F hall −1 | Physical compact stairs and the signed eastern throat into the same shared room as A. |
| B / Keilaportti | North pavilion 0 → B/G hall −1 → island −2 | North pavilion and distinct turning hall, two three-lane banks. |
| G / Keilaranta | Small shelter 0 → non-moving stairs / lift → underpass → B/G hall −1 | Physical stairs and the signed throat into the same room as B; Line 15 transfer remains on the existing city graph. |

A↔F and B↔G are physical walking routes. Do not select a different numbered exit with a menu to change rooms. From F/G keep moving into the room past the jamb and vending machine before turning toward the island or the other street. Both halls remain independent of each other and connect only on the common island inside the paid area. The 90 m island serves the existing real destinations; the westbound ride arrives at the preview boundary and passengers cannot continue to an unloaded station. Eastbound boarding uses the service timetable, actual M300 door envelope and current dispatcher.

The exterior uses the four pinned source footprint IDs only (bw404404551, bw404404553, bw408848204, bw408848206), with new vertical models and open thresholds. The original city shell records remain in the archive and are masked only with this station installed. No Line 15 route, surface paths, terrain tiles, stop layout or other buildings are replaced. From the actual game all four threshold walk-ups checked dry and open on the fresh regional surface build.

## Where the fit is approximate

- The [HSL passenger sheet](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/keilaniemi_865x1180_62024.pdf) determines public topology and levels, not metres. HSL −1 is a ticket-hall label; it does not mean −1 m elevation. The south and north real hall slab levels, wall lengths and mezzanine widths are not surveyed here. The selected −1.10 and −2.20 m game levels give plausible fitted proportions beneath the modeled thresholds.
- The [ALA plan, photos and sections](https://ala.fi/work/keilaniemi-metro-station/) informed angled pavilion faces at A/B, the cobalt short-bank and hall envelope, metallic ceiling and lowered white island side bands. The usable stops remain where the rail fit put them. The 30° moving flights preserve the bank silhouette; the lower projected runs are 34.9 and 33.0 m including comb transitions rather than the approximately 25 m OSM traces to the longer mapped island. Entrance/exit angles match that fitted bank, not a construction survey. The four shell roofs use original triangulated geometry, not extracted cadastre heights.
- The F lower walk is intentionally fitted to the right of the south public hall so the underpass does not cross the sweeping main route at the same level. Its modeled projected underpass is **44.1 m** after the lower stair landing, versus **62.8 m** mapped. G is closer: roughly **50.5 m** after its stairs versus **54.2 m** mapped. The mapped underpasses use OSM 408848205 and 408848504, and the compact stair shelters simplify the actual multi-turn footprints. Exact F geometry and furniture placement remain an architectural fidelity gap, not an access failure. Do not infer the original width from the centerlines.
- Lifts are visually represented but not operable; this is not an accessibility simulation. The original tube art is not reproduced. Street buildings surrounding the traced shells remain generated; construction-age differences are not evidence of present-day conditions.
- The station visuals and original pragmatic luminaires are authored game geometry. Publisher photography and architect figures were inspected for reference only. Derived OSM footprint/route geometry remains attributed to © OpenStreetMap contributors (ODbL); HSL provides the timetable (CC BY 4.0).

## Checks

Build with the eleven-stop preview installed in a local test city. Keep the 8/10 predecessors available when comparing; they do not have a Keilaniemi public route.

    npm run build
    node --test tests/metro-keilaniemi.test.mjs
    .venv/bin/python qa/metro_keilaniemi.py --rays
    .venv/bin/python qa/metro_keilaniemi.py

The source-independent walker suite covers 29 checks, including convergence from all three moving lanes at 15/60 Hz and exact geometry alignment. The renderer probe exercises both banks, both corridors, physical floor/roof and the four thresholds in Light and High: 3,816 interior rays, 36 jamb rays in each tier, minimum 2.665 m clearance on the checked lines. The game browser replay walks all four real doors to the platform, returns correctly, crosses both public halls from both sides, boards the eastbound train, and rides from Koivusaari westbound to a full berth, opening doors and disembarking at Keilaniemi. It exercises desktop High and a narrow touch-configured viewport in Light; this is not a physical phone hardware test.\n

Final compatibility run: 108/108 across the focused regression set on the 10-stop build and 105/105 on the 8-stop predecessor. Both are unchanged when installing this optional station package in the code and serving their original data.


On the 12-stop preview the same station is no longer the western terminus.
The browser test now disembarks from the Koivusaari run, boards **that same
westbound train** at Keilaniemi, and checks that it reaches Aalto-yliopisto,
opens its doors and ends the ride on the correct side. There must be no
onward boarding at Aalto-yliopisto. The 11-stop control still exercises the
earlier end-of-service at Keilaniemi.

## Exact 16-stop A/B public-approach audit (17 December 2026)

The current [HSL diagram][keila-map] puts **all four** thresholds at street
level 0 and marks each entrance step-free. The actual stations have two
separate ticket halls at level −1, one under each pavilion. A/F use the
southern hall and B/G the northern hall; the diagram assigns Line 15’s
Keilaniemi interchange to G. The [operator’s 2026 escalator notice][keila-work]
independently confirms those shared pairs and distinct short and long banks.
The labels 0, −1 and −2 are levels, not elevations, and the notice does not
make either unavailable in December. Photo/site references are the [owner’s
station page][keila-owner] and [ALA design drawings][keila-ala]. No new lift is
certified by a map symbol or by a static review.

| Pavement | Exact archive vs current mapped approach | Evidence limit |
| --- | --- | --- |
| A / south Keilaniementori side | [OSM 489569062][keila-a-walk] is a 6.306 m paving-stone route to [A n4107557023][keila-a-node]. The rounded fitted game threshold is 1.293 m away. Keeping to the real path crosses its legacy depth at **1.545 m sideways** vs a .95 m allowance; even at its innermost movement threshold it is 1.174 m away. No global tolerance change is justified. | Archive pavement at the mapped point: +6.736 m, raw terrain mask clear (not the wall-capsule result). 25/27 body-width samples match a municipal walking surface and the loaded archive within .17 m. The municipal corner near the exact threshold is +6.4667 m: use the **same packed apron** for a loopback fit, not a purported surveyed sill or new grading. |
| B / north Keilaportti side | [OSM 489569060][keila-b-walk] runs 2.116 m from the real cycleway to [B n4107580282][keila-b-node]. The legacy door is 1.128 m away, but the exterior connector meets its plane .212 m off-centre, within the current .95 m allowance. | The archive has +6.051 m pavement and a clear raw terrain mask at the mapped door. The only CityGML hit there is `Road_415146418` at **+3.411 m**, and no body-width point of this sample agrees in height. Treat these as conflicting vertical references; neither establishes the actual sill. Do not copy A’s adaptation, or use the lower survey lane for B. A dated threshold photo and measured north-apron surface are still needed. |

The [City’s December 2026 starting-point decision][keila-block] explicitly
places both Metro pavilions opening onto Keilaniementie, not the park deck
roughly nine metres higher. Much of the adjoining development plot is
fenced, with a separate temporary pedestrian bridge into the park; that
is not an additional station entrance. The adjacent [2021 SARC draft][keila-next]
shows drawing levels +6.10 and +6.15 beside Metro annotations on its
1:400 street-floor sheet. This is a useful candidate independent of our
packed pavement, not an as-built, georeferenced sill. Confirm the drawing
location and vertical datum before interpreting its close agreement with
+6.051 m; do not make +3.411 m a second approach or assume +6.15 m is exact.

The [City’s public field survey and 2024 terrain][keila-geodata] independently
support the higher B neighbourhood. `Korkeuspiste.408828138` was surveyed in
October 2017 at +5.967 m N2000, 7.772 m from the mapped B threshold;
`Korkeuspiste.714023234` is +6.096 m, 31.152 m away, in September 2026.
Neither is a reading on the sill. At that sill the 2024 TIN returns +5.2706 m
by mixing +4.163, +6.032 and +6.079 m vertices, the nearest 4.29 m away.
It is not a body-width curb or sloping threshold. The A sidewalk positive
control is +6.651 m in that TIN vs +6.620 m in the archive; the A sill is
interpolated much lower (+6.334 m), so the same caution applies there.
Repeat `kanta:Korkeuspiste` and `dem:relieffeature_lod3` calls with EPSG:3879
box `25490472,6673560,25490570,6673720`. 17 December snapshots respectively
`51549388aae7615e85adbc8babb5236bace936bfd5a27dd87914315efe5c4caa`
and `c2951752bbae6bfc40caa3dafc2d2e78af967023045e5021f8b395553fd59267`.


The earlier QA script simulated the fitted traversal by setting a pose, so it
cannot prove that a person reaching today's walking path can enter without a
scene switch. A private **mechanical path** experiment targets A only; it is
not a requalification of Keilaniemi's independent real lift cabins, free
roam or its four public doors. It uses the known compiled pavement at the
real A X/Z, the existing fitted pavilion/façade, southern hall and platform,
and checks retained surface traffic and camera continuity at the street
handoffs. The optional upper vestibule clip affects only the conflicting
terrain pixels *inside* its existing slab; the public pavement and all
collision heights remain untouched. No B/F/G public threshold or exact
archive validator changes.
Require `?qa&keilaniemi-a-street` on loopback and the full exact city manifest.

At `f384758`, a 1280 px Chromium/Metal run in Light graphics walked
through the real A threshold, the southern hall and the -20 m platform,
then back up to the A sill using Explore and keyboard movement only. The
initial seam was 1.65 mm with zero yaw or pitch change. At the outbound
sill it remained in the guided passage at `s=0` for 20 seconds despite
outward movement input. The original Stage continued to draw, retaining
traffic state; 1,532 inside draws showed no actor-group suppression, depth
clears or browser errors. The test did **not** go back to the public paving.
Packed terrain at the final position is +6.735949 m, unblocked, about 16 mm
above the fitted slab; this alone does not establish live `Ground`, layer
readiness or clock authority at the failing frame. The follow-up harness
records each of those gates without changing player state. The vestibule
terrain visual cut removed the grass patch in a matched screenshot; that
is a visual repair, not proof of a working exit.

The next Metal replay reproduced the same trapped sill and recorded
`reached=street`, `ready=true`, resolved preparation, zero clock difference
and loaded pavement at +6.735857 m, but **live `Ground` said blocked**.
The packed wall outline `bw404404551` continued across the visible opening;
its body-radius capsule leaves the central apron blocked until roughly
0.32 m outward. The vertex-mask survey did not include that wall collision.
The private fix notches only that verified outline at the A pavilion’s
modeled 1.75 m half-width jambs, extending 1.85 m inside the existing slab.
The renderer, ground data, body capsule and other walls are unchanged.
The exact decoded `Ground` changes the captured sill from blocked to open,
with the same height and pavement material. Synthetic sweeps also still
hit the adjoining jamb. A full, ordinary 1280px Chromium/Metal Walk on private donor `9560a62`
then passed both seams with 3.67 cm inward / 2.19 cm outward travel, no yaw or
pitch change and no main-frame depth clear. The walker left 3.18 m beyond the
real sill on the existing unblocked setts; 289 inside Stage draws retained
the original traffic separation. The combined checkout retains only the
verified A behavior and does not certify B/F/G, lifts, Cold Continue, or a
physical phone. Separate combined hardware proof is not implied.



For geometry from the pinned 17 December snapshots (only OSM and CityGML are
needed, not archived photographs):

```sh
curl -fLsS 'https://kartat.espoo.fi/teklaogcweb/wfs.ashx?BBOX=25490400,6673440,25490680,6673790&maxfeatures=240&request=Getfeature&typename=tran:road_lod2&version=1.1.0' -o /tmp/keilaniemi-walk-roads.gml
curl -fLsS 'https://api.openstreetmap.org/api/0.6/map?bbox=24.8270,60.1737,24.8321,60.1769' -o /tmp/keilaniemi-street.xml
.venv/bin/python -m qa.metro_keilaniemi_public_approaches PATH/city /tmp/keilaniemi-walk-roads.gml /tmp/keilaniemi-street.xml PATH/release.json
```

Public City of Espoo CityGML snapshot 14 December 2026 (CC BY 4.0, N2000
heights in EPSG:3879) and © OpenStreetMap contributors (ODbL). Complete
source hashes are asserted by the survey. A new publication needs review.

[keila-map]: https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/keilaniemi_865x1180_62024.pdf
[keila-work]: https://www.lansimetro.fi/uutiset/ajankohtaista-keilaniemessa/keilaniemen-metroaseman-liukuporrasryhmia-suljetaan-huoltotoiden-vuoksi-huhti-lokakuussa/
[keila-owner]: https://www.lansimetro.fi/asemat/keilaniemi/
[keila-ala]: https://ala.fi/work/keilaniemi-metro-station/
[keila-a-walk]: https://www.openstreetmap.org/way/489569062
[keila-a-node]: https://www.openstreetmap.org/node/4107557023
[keila-b-walk]: https://www.openstreetmap.org/way/489569060
[keila-b-node]: https://www.openstreetmap.org/node/4107580282
[keila-block]: https://espoo.oncloudos.com/cgi/DREQUEST.PHP?id=20261786-4&page=meetingitem
[keila-next]: https://static.espoo.fi/cdn/ff/jTLatrQspFCQxSR3bzWPqWmbunjJIwvNyw-HyxqcHQc/1624971514/public/2021-06/Keilaniemen%20asukastilaisuus%2021.6.2021%20NEXT2%20LUONNOS%2020210415%20SARC%20saavutettava.pdf
[keila-geodata]: https://www.espoo.fi/fi/paikkatiedon-avoin-data

### Local Keilasatama F follow-through (not released)

- Treat F as its own cabinet by Keilasatama 2A, not G/Keilaranta. [HSL's station diagram](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/keilaniemi_865x1180_62024.pdf) and [Länsimetro's station page](https://www.lansimetro.fi/asemat/keilaniemi/) separate the routes: F goes to the south A/F ticket hall. [Music Finland's visitor directions](https://musicfinland.fi/en/how-to-get-there) corroborate the Keilasatama entrance. OSM n4107580278, approach w489569063, and below-grade w408848205 fix the outer doorway and direction independently of the old slot. The visible internal stairs/underpass remain fitted; no updated as-built vertical dimension or complete passage survey was available (the fitted segment after the stairs is shorter than the mapped underpass).
- The foot starts on exact existing Keilasatama setts, not the adjoining cycleway. The sill is the tagged threshold projected 4.23 cm onto the real straight cabinet face, not a free-standing portal. F's fitted +6.330 m matches the loaded city floor +6.3513 m. The physics cut is confined to the one retained wall `bw408848204` in `-34_-3`; eight adjacent source tiles do not duplicate that wall. Terrain, rail, A/B/G placement and the southern island are unchanged.
- Exact frozen-archive CPU proof exercises normal Ground strides, the actual Metro client crossing and return gates, the original A/F shared lower bank and island, and the return to the same setts at 15/60 Hz. The 60 Hz pass is 0.39 m off-centre at the entrance. Both preserve the view except for commanded turns, and reject the wrong side, level, oversized movement and detached-art button shortcut. A sibling approach remains reversible; it does not claim an A return or create another scene.
- To rerun: after `npm run build`, run `METRO_KEILA_F_CITY=/absolute/exact/archive/city node --test tests/metro-keila-f-native.test.mjs`. The local code admits only `localhost`/loopback with `?qa&keilaniemi-f-street` and the exact 16-station manifest. No new browser or live GPU approval, public work, step-free route, Continue exercise, or alternate exit claim.

The first empty-query High hardware fixture failed before F admission: the client had mounted the F art, but Stage still consulted the separate generic QA-mask admission, so neither its exact collision notch nor terrain clip was installed. Shared F eligibility now guards both callers. The clip also intersects the projected convex bounds of the actual cabinet; it cannot erase neighboring street or lawn. Keep the failed run in the record and require another ordinary hardware pass rather than using CPU to overturn it.

A follow-up F-only material pass draws on the dated passage photographs: pale left panels, deep-blue right panels and a continuous off-white slatted ceiling. It darkens the existing glazed cabinet/frame without adding a leaf across the verified opening. The source pole sign appears in older imagery, but its current alignment is not established, so this pass does not place one. This is a material treatment of the existing geometry, not a spatial survey or an adjustment to the shared hall, platform, controls, paving, lifts, grades or exits. CPU checks compare entire mesh contacts and unaffected A/B/G finishes; matched visual sign-off remains a separate local check.
