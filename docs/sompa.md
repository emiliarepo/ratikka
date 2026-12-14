# Nihti, Sompasaari and Junonkatu

The local line 13 pass covers the Nihti loop and the first 950 m of 13-0. The return shares the same geometry. Check the sidewalk from Konttisatamankatu to Hiekkasilta, the Aallonhalkoja promenade, both canal landings and Junonkatu up to Antareksenkatu. The route and track positions are unchanged.

## Evidence and judgement

- [City of Helsinki and OpenStreetMap extracts](north.md) supply the LoD2 shells, registry footprints, streets, trees, shore and path network. Local coordinates are EPSG:3879 metres relative to E 25497000, N 6673000 with south positive and N2000 heights. OSM node offsets come from the Helsinki PBF with SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`. The shop and door lists in the compiler retain the node numbers. The five tenant names describe this snapshot. No reference images are included.
- The two construction outlines w1113132955 and w1113132956 and unfinished rights of way constrain the work areas. The fence bays, cranes, cabins, bins, benches and planting illustrate a possible construction phase. Their individual locations are design decisions. Their footprints enter the obstruction grid and walking walls.
- w1285960458 is a lit uphill stair through b873795. Its endpoint grades come from the local terrain. The 2.84 m width, +9.45 m soffit and 18 risers are estimates. The mesh retains the municipal roof and separates the lower footprint into two solids. Walkers use a continuous grade under the treads. The level-one paths at b878834 remain separate from this ground-level intervention.
- On the Aallonhalkoja waterfront, the inner edge follows w637973479. The dry path falls gently to the coping while the mapped sea and three lower stair recesses remain in place. The canal deck profiles and their rail clearances still come from the northern alignment pass.
- Shop depth, louvres, balcony framing, planters and roof fittings are procedural. The exterior doors do not lead to playable private interiors. Some glazing repeats, the inclined Junonkatu 4 bays retain the generic finish and parts of the construction lots beyond the barriers remain bare. The water stair toes and elevated courtyards still need field confirmation.

## Reproduction

Run the normal two-line city bake. The district is absent on a line-12-only bake. A local comparison used 20 rebuilt tiles over the northbound snapshot, with existing service and distant city files. Run the following from the project root.

```sh
.venv/bin/python -m pytest -q tests/test_sompa.py tests/test_nihti.py tests/test_facades.py tests/test_secondary.py
node --test tests/{crossings,sompa,core,walls,stride,linjat,sharing,session}.test.mjs
.venv/bin/python qa/sompa.py --out .local/captures/sompa
.venv/bin/python qa/sompa.py --phone --out .local/captures/sompa-phone
```

Supply `--baseline --web PATH` and a separate output directory for the original web tree. The 26 views cover both directions of lines 13 and 12 and ten walk positions. Each takes eight 1/30 s steps at 13.5 h in summer cloud. The phone preset uses 844 × 390, quality zero, shadows and reflections off. Both presets were checked in Chromium on Apple M1 Max Metal. This measures a desktop browser at two settings. No physical phone performance claim follows.

The passage move failed in both directions before the change and succeeded both ways afterwards. Ground tests cover the passage and Junonkatu bridge at 15 and 60 steps per second, the promenade, plaza paths, stair approaches and all seven Hiekkasilta corridors. Review the loop crane through the break in the fence, the entrance from both ends of the passage and the shop awnings on the return. Check for intrusions across the opening, tilted walls through vertical glass and seats intersecting the through path.
