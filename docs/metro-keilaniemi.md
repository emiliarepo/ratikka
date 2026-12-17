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
