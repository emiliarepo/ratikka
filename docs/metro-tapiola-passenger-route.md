# Tapiola / Helmakuja passenger route: offline gate checklist

**No public entrance, lift, train service or station listing is enabled by this work.** The source-constrained H route can be walked in the explicit loopback preview only. This is not a wayfinding advisory.

## Sequence to build and check

| Stage | What the passenger route does | Offline result / release gate |
| --- | --- | --- |
| 1. Helmakuja H deck, level 1 | Follow the source-backed elevated passage to the H threshold above the lower street. | **Proved in the fixture and at the private game start.** 30 m of both-way fixture walks on CityGML deck; +8.097 m at H, separate from +4.610 m baked ground. The ordinary-street join, guards, exact current sill and active construction alignment are not proved. |
| 2. H lift, 1 → L | Take the documented direct lift to the eastern ticket hall. The same cabin also serves bus T; going via T and the long eastern bank is a separate option, not required. | **Direct 1↔L works in the private preview; layout fitted, not surveyed.** The current passenger photo guide shows the platform–L short bank, past the long flight to the same lift, and its 1, U, T and L panel. It has no M button. Only 1↔L is implemented. Do not equate U with availability or AINOA’s M-level marketing label with metro platform M. |
| 3. Eastern ticket hall L | From the lift, pass the separate long escalators and signed glazing in reverse, then follow the short bank to M. | **Source-constrained fit walked both ways.** Exact lift sill/shaft geometry and current public availability are not surveyed. The east long bank to bus T is physically separate, not an unavoidable transfer. |
| 4. Shared L intermediate corridor and two lower banks | On L, choose either short flight onto the same island. If one lower flight closes, the public connecting corridor joins the two intermediate halls **before** descending. | **Native fixture geometry checked.** The 118.57 m traced central gallery connects both L ends; local returns and stair dimensions remain fitted. West witness curves around the long-flight casing. East witness uses the corrected offline short-flight landing; no teleport or platform shortcut. |
| 5. Metro platform M and boarding | Descend the chosen short bank to the island, then board a correctly stopped train. Repeat trip in reverse and test save/resume at each seam. | **Independent production gate.** Walking the island and UI endpoint does not verify surveyed rail/berth mapping for public service. Do not substitute offline showroom M300 positions or the H connection for that proof. |

### Private H game acceptance

- Normal **Explore on foot → M Tapiola H** starts 1.6 m outside the entrance on the verified raised approach. Below-deck city pins still use terrain. Real browser W enters the physical threshold without Skip. H has one public identity in the preview: n6901808975.
- A fitted closed lift stops passage motion, moves vertically with the player inside on an explicit HUD action, then opens on signed ticket-hall L or level 1. No direct M, T or U button is implemented. The route crosses the short bank on foot. The preview station itself remains disabled unless the separate runtime loader accepts the explicit loopback-only pack.
- Actual game Playwright passed both directions via the normal entrance, lift buttons and Street exits view, with a slow-step maximum of 0.072 m. End floors were exactly −24 m platform and +8.097 m Helmakuja. There is no ordinary-street shortcut or AINOA bus/mall shell cut. Walk physics checks through the entire model yielded 1,170 floor and 2,328 waist/eye-height ray checks per visual tier, zero faults. Separate node tests verify stopping, explicit lift input and fixed horizontal position during motion at 15/30/60 Hz.
- Treat ordinary walk/Continue states as platform or supported deck only; the Metro client intentionally does not checkpoint during passages. A complete current surface route from adjacent streets, true T or U access, surveyed berth, and an as-built elevator survey remain independent release work. The entrance art uses photo-led order and finishes but does not claim as-built dimensions.

```sh
.venv/bin/python qa/metro_tapiola_h_geometry.py <independent-render-profile.json>
.venv/bin/python qa/metro_tapiola_h_walk.py <private-runtime-pack-with-h.rc>
node --test tests/metro-tapiola-h-passage.test.mjs tests/metro-tapiola-architecture.test.mjs tests/metro-helma-surface.test.mjs
```

### Overlay cross-check

- The [HSL layered map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_11082025.pdf) separates 1, bus 0, L and M.
- The [16 July 2026 Länsimetro notice](https://www.lansimetro.fi/uutiset/tapiolan-asemalla-metrolaiturin-lyhyet-liukuportaat-suljetaan-vuorotellen-20-7-16-8-2026/) explicitly describes a public passage between the two intermediate halls. The [west closure overlay](https://www.lansimetro.fi/wp/wp-content/uploads/2026/07/tapiola-kesa-2026.png) and [east closure overlay](https://www.lansimetro.fi/wp/wp-content/uploads/2026/07/tapiola-kesa-2026-2.png) show the two alternative short flights with the common L route. The closures are **historical topology evidence**, not current restrictions or an exact plan. Both overlays were visually inspected against the current floor diagram.
- [Rastor's October 2026 photographed guide, pp. 2–3](https://rastor.fi/application/files/8217/9007/6957/Saapumisohje-metrolta-Revontulentie-06102026.pdf#page=2) shows the decisive direct 1↔L relationship. The lift bank is beyond the long escalators after the E–I/10–11 glazed threshold, to the right in the outbound walking sequence. The level-1 exit is an external glass doorway with a dark frame and tactile line. Photographs constrain order and which side to turn, not absolute widths, distances or orientation. Two mapped OSM lift nodes are about 2.46 m apart; candidate L corridor way w474426729 runs about 31.87 m from its east turn to one node. Neither is a surveyed lift leaf or sill. Do not extract measurements from the photographed perspective.
- [AINOA's arrival directions](https://www.ainoatapiola.fi/saapuminen) and [City Transport's 2025 detour notice](https://kaupunkiliikenne.fi/uutisartikkelit/muutoksia-kulkureiteissa-tapiolan-metroaseman-etelapuolella/) establish H's lift connection to bus bays 10–11. The [Helmakuja deck audit](./metro-tapiola-helma.md) records where terrain, current construction or missing vertical evidence still prevent activation.

### Local model discrepancy and fix

The first centerline pass incorrectly treated the west upper-flight casing and the space between the east lower-flight lanes as clear footpath. The west model already has space to step around the casing; the QA now follows an explicit 1.42 m local offset. The east walk hit the fitted wall and missing room floor at the short-bank approach. A 1.65 m apron joins the existing east L hall to the exact modeled lip; the three-lane kit is centred within each short bank's existing side walls. Nothing changes either bank anchor, orientation, elevation, service or public entrance status. Those are model-fit corrections required for the verified topological connection, not claims about measured room dimensions.

Verification: existing render fixture on High and Light with `--check-L-transfer`, both directions on each branch. The native oracle compares actual downward mesh hits with the floor at centre and ±0.28 m, scans waist/eye-height straight clearances, and checks both sides of the three comb mouths on each short bank. Both tiers passed 2,048 floor hits, 132 clearance rays and 36 comb points without a fault. It does not simulate the live player or lift.

```sh
npm run build && npm run typecheck
node --test tests/metro-helma-surface.test.mjs tests/metro-tapiola-architecture.test.mjs
.venv/bin/python qa/metro_tapiola_preview.py --quality high --check-L-transfer
.venv/bin/python qa/metro_tapiola_preview.py --quality light --check-L-transfer
```
