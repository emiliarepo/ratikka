# Kamppi: west same-world walk and the separate east terminal

This is a private exact-city pilot, not a public release or accessibility
assessment. The current public maps are the baseline; the world remains the
same 16-stop revision. Existing route, schedule, platform coordinates and
street session are not replaced.

## Which hall each door actually serves

| Physical entrance or level | Evidence and treatment |
| --- | --- |
| **A, Salomonkatu / Tennispalatsi**, OSM 14258325022 | North-facing leaf of the reopened health centre. The game’s old A pin was snapped about a metre out to the sidewalk. Retain the actual sourced door and fit the short forecourt without moving the door. |
| **B, Runeberginkatu**, OSM 14258325010 | The southwest leaf by the roundabout, via a separate side gallery into the **same** upper west hall. |
| **C, Kampinkuja / Sähkötalo**, OSM 14258325016 | The southeast entrance and Sähkötalo-side path into the **same** west hall. The real complex also has a separate below-street connection to Kampinkuja and Sähkötalo; no duplicate door, fake lift or unverified tunnel is installed. |
| **D, Narinkka**, OSM 256267084 | Separate shopping-centre entrance, separate photodocumented Gekko head/three escalators and opposite side of the Metro island. No qualified same-world connection is exposed in the west pilot. |
| **E floor, bays 41–55** | Shopping-centre concourse and local bus terminal. The Metro bank starts on this level near K-Supermarket/Gekko; E is a floor label, not a new exterior Metro entrance. |
| **K floor, bays 1–35** | Intercity bus terminal. Stairs to this terminal leave E across from the Metro bank; the yellow escalator enclosure runs through the K terminal volume without a Metro landing there. The separate night bus entrance is not D. |
| **M floor** | The same packed island, with opposite west and east banks and two boarding edges. Do not move it to satisfy a pilot aperture. |

The geometry uses the [HSL October 2026 map][hsl] and the [operator’s October
reopening/photographs][reopen], corroborated by [the builder][builder] and
[the Kampinkuja C leaf photograph][cphoto]. The operating west paths follow
the three photographed public approaches. The project’s public artwork is
not duplicated; curved blue glazing and the indirect, perforated luminous
wave reproduce the arrangement and broad material language, not an artwork
texture. The documentary [City west rebuild decision][westcity] is distinct
from the 2024 construction closures superseded in October.

West centreline: OSM [w1565812297][westline] runs 56.8295 m horizontally from
about (−871.842, 147.324) to (−824.670, 115.631). The outer axes are
w28931420 and w1565812296; w1565812293 is the A-to-C hall spine and
w1565812287 is the B spur. The three porch elevations are based on the
game’s packed city surface (16.39 / 16.61 / 16.59); the hall fit is about
16.56 and the existing packed island is −15.00. The operator gives about
31 m rise for Kamppi; old procurement and OSM quoted 29.7 m for older
equipment. Do not treat this fitted game datum as a measured as-built sill.
The three main doors, turns, long bank axis and endpoint are meaningful;
fit tolerances of interior walls and finishes remain approximate.

The one touched current city building is **b880669**, Kamppi Health and
Well-being Centre, tile −5/0. The exact 35-face mesh SHA is checked *before*
any cut. The edit removes only bounded render fragments within the low
occupied hall, sill and head prisms. It does not clear the binary footprint
globally, remove upper floors, rewrite neighboring walls or create an
entrance from a solid pane. Only the fitted plazas/windows share the
existing Stage and surface traffic. Deep rooms retain original platform
and service logic. The old speculative east scene cannot be reached via
the pilot's platform shortcut.

## East datum still needs a separate source/model

The [centre’s own visitor information][arrival] and the [city’s existing
eastern connection description][eastcity] put the D→Metro circulation on
E, below the labelled floor 1. [HAM’s account of Gekko][gekko] documents
that the Metro’s protected tube physically traverses the long-distance
terminal volume, but the separate K-terminal route is reached from E
opposite the Metro entrance. The [2005 terminal designers' section and
floor plans, printed pp. 50–51][designers] show both sloping banks in
section and the passenger-area plan with the Metro bank marked 5 and
the K-terminal down escalators 4. The low, long bus bay waiting strip is
separate. Use those plates to fit a later D vestibule and cross-section,
without taking publication-pixel distances as surveyed sill heights.
Do not draw an intermediate Metro bank door
at K, an E surface portal on Fredrikinkatu, or a through corridor to the
west/health-centre bank.

The east [mapped bank][eastline] spans about 33.44 m in plan from
(−718.597, 39.231) to the existing platform at (−746.323, 57.921). D's
Narinkka leaf is near (−658.767, 31.503) and about +10.22 in the packed
pavement. The old isolated approximation started its 45-metre bank
about 14 m away from the actual head. Shortening it in place to the
mapped line while leaving its old floor would make an unsupported steep
bank. Establish separate as-built E/K and head sill heights, verify the
retail junction before replacing it (including the ordinary E route, not
the bus-night exit), and retain the rail deck/terminal independence until
then. Nearby Narinkka/terminal dimensions in older Pisara plans are not
sill data for this Metro approach.

## Repeatable private checks

- With the frozen release directory in RATIKKA_KAMPPI_ARCHIVE, run
  'node --test tests/metro-kamppi-west.test.mjs' after the normal build.
  A/B/C each verify ordinary geometry support through its own aperture,
  the native pavement overlap in both traversal directions, one shared
  hall/bank, exact archived owner/roof, and solid-side and wrong-level
  controls. A separate MetroJourney test crosses the original island and
  mapped floor handover at 2–87 mm steps in both directions. These are not three independent browser runs.
- Use 'qa/metro_kamppi_west.py' on a loopback overlay serving that exact city.
  It exercises the A group straight from ordinary Explore, across the
  existing platform, back up and out of A. It checks the physical portal,
  native surface identity/draw, clock/service, view continuity, and no
  depth-clearing shortcut. C and B remain per-door fixture coverage.
- The High desktop Chromium/Metal replay on the frozen city manifest
  94502ad0 passed at application change 36174e5: A pavement at +16.36 m
  → actual shared hall at +16.57 m → existing island at −15.00 m and
  laterally across its aisle → A pavement. The surface and Metro clocks
  advanced together by 99.04 seconds. Both transfers retained the same
  scene and street objects, caused zero added bearing/pitch change and
  advanced 3.67 cm / 3.74 cm (normal frame steps), with no loading
  transition, depth clear, missing street actors in 323 observed street
  frames or WebGL error. This verifies the route, not the exact finishes.
- Entrance letters and tables describe the public routes; the real lifts
  are not modeled as working in this pilot. It does not release them.

[hsl]: https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/Kamppi_1730x1180_01102026.pdf
[reopen]: https://kaupunkiliikenne.fi/metroasemat/kampin-metroaseman-uuden-sisaankaynnin-arkkitehtuurissa-korostuvat-sujuva-liikkuminen-ja-viihtyisyys/
[builder]: https://www.yit.fi/keskustanthk/keskustan-thk-tiedotteet/kampin-metroaseman-lantinen-sisaankaynti
[cphoto]: https://commons.wikimedia.org/wiki/File:Kamppi_metro_station,_health_centre_Kampinkuja_C_entrance_(Helsinki,_Finland)_Oct_13,_2026.jpg
[westcity]: https://paatokset.hel.fi/en/case/hel-2023-002946
[westline]: https://www.openstreetmap.org/way/1565812297
[arrival]: https://www.kamppihelsinki.fi/en/arrival
[eastcity]: https://www.sttinfo.fi/tiedote/70092746/kampin-metroaseman-lippuhallin-hissit-poistuvat-kaytosta-5-helmikuuta?lang=fi&publisherId=60577852
[gekko]: https://www.hamhelsinki.fi/veistos/gekko/
[eastline]: https://www.openstreetmap.org/way/28931418
[designers]: https://betoni.com/wp-content/uploads/2015/10/BET0502_s48-57.pdf#page=3

## Exact grouped integration gate

The first integration adds the three doors to the prior 31 native
portal IDs, not to the unrelated Itäkeskus A or Keilaniemi A authority
paths. Source geometry and original donor tests are identical to
`36174e5`. No Narinkka D or lift is brought into this private gate.
Both the original layout source and the previously working Ruoholahti
and Kalasatama lift mounts are retained.

Run the existing full component checks with
`sh qa/metro_joined_components.sh PRIVATE_PACK FORUM_STOCK_CITY ORDINARY_METRO_RC`,
or just the reusable new grouped near-door checks with
`RATIKKA_KAMPPI_ARCHIVE=PRIVATE_PACK node --test tests/metro-kamppi-mouth-audit.test.mjs`
after building. The grouped check loads the exact archived city and verifies
each real threshold independently: native Ground steps into the registered
mouth, authored floor returns to actual dry street, wrong heights and
adjacent jambs stay closed, and group contact and owner metadata stay
shared. The complete branch runs 178 exact checks plus 26 controls, no
skips or failures. The one explicitly fitted low shell remains `b880669`;
all other buildings and the packed walls were identical in the combined
comparison. The original platform remained at exactly −15 m.

| Mouth | Combined automated approach / return steps | Browser evidence |
| --- | --- | --- |
| A `n14258325022` | 447 / 333; includes the physically reproduced small-step apron stall | Full ordinary donor route `36174e5`; not repeated in the unchanged combined geometry |
| B `n14258325010` | 276 / 80 | Near-door and shared bank fixtures, not a distinct full hardware run |
| C `n14258325016` | 276 / 80 | Near-door and shared bank fixtures, not a distinct full hardware run |

Eight solid/wrong-level combinations were checked per door. Use the optional
`--joined-pilots` browser QA switch only if a later runtime integration
changes physical ownership; it validates the registry, absence of the
Narinkka placeholder, and the real west A representative without
repeating B and C. Not a permission to deploy or claim exact finishes.

## Before reserving a GPU browser

Run the read-only loopback preflight after building/staging the local app:

```sh
python3 qa/metro_relay_preflight.py "$BASE" "$PRIVATE_PACK" "$STAMPED_DIST" \
  --module metro/kamppi/west-street.js
```

This opens no browser. It checks all three existing stamps against the
intended stamped HTML and Metro companion, exact served HTML and compiled
modules, the hashed `release.json`, and the actual `city.json`, `metro.rc`,
and `metro-world.rc` bytes. Raw or stale overlays fail without changing
anything. `STAMPED_DIST` is the pinned test app with the compiled overlay,
not the raw `web/` build. It does not generate stamps, change a validator,
or allow URLs outside loopback.
