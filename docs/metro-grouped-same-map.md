# Same-map Metro audit: one world per station, separate real doors

The archive and the application are separate inputs. Source audit base
`ed13bf8a` is a private combined donor, with `selectedNativeStreetRelease`
unset and both native M1 studies default-off. Its test runs are not a
public route selection. The frozen audit asset inventory is
`94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7`.
The companion bears historical app-source digest `ffd814c5…`, not the
combined Git commit ID or proof that a newly built page can mount it.

## Run the grouped regression

```sh
python -B qa/metro_grouped_same_map.py \
  --archive "$ARCHIVE" --archive-sha "$RELEASE_SHA"
python -B -m unittest discover -s qa -p test_metro_grouped_same_map.py
```

This checks pinned archive bytes for the city, Metro, Metro companion,
street traffic and service, and the compact inventory relationship between
them. In the pinned archive it verifies **16 station placements, both
ordered sets of 16 distinct directional calls, and 38 packed threshold
IDs**. Threshold here includes a legacy proxy or a currently restricted
piece of scenery, not 38 verified playable doors. The old city service
coordinates are evidence of placement, not collision, moving train
clearance, visual accuracy or absence of scene swaps.

- **18 grouped continuity requirements:** one representative physically
  walked common island per station, except **both separate platforms** at
  Kalasatama and Itäkeskus. At each, the real keyboard/touch action must
  carry the original Stage, city, camera, road actors, fleet and timetable
  from the street through the hall to the correct existing platform and
  out again. Samples must show real Stage, native actors and correct
  contact at each phase, and detect resets, time jumps, loads, camera snaps,
  depth clears and actor suppression throughout. Checking an identity on
  exit alone misses the user's regression. This is one *render/identity*
  proof per distinct platform, not an excuse to skip separate portals,
  halls or renderer-changing branches.
- **Physical access:** the HSL ledger names 67 positive routes/connections
  (45 published on maps and 22 indoor links) and six restricted/conflicting
  entries. When multiple actual approaches or modes are kept distinct, the
  same ledger has 113 approach/mode obligations (67 walk, 46 lift); the
  separate strict ledger then tests applicable decks/directions and controls.
  These are not scene counts. Do not repeat a shared hallway just because
  another entrance reaches it, but do verify each actual sill, whichever
  distinct stair/lift it owns, the turn/return behavior, and each closure,
  private route and wrong-deck control. A matched entrance label alone is
  insufficient. Use [the physical ledger](metro-acceptance-inventory.md)
  for existing detailed checks.
- **No grouped hardware proof silently imported.** The exact neutral
  archive audit has 0 contributed grouped receipts out of 18. Prior
  private hardware successes below are intentionally not counted. If an
  independent browser harness writes normalized observations, invoke the
  audit with `--app-html` (the exact ordinary tested app's saved page),
  `--witnesses` (JSON with matching `identity` and a list of `groups`)
  and `--raw-logs` (`<sha256>.log` from that trusted observer), then use
  `--require-grouped-witnesses` to fail any missing group explicitly. See
  the test fixture for the schema, not for evidence to import. The
  parser corroborates page/asset/log bindings and validates observations
  declared by the harness; it is not a browser, doesn't attest a log's
  author or parse arbitrary historic traces. The group gate never says
  release qualified. Preserve normal same-world boarding/alighting in
  both directions, Continue, street service, article/layout/art review and
  production package/city rollback as separate tests.

## Exact archive and isolated donor scope by station

All rows below reconcile the exact archive back to HSL and the packed rail
calls. The middle column counts archived thresholds, not gameplay from
the newly combined app. The last column states the strongest bounded
evidence or concrete remaining test; no row is whole-station release proof.

| Station; east/west call | Packed | Prior donor evidence and remaining physical gate |
|---|---:|---|
| Tapiola; E0005/E0006 | 1 | [H elevated bridge/lift](metro-tapiola-helma.md) and [private service](metro-tapiola-private-acceptance.md) are separate. A–G and I aren't packed; inspect the mall/slab join and named high/low thresholds. The bus slab is not the Metro hall. Distinguish scheduled reversals from full normal drive. |
| Aalto-yliopisto; E0003/E0004 | 2 | [Väre southeast native path](metro-aalto-southeast-private.md) reached the existing island; the original campus door and southeast approach have distinct ownership. The A Bloc/other level contacts and Tietotie B do not share that evidence; confirm the proper stairs/lifts rather than raising all ceilings. |
| Keilaniemi; E0001/E0002 | 4 | [G Line 15-side glass doorway](metro-keilaniemi-g-private.md) has independent exact native stage work. A/B/F and access between halls still require their real outside sills/doors and are not authorized by G's renderer role. |
| Koivusaari; H0011/H0010 | 1 | Sotkatie A is the modeled door. The narrow private A prototype is not wholesale approval for both public approaches and the real incline lift; establish its elevation/landing without substituting a planned shoreline route. |
| Lauttasaari; H0013/H0012 | 2 | A and B have separate private geometry. The [joined B path and named mall leaves](metro-lauttis-joint-compatibility.md) must preserve Otavantie floor, distinct East/West entrances and [cold Continue](metro-lauttis-continue.md). Passing B doesn't verify A's outside threshold. |
| Ruoholahti; H0015/H0014 | 2 | [A/B private connection](metro-ruoholahti-open-world.md) and [distinct lift lanes](metro-l-university-f-ruoholahti-lifts-integration.md) need ordinary paired build checks. Compare the actual enclosed proportions and verify exits; don't use a broad open hall as capture proxy. |
| Kamppi; H0017/H0016 | 2 | [West A/B/C shared bank](metro-kamppi-west-private.md) vs [Narinkka D](metro-kamppi-east-private.md): B/C aren't archived as their own thresholds; keep precise surface connections and separately test lift. Intercity terminal is not a Metro entrance. |
| Rautatientori; H0019/H0018 | 2 | [A to actual B via Compass](metro-central-compass-native-private.md), strict J, and [Q real sill to island](metro-central-q-fit-private.md) have narrow private walks. Archive I/Kaivopiha is a proxy, not actual B. B reverse, distinct J/K/L/R and other true Asematunneli routes must retain correct shop/hall aperture and direction; no invented P cut. |
| Helsingin yliopisto; H0021/H0020 | 2 | [C/D/E and F paths](metro-university-public.md) are not aliases for packed A/B. The real split boarding arrangement, crossover, E lower connection and possible inclined lift must follow the diagram; a C/F partial donor cannot cover the others. |
| Hakaniemi; H0023/H0022 | 2 | Previous A/B work and [B street lift](metro-hakaniemi-b-street-lift.md) require normal-build checks on both step-free chains. B absent from the base pack, old packed D isn't a supported Metro shortcut; D/E shops-only, C/F/market link restricted. |
| Sörnäinen; H0025/H0024 | 5 | A–E anchors and [legacy hall art](metro-east-halls.md) are present; the audited combined archive offers no whole native route result for those entrances. Legacy B uses a fitted sloping approach rather than its lift. Need original island contact from real doors, not a fabricated cross-track shortcut. |
| Kalasatama; H0027/H0026 | 2 | [Both A leaves](metro-kalasatama-both-decks-university-e-d-integration.md) and real M1 doors have scoped private evidence. The north/south thresholds and distinct decks must stay separate; C/D not in base pack, B availability conflicting, no borrowed access. |
| Kulosaari; H0029/H0028 | 1 | [A's +10.52 m sill and +14.45 m island](metro-kulosaari.md#station-and-clearance) remain exact endpoints. [The newer legacy renderer](metro-east-halls.md) already has a fitted glazed lower vestibule and bank, but native terrain does not open the real underpass and the lift is scenery. Native floor/roof at both real approach mouths, owned vestibule contact and the operational step-free branch remain separate gaps. |
| Herttoniemi; H0031/H0030 | 4 | [A/B share one hall while C has two separate leaves](metro-herttoniemi.md). Plausible individual ground/landing contacts do not clear the original moving car against retained portal/structure faces. Resolve measured approach/headroom and ordinary walk ownership, not by hiding whole buildings. |
| Siilitie; H0033/H0032 | 2 | [A](metro-siilitie-a-native.md) and [B real cabin](metro-siilitie-b-native.md) have independent ownership. A stairs do not verify B lift, and a passed lift study isn't final ordinary clearance and door behavior for both together. |
| Itäkeskus; H0035/H0034 | 4 | A/B shared west hall, [C westbound](metro-itis-c-normal-world-study.md) and [D eastbound](metro-itis-d-normal-world-study.md) with its two real glass leaves. Require own of both deck calls, correct-deck denial, and separately tie the actual mall approach; don't transfer a C receipt onto D. |

Highest-value existing-asset step is to run exact ordinary grouped
witnesses where a bounded owner already exists, separating real player's
information from legacy endpoint presence. Next geometry work should
start with the original native approach/underpass at Kulosaari A against
real sections/levels; reuse the legacy bank as measured reference without
certifying it as same-world or drawing a conjectural street passage. Keep a new pair gated while public assignment is absent.
