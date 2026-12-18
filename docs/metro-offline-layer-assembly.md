# Offline corridor source assembly (no runtime authority)

This one CPU receipt applies Tapiola H, Kulosaari A and the detached
Herttoniemi source to copies of the exact 94502ad0 archive. The script is
not imported by the game. It runs no browser, revises no release pin,
chooses no renderer role, and emits no alternate archive or permit.

```sh
npm run build
node qa/metro-offline-layer-assembly.mjs "$ORIGINAL_ARCHIVE" > offline-source-receipt.json
HERTSI_FORMATION_ARCHIVE="$ORIGINAL_ARCHIVE" node --test tests/metro-offline-layer-assembly.test.mjs
```

| Layer | Immutable tile input | In-memory effect |
| --- | --- | --- |
| Tapiola H | −41_−3 | Existing approach/deck contact and local shaft finish only; original tile unchanged. |
| Kulosaari A | 17_−11, 17_−12 | The witnessed render opening on b771667, scoped underpass and old four rail skins. Candidate grade adjusts only Y on 213 points each direction, keeping original stop/route identities and timetable. |
| Herttoniemi | 23_−15, 24_−15 | Three named visual shell owners and 10,350 detached lining triangles; the separate accepted A/B terrain fragment stays in its own scope. |

Five immutable tile inputs were checked. Three render tile copies (four
named building owners) are produced in memory; **zero archive files were
changed**. Track-spline and detached surface drawings do not count as
rewritten terrain tiles. Source Ground and unrelated objects are
unchanged, while separate local fitted overlays can supply their own floor
at the intended level. Duplicate owners, repeated/conflicting terrain
claims, unowned tiles, a missing physical leg, wrong archive or wrong
proof bytes are rejected. This is not an all-station test and does not
replace the independently observed hardware evidence.

The untouched source archive, optional fixture tests and the production
approval remain separate. In particular Herttoniemi's detached fit still
needs a proper source-owned path in the original Stage, and the ordinary
Kulosaari menu Ride still does not inherit the local street-to-hall proof.
