# Through crossings on lines 2 and 3

Local compiler candidate, 14 December 2026. No host files, city bundle or public edition changed. The request covers physical decks, landings, signed tunnels and false surface levels over the whole four-leg circuit. Acceptance requires continuous upper and lower surfaces, tram and wire clearance in both directions, and preservation of 12, 13 and 11. The CPU checks below cover geometry. The depot wire, station turnout and integrated ride still need work.

## What the paths actually cross

Intersect the full directed [kierros](../compiler/kierros.py) polylines, including Kuusitie and the overlapping ends, with the OSM lines, closed bridge outlines, YLRE bridge parts and municipal water polygons. Use [korkeus](korkeus.md) for elevations. Station values include the lead, in metres. Only Pitkäsilta intersects water, at about 3848–3905 on 3-0 and 4702–4759 on 3-1. Retain the longer fitted ranges from `korkeus.register` and the existing 12 deck. There is no second sea crossing on the southern legs.

* In the southern centre the layer −1 and −2 ways near Kauppatori include drains w745473014 and w745473022. Central railway station has underground concourses including w18378910. Kluuvitunneli w1321510986 goes under 3 at 3281 and 5321 on layer −3. The lower service road w609208664 also crosses both. None calls for a surface trench.
* At Hakaniemi the corridor w18377053 passes under 3 at 4234 and 4372. Station steps, the lower metro platform w18377424, subway w35744552 and construction ways remain underground. The scan found no additional surface deck through Kallio. Ignore the proposed Tallinn tunnel, utilities and overhead wire tags when counting traversable decks.
* On Mannerheimintie the signed cycle tunnel w4253744 crosses 2 at 2260 and 4271. The city raster returns 4.23–4.31 m outside the mouths and around 9.4 m above. Retain the fitted track, use the mapped 31.4 m axis for the lower path, and place a 12 m street slab over a 6.5 m opening. The inferred floor rises from 4.26 to 4.28 m. The 0.65 m slab gives roughly 4.5 m clear. Register the upper surface for support queries only. Mapping the cycleway to the upper plane would lift riders through the ceiling.
* The existing Pasilansilta carries 2 over lower streets, platforms, railway, Veturitie and the cycle tunnel w1108024535. Retain the special station geometry and the three eastern walks already handled by [kansi](kansi.md). The western Opastinsilta is a separate crossing. Keep the two Junailijankuja locations distinct too.

## New or conflicting upper spans

The generic crossing pass can create independent narrow decks for paired ways. It also samples the lower street at some upper ties. The [candidate](../compiler/ylitys.py) replaces those models with one mesh per YLRE walking surface, preserves the holes, adds short abutments and restores the lower street. All N2000 end levels, rises and structural depths are modelling estimates. The last column is the minimum fitted underside above rail sampled at up to 0.1 m spacing on the intersecting centre lines, before mesh rounding.

| Upper crossing | YLRE and OSM | Tram station or range | End levels, rise, depth (m) | Minimum (m) |
| --- | --- | --- | --- | --- |
| Auroransilta | s570171, w385257578, w134200251 | 2-0 4764, 2-1 1762, 3-0 7065, 3-1 1551 | 11.65 to 10.46, 2.20, 0.52 | 5.75 |
| Kellosilta | s43477, w15242092, w52098517 | 2-0 6515 and 6524 | 23.88 to 23.78, 0.12, 0.39 | 5.39 |
| Northern Junailijankuja | s43300, w12764878, w26345870 | 2-0 6740 and 6748, 2-1 85 and 93 | 22.53 to 22.48, 0.08, 0.39 | 5.78 |
| Western Opastinsilta | s640147, w358243282, w469962766 | 2-1 476–490 | 32.82 to 32.65, 0.12, 0.42 | 5.27 |
| Existing main railway | w205152114, includes cycleway w23910087 at s76579 | 3-0 6506–6564, 3-1 2049–2107 | rata main profile less 0.36 and 1.04 | 6.94 |
| Existing depot railway | w581960522 | 3-0 6574–6582, 3-1 2032–2040 | rata depot profile less 0.36 and 0.65 | 5.11 |

Auroransilta's end samples are 11.65 and 10.46 m with about 13 m at the street crossing. The Kellosilta walks return 23.8–23.9 m. The Junailijankuja upper strips repeatedly give 22.5 m. YLRE s113360 is a narrow divider inside the Kellosilta gap and is omitted. At western Opastinsilta the raster mostly returns 25–28 m, overlapping the 26.55–27.14 m tram grade. OSM identifies both walks at layer +1 and YLRE gives a bridge with an open centre. The proposed upper levels there are clearance-based assumptions. Check the west entrance and the east building passage w9754779 against a survey before treating either landing as verified beyond the immediate deck edge.

## Integration patch for the host

Keep this separate from the isolated fixture. Use the southern extent, matched circuit and all six finished reference tracks. Scope `north.canals` to the actual canal services 13 and 11 before adding 2 and 3. Its current iteration over `city.routes[2:]` requires every subsequent service to cross both canals. Retain `north.supported` sampling of the list after the Baana cap is appended. Run the new pass once after the railway terrain pass in [bake.py](../compiler/bake.py).

```diff
     rata.prepare(city)
+    from . import ylitys
+    ylitys.prepare(city)
     profiles(city.land)
```

The four walks use the existing Kansi contact and fitting exclusions. The railway remains owned by [rata](rata.md). Its flat +9.14 m lower plane would leave the tram floating, so the new pass restores the two fitted running heights locally. A 5.50 m contact wire would still intersect the depot slab. Add the following inside [kansiWires](../src/kansi/index.ts) after the loop collecting spans, before the distance function. The conservative boxes cover the mapped viaducts, including the gap in the approach envelope. Only the depot needs a reduced contact height. Check the actual collector and wire chords after integration.

```js
if(paths.rata?.spans?.some(d=>d.id==='w581960522')){
  spans.push({x:-729.5,z:-2604,u:0,v:1,L:60,half:9.5,low:true})
  spans.push({x:-687,z:-2622,u:0,v:1,L:82,half:29,low:false})
}
```

One separate issue remains on the east Pasilansilta curve w729373321. Sampling the existing section rows gives the surface 0.133 m above 2-1 near 556.93 m. The maximum absolute difference on 2-0, 13 and 11 is below 0.036 m. Adjust only the outer station slab around the diverging curve, checking both gauge offsets and the cycle tunnel below. Moving the shared profiles would disturb 13 and 11. The regression records the existing mismatch without accepting it as a landing target.

## Reproduction and limits

Run `RATIKKA_LINES=12,13,11 .venv/bin/python -m pytest -q tests/test_ylitys.py tests/test_korkeus.py`. The crossing test uses the fitted routes fixture and six small lattice windows. It checks landings within 0.12 m on the first and last 1.5 m of each span, street support, clearance, water, signed levels and unchanged profile arrays. The railway clearance calculation samples the height function. Check the rendered underside triangles, piers, lineside obstacles and the complete walking approaches separately. For a repeatable camera, use each listed station or range midpoint, place the eye 23 m before it at rail +2.4 m and aim 2 m past it at rail +3.4 m. Inspect both directions at normal and reduced frame rates. No renderer or full city bake was run for this fixture.

The [southern inventory](etela.md) provides City of Helsinki YLRE, water and terrain (CC BY 4.0) and © OpenStreetMap contributors (ODbL). See [rail sources](rails.md) and [grade controls](korkeus.md) for the matched HSL and elevation inputs. No new download. SHA-256 under `.local/sources/etela` follows.

| Input | SHA-256 |
| --- | --- |
| osm/features.jsonl | 7e659b9690171e95bff70142613b0d07c346f070084952ae5b715d82393ec888 |
| helsinki/raw/terrain.tif | bd38becfac00f7e9c9ddb2318e0cf4f594d057bd9bd4d156a34729506ba4a0ac |
| helsinki/normalized/streets.geojson | a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4 |
| helsinki/normalized/water.geojson | add7cbbbd18ab956da679e1a131b1083558d9cfd41f76004388554b86ecb8170 |

### Opastinsilta glass walks · local worktree, 15 December 2026

The requested diagonal trusses follow the packed s640147 / w358243282 outline, grade and light well. The [Avain Asunnot street photo](https://avainasunnot.fi/myytavien-asuntojen-asuinalueet/pasila/) shows the triangular bays on the south approach. The [City Museum view of Ratapihantie 7](https://www.finna.fi/Record/hkm.FEE16BA0-A79E-4A80-83D5-42D2D35D56A9) shows the opposite side before Tripla. Both are visual references only. Eleven outer bays, seven inner bays and the roof height are estimates. The two roof strips leave the centre open, including over the common landings where the actual roof treatment remains uncertain.

In Tripla coordinates the west deck meets u ≈ 77.3 at N2000 32.82 m. Allow v −84.679 to −69.564 for the existing fascia, whose bottom is at 32.40 m. The new steel starts at u 77.319. At this end the roof strips span v −84.561 to −79.957 and −74.430 to −69.684. The soffit sits 3.67 m above the walk and the top sits 3.89 m above it, reaching 36.711 m at the west cut. Both building openings remain outside this renderer. The local base still shows closed façades.

After building, run `node --test tests/opastinsilta.test.mjs` with the packed city and `.venv/bin/python qa/opastinsilta.py`. Check the north and south street views for continuous triangular bracing, the open well and unchanged tram clearance. Check both walking views for clear routes. Each 640 × 360 pair renders 0.2 seconds of fixed city updates at 15 and 60 Hz. This isolates the crossing from vehicle simulation.
