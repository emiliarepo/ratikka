# Tapiola public entrance audit: Helmakuja / H

**No public street-to-platform route or station service is enabled.** The original proof below covers the exterior. [Guarded loopback H route](./metro-tapiola-passenger-route.md) is a later separate check. H is the strongest candidate for a first public approach. It needs a real elevated surface and working indoor level change in the game. The rail berth still fails its independent release gate.

## What the sources establish

- The [HSL layered map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_11082025.pdf) puts Helmakuja H on floor 1, distinct from the bus slab (AINOA M / bus level 0). It distinguishes the eastern Itätuulenkuja G street entrance from the upper H entrance. The HSL perspective arrows do not determine G’s numbered floor; the photographed lift calls this street stop U, distinct from T. The game model does not reuse projected OSM level 0 as the G doorway floor or run the bus corridor into it. HSL labels and OSM levels are not interchangeable. The [2024 City street-U closure notice](https://www.espoo.fi/en/news/2024/11/changes-temporary-routes-tapiola-25th-november-2024) identifies the closed lower connection by the 10–11 side, distinct from the level-1 route.
- The [operator’s January 2025 detour notice](https://kaupunkiliikenne.fi/uutisartikkelit/muutoksia-kulkureiteissa-tapiolan-metroaseman-etelapuolella/) specifies going from bus platforms 10–11 and AINOA by lift to level 1 and out through Helmakuja. The operator’s [later east-door photo](https://kaupunkiliikenne.fi/content/uploads/2025/07/Tapiolan-metroasema-900x675.jpg) shows steel/glass doors on the separate east hall–bus link. The [February 2024 City photo and map](https://www.espoo.fi/fi/uutiset/2024/02/uusi-puusilta-kayttoon-tapiolan-itatuulenkujalla) show a temporary public raised pedestrian route, not a permanent as-built bridge. They were visually checked, but neither shows the exact current H doorstep.
- Espoo’s public aboveground [3D CityGML service](https://kartat.espoo.fi/3D/services.html), layer `tran:road_lod2`, object `Road_144130729` (`049Helmakuja`, public walking surface, release 2026-12-14), independently establishes the exterior deck on the ETRS-GK25 horizontal datum and N2000 heights. This is measured mesh support, not a street-opening notice or an interior sill survey.
- The [current construction project](https://www.espoo.fi/fi/hankkeet/tuulimaki-itatuulenkuja) extends into 2027, and its [October 2026 notice](https://admin.espoo.fi/sites/default/files/2026-10/Tiedote_Tuulim%C3%A4ki_20261028.pdf) directs pedestrians and drivers away from the adjacent lower construction area and removes a direct route from the metro/nearby cycle parking toward Tuulimäki. The [December 2026 notice](https://admin.espoo.fi/sites/default/files/2026-12/20261202_TIEDOTE_It%C3%A4tuulenkuja7.pdf) still reports active works. These sources don't certify today's full H approach from the surrounding streets.

## Packed city comparison

| Probe | Source | Exact archived pack |
| --- | --- | --- |
| H, n6901808975, local `(-7841.472,-554.564)` | +8.097 m N2000 | +4.610 m at underlying ground; no equivalent ground level at this xz |
| 0.835 m H outward link, OSM w737205991, with 0.32 m body radius | 66/66 points on source deck | 0/66 match packed height; terrain 3.292–3.618 m lower; 0/66 hit a checked packed building shell at deck level |
| 6.6 m outward probe, not a proposed route | 69/102 on named source mesh | None of the matched source points at same walkable packed ground grade |
| G, n6295234700, local `(-7837.517,-546.073)` | Helmakuja geometry above G at +8.107; **not G's floor** | +3.069 m ground at xz, not proof lower G is accessible |

These are comparisons against the baked ground and the nearby packed building rings, not dynamic collisions or a whole deck layer. No authored crossings lie within 250 m of H in the archived `paths.rc`. The specific measured tile is `-41_-3` (`4d1337b9a583d217d91a351df94d8fd120a4a5e78a270bdd1391ce604e3daddb`). Keep a replay on the eventual actual shipped tile instead of substituting it with this fixture. A and B remain blocked by existing packed shells; these findings are not a reason to enable either.

## Offline deck and outside threshold proof

The short outward connector w737205991 ends at n6901808973, where Helmakuja w508791236 turns along the level-1 deck. The straight 6.6 m probe above was a cross-deck diagnostic, not the route. The fixture uses this turn and follows the exact public CityGML surface for a bounded 30 m. It does not modify the archived terrain under it. A full projected OSM centreline is 53.18 m; about 50.74 m overlaps the source polygon with a 0.32 m footprint. Past the tested segment the source becomes steep (locally 20% grade) and ends before the next OSM node, still above packed ground. Do not infer a flush ordinary-street ingress or add a ramp to connect it.

The fixture uses the same 19 XYZ source triangles for graphics and support checks. It only accepts a character already on the correct level, with the whole footprint inside its boundary, no crossing a broken seam, and a conservative slope cap. Along the tested route the deck is +7.809–8.155 m (1.86% maximum sampled grade); archived terrain is 3.431–5.057 m below. All 301 native ray samples agree with the corresponding support height within 0.0031 mm (float precision), and rejected a second query at ground level. Six continuous walks (out and back at 15, 30 and 60 steps per second) passed in the native M1 Max Metal/WebGL fixture, totalling 4,198 steps. This tests deterministic floor contact and motion, not the actual player, lifting, platform service, accessible design or surrounding game objects. A teal marker shows the threshold position, not a fully modeled door. Paving finish and orange boundary in the plot are illustrative only.

[AINOA's current arrival information](https://www.ainoatapiola.fi/saapuminen) now independently confirms reaching bus bays 10–11 via the Helmakuja entrance lift or separate mall escalators. Its [public floor plan](https://www.ainoatapiola.fi/pohjakartta), read as a public reference only, shows a group of vertical circulation symbols on level 1; neither that map nor the HSL drawing gives dependable interior surveyed door/shaft XYZ for both levels. Two mapped OSM lift nodes (6288262399 and 6288262400) have no level tags. The two sources establish the route and public level names, not which cabin/leaf opens onto which travel path. The current proof deliberately stops outside the station and doesn't implement a decorative or working lift.

See [the staged passenger-route checklist](./metro-tapiola-passenger-route.md) for the separately verified intermediate detour and the remaining lift/boarding gates.

## Smallest follow-up that could make H playable

1. Confirm the current **public** outside threshold/turn and same-height street/deck connection using a dated plan or photograph. Import only the source XYZ pedestrian faces along that connection, with edge guards and one shared elevation/collision surface. The two levels must coexist. Do not lift the DEM, move the entire mall, infer a walkway in the 33 uncovered probe positions, or make a blind shell cut.
2. Join the verified exterior sill to a bounded indoor vestibule and the documented lift to the eastern L ticket hall, with the separate T bus level as an optional route and the short bank required to reach the platform. Match the actual public door/shaft fit before implementation, so the player is not teleported into a differently shaped passage. Don't show G, stair or lift destinations as available until each is actually usable.
3. Independently validate the real authored deck/rail, dynamic city obstacles, step/head clearance, both walking directions and Continue at boundaries. Gate public H on all of that, and rail service on its separate mapping/berth acceptance.

Reproduction with a bounded public download (raw data remains out of Git):
```sh
curl -fLsS 'https://kartat.espoo.fi/teklaogcweb/wfs.ashx?BBOX=25488980,6673525,25489190,6673640&maxfeatures=60&request=Getfeature&typename=tran:road_lod2&version=1.1.0' -o /tmp/helmakuja.gml
.venv/bin/python -m qa.metro_tapiola_helma web/city /tmp/helmakuja.gml
npm run build && npm run typecheck
node --test tests/metro-helma-surface.test.mjs tests/metro-tapiola-architecture.test.mjs
.venv/bin/python -m qa.metro_tapiola_helma_fixture web/city /tmp/helmakuja.gml .local/helmakuja-walk.json
.venv/bin/python qa/metro_tapiola_helma_preview.py .local/helmakuja-walk.json
```

OpenStreetMap coordinates © OpenStreetMap contributors, ODbL. Aboveground road comparison: City of Espoo, CityGML road data, 14 December 2026, CC BY 4.0.
