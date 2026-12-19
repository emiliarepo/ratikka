# Central A to Compass to B: private verification plan

This is not a published route or an art approval. It keeps the existing
mapped west A pavilion stairs, Compass hall and native island in the exact
private city, then leaves by the physically separate B arcade. A and B
must still each own their original mounted street group and contact.
Only a real entrance A crossing activates this candidate; B inward,
A's separate lift/opening and other Central routes are not inferred.

1. Start on actual Asema-aukio paving, walk through A.
2. Follow the physical northern gallery and the existing four-lane main
   bank past the Compass level to the original `−22 m` platform.
3. Choose the physical south branch. Exit B, then take the two genuine
   turns in the Kaivotalo arcade onto its original Kaivokatu paving.
4. Require the original city scene, camera, actors, depth, standalone-free
   draws, monotone clock and no forced turn or reset across both sills.
   Retain separate A and B measured threshold observations.

```sh
python -B qa/metro_central_cross_exit.py "$LOCAL_ORIGIN" \
    --native-depth --out private-captures
```

The [November 7 HSL station diagram](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/rautatientori_1730x1180_7.11.2026.pdf)
confirms A and B are separate on either side of Kaivokatu and descend via
separate offset approaches into the Compass level. The same model should
keep both the upper station tunnel and Compass level, not a giant court
at one elevation. P, Q and R are three further pins on the CityCenter
side, east to west; the 2D projection is not doorway elevation clearance.

Use the operator's [December 2025 real pavilion and stair photographs](https://kaupunkiliikenne.fi/uutisartikkelit/rautatientorin-metroasemalla-avattiin-uudet-liukuportaat/)
and [June 2026 photograph of the existing Compass level](https://kaupunkiliikenne.fi/uutisartikkelit/rautatientorin-metroaseman-liukuportaat-uusitaan/).
The main A flight has two illuminated green balustrades and a fixed stone
stair beside it; the upper lobby is low with a broad band of bilingual
exit signs. The actual lower Compass view has four original long lanes
behind a display, the compass mosaic in clear aisle space, round columns
within a deep coffer grid, side flights offset from the bank and enclosed
retail behind the upper glass rails. The game already has the main
topological features but its hall skin/columns and active retail are
approximations; do not use this functional proof to clear visual QA.
Do not model the proposed fifth main lane as current. [The operator](https://kaupunkiliikenne.fi/kaupunkiraidehankkeet-ja-kunnossapito/rautatientorin-metroasema-uudistuu/)
places the future Kaivokatu entrance closure after February 2027 retail
shutdown, not at the December 2026 start of platform preparatory works.
Actual photographed fit remains independent of the protected stationary
source city and every street door's physical movement.

## Exact keyboard/renderer receipt: A in, B out

Runtime/exact distribution stamped `7633aaa3e3dab53d9fe25b84d25969ab0225d501`,
private archive `94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
High graphics, 1320px Chromium, Apple M1 Max ANGLE Metal. Ordinary Explore
keyboard and pointer input, 23 waypoints. Entered A `n189437356`, walked
through the physical west halls and existing bank to the original island
`(-345.151, -22.000, -59.397)`, switched corridor side, left B
`n2261292458`, and reached normal Kaivokatu paving
`(-302.928, +4.084, -36.442)` after the arcade bends. Physical A-entry and
B-exit handoff steps measured 3.768cm and 3.740cm, with no yaw or pitch
changes. The original Stage and perspective camera rendered the High
optics depth scene on all 7,034 observed frames; the owning room and
existing Metro actors rendered together on all 6,149 interior frames.
There were no separate Metro/foreign frames, hidden actor groups, default
framebuffer depth clears, loading transitions, clock mismatches, or city,
Stage, camera, fleet, and roadway replacements. Full exact witness exited
successfully (`0`); CPU companion reported 256 exact and 26 old controls.

Private log `.local/central-a-to-b-high.log`, SHA256
`f8bafba19430213588115dccecde5cfd0bde099802abbe7f7e8681f34ab04c18`.
Private captures: `a-public-pavement.png`, `platform.png`, and
`b-final-public-pavement.png` in `.local/central-a-to-b-high/`.
These are one cross-door walk, not a survey or final art sign-off. B as an
independent inward origin, lift/routes at A/B, other Central approaches,
mobile Safari/time/graphics variants, and the actual release archive are
not qualified by this receipt. No public manifest, release, or remote
branch was changed.
