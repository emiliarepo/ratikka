# Line 3 street approaches in Hakaniemi and Kallio

14 December 2026. Local partial bake and gameplay review only. The owner prioritised ordinary streets, alleys and junctions with natural changes of grade. Check X ≥ −160, Z −2460 through −1050, within 100 m of either direction of line 3. Require continuous pavements, usable approaches, consistent seams and clear tram views at both presets. Preserve the rail network, platforms, turnouts, water, buildings, traffic and church work.

## Integration

1. Inside the southern branch in `compiler/bake.py`, immediately after `ylitys.prepare(city)`, add the two lines below. The earlier `kansi.prepare` creates the solids list. The existing `kansi.index_walls` will pack the new solid. Keep profiles, rail protection, street sampling and building walls downstream.
2. In `web/view/street.js`, import `{kaarlenkatu}` from `'../linjat3/index.js'` and call `kaarlenkatu(tile,level,props)` in `streetScene` just before `props.add(root,pore,'street furniture',level===0)`. Use the normal TypeScript build for `src/linjat3/index.ts`. The two hooks in scratch were exercised through a partial bake driver and a local test client. Copy only the proposed sources, tests, QA and this note.
3. On the host's next integrated bake, check safety, service, furniture and the walks again with final traffic and the church in place. The ground comparison below is for isolated A/B tiles from the same source edition. Multiple simultaneous changes will invalidate its equality checks.

```python
        from . import linjat3
        linjat3.prepare(city)
```

The wall uses the street furniture batch and the polygon packed in tile 1_-9. It verifies both end coordinates and takes heights from that tile. There is no per-frame update, new texture, physics provider or separate draw submission. The local tile added 4,372 triangles at level 0, 2,668 at level 1 and zero at level 2. Vertex positions were finite. The material, block joints, 2.4 m solid depth over the lattice transition and guardrail detail are interpretations.

## Evidence and judgement

* The 2021 terrain records excavations down below sea level at Siltasaarenkatu 13 (b879253, 2024) and Toinen linja 7 (b878828, 2023). The pits run across s67122 and s67110. The repair follows the surviving Siltasaarenkatu profile near X 203 and the crossfalls of the side streets. It keeps the descent of w1502195150 as a short inclined transition with a recessed landing. Individual stair treads remain unmodelled.
* At Agricolankatu 15 (b739944) the upper drive w37101057 fell sideways towards the tram. It now follows the high terrace above the s163674 and s489760 retaining line. A visible stone face covers the sharp change of height, with a matching collision solid. The lower 91 m pavement retains its old grade.
* Three local holes near Helsinginkatu and Kaarlenpuisto follow the intact edges of their own paved rows. The Porthaninkatu 10 drive w957547850 now climbs along the drive from the corner by w957547851. At Alppikatu and Läntinen Alppirinne only the pavement shoulders at w178119050 and w137082075 were raised. At w754303561 the rock flank was cut back to the driveway, retaining the knoll.
* Leave Kallion kirkko, its steps and the warning near (212, −1638) to the separate church kit. Its footprint and grade area are clear of these patches. Viipurinkatu 2 around (148.5, −2294.5) still needs a two-level entrance. Both height sources support separate landings near 19.7 and 16.4 m. A trial moved the cliff onto the other drive and was discarded. The tunnel w297608828, stairs w1030192170 and retaining edges near (384, −1311) and (419, −1359) were also left alone.

### Local results

The diagnostic rebake started from 13 original centimetre tiles and original source features, ran the proposed hook against the ten route trees, packed the affected heights on both sides of seams, recalculated affected building walls with the usual classifier and indexed the retaining solid. It carried plant, prop and walking path heights with the changed ground. The inland scratch areas used a dry mask. The production hook uses the actual water mask. No full city build, service simulation, GPU timing or physical phone test was performed.

8,236 unique vertices changed, from −2.34 m on the driveway to +11.89 m inside the excavation. The nearest sampled rail of all ten directions was 6.38 m away, the nearest platform sample 22.05 m and the farthest changed point from line 3 was 85.51 m. All shared edges matched. Tile rails, roads, building records, material and blocked rasters matched. Paths, platforms, turns and traffic bundles were left intact. No building collision area was lost. Reclassifying the formerly unsupported floors restored 1,903, 919 and 28 m² of collision within b879253, b878828 and b739944 respectively. The gameplay check probes all three and the retaining solid.

The two-triangle gradient at (242.5, −1340.5) went from 4.665 to 0.092 m/m. Of 130,747 qualifying paved cells, 3,606 → 2,565 reached 0.16 and 783 → 246 exceeded 0.50. Of 31 newly flagged cells, the largest changes are on the recessed entrance. Five cells worsened by more than 0.20, four on the entrance and one across the retaining lip at (130.5, −1806.5). These are screening counts, including retaining edges and different levels. The lower edge remains rough.

The table reports peak absolute rise per horizontal metre along actual Ground.move paths, measured at intervals of at most 10 cm. All 22 paths completed both ways on both presets. The entry previously stopped after 43 of 103 moves in either direction. On the 58 m Kolmas walk, cumulative vertical motion fell from 38.39 to 4.01 m. The 21 m driveway now gains 2.30 m along its length.

| Walk | Before | After |
| --- | ---: | ---: |
| Kolmas linja | 1.907 | 0.103 |
| Siltasaarenkatu east | 3.064 | 0.131 |
| Siltasaarenkatu west | 0.966 | 0.181 |
| Recessed entry | blocked | 0.344 |
| Toinen linja | 0.623 | 0.111 |
| Kaarlenkatu upper turn | 0.766 | 0.038 |
| Kaarlenkatu lower pavement | 0.030 | 0.030 |
| Helsinginkatu square | 0.780 | 0.089 |
| Kaarlenpuisto | 0.490 | 0.030 |
| Porthaninkatu driveway turn | 1.275 | 0.112 |
| Porthaninkatu driveway climb | 0.082 | 0.128 |
| Läntinen Alppirinne | 0.361 | 0.191 |
| Alppikatu | 0.598 | 0.133 |
| Alppila return | 0.142 | 0.065 |

### Reproduction

Use the pre-patch tile directory as `base`. Save the before views using `--tag before` on the unmodified city, then repeat against the patched version. For the local evidence see `.local/captures/linjat3/` in scratch, including pairs-high.jpg, pairs-low.jpg, per-view PNGs and logs. Keep these out of Git.

```sh
export RATIKKA_LINES=12,13,11,2,3 PYTHONPATH=.
.venv/bin/python -m pytest -q tests/test_linjat3.py tests/test_kaisa.py
.venv/bin/python -m qa.linjat3_ground --base base
.venv/bin/python qa/linjat3.py --tag after
.venv/bin/python qa/linjat3.py --tag after --low
.venv/bin/python qa/linjat3.py --tag after --north
.venv/bin/python qa/linjat3.py --tag after --north --low
```

The seven northern views required the explicit diagnostic flag `--skip-narrow-stop` in this snapshot. H0632 Alppila has a 1.70 m platform. The existing stop renderer throws “Stop needs at least 2 m” during the track update. The flag catches that error in QA only. Northern furniture and track updates may be incomplete. Rerun without the flag after the host resolves the stop assumption. The other 25 views ran normally.

Matched high 1200 × 800 and low touch 844 × 390 in Chromium 160 WebGL 2, ANGLE Metal on Apple M1 Max. Each camera uses five frame steps of 1/60 s or 1/15 s in summer cloud at 13:00. The QA file fixes eye locations, targets and FOV, including the placed Valmet in both directions and seats 6 and 8. Pavement continuity, the coping and the rail silhouette read at low quality. The wall is visibly repetitive close up. Generic ground-floor windows still run into sloping pavement, trees screen parts of the park and the lower Alppirinne return still has a thin sharp edge. Static cab and passenger views do not establish continuous service performance.

## Source inventory

EPSG:3879 E − 25497000 and 6673000 − N in local metres, N2000 heights. City of Helsinki, Urban Environment Division, City Survey Services, YLRE, building registry, LoD2 and 2021 elevation model, CC BY 4.0. National Land Survey of Finland 2 m elevation model, L4133D, CC BY 4.0. © OpenStreetMap contributors, ODbL. Existing source cache only. No downloads required.

| Local input | SHA-256 |
| --- | --- |
| etela/helsinki/normalized/buildings.geojson | 1326c4c50564577173641e10afaad533c379391e284960cb20a5276d98d495ae |
| etela/helsinki/normalized/buildings_lod2.npz | ebb5a7c058da8e7e87e312a2627dccdee18aeea88206b59515dbf529c7025ce5 |
| etela/helsinki/normalized/streets.geojson | a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4 |
| etela/helsinki/raw/terrain.tif | bd38becfac00f7e9c9ddb2318e0cf4f594d057bd9bd4d156a34729506ba4a0ac |
| nls/2m/L4133D.tif | 424bdd92fb16cd0745b5b6234616ad427d2d26d6979968365668ebd615d2a6a4 |
| etela/osm/features.jsonl | 7e659b9690171e95bff70142613b0d07c346f070084952ae5b715d82393ec888 |
| southern paths.rc | da1e70ff5f9021e43b92c29394ef48356ba18f38c595878632941fcba3a7fe8d |
