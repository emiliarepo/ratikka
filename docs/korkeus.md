# Longitudinal alignment for lines 2 and 3

14 December 2026. Local compiler and numerical tests only. No city bake, gameplay change or release. The four [through legs](kierros.md) need one continuous grade, including the Kuusitie run without passengers. All stations below are metres from the beginning of the extended Alignment, including its lead. Heights use N2000 metres.

## Integration

With the northbound compiler, finish 12, 13 and 11 before this pass. Use the same vectorised terrain sampler on local x,z coordinates, with the [southern extent](etela.md) loaded. Keep the 2/3 pair out of north.extend.

```python
routes = kierros.routes(service)
korkeus.profiles(routes, existing, height)
korkeus.register(bridges, routes, existing)
```

The existing argument accepts a sequence or keyed mapping of finished alignments. Both directions of 12 and 13 are mandatory. The fit includes 11 when supplied. It changes only the four new routes. Call register after rail.bridge_sections to add the two line 3 ranges on Pitkäsilta. Pasilansilta uses the separate pasilansilta.sections and deck_heights model. Keep the existing 13 pair as its source. Check the eastern curved entry separately where it leaves the model's central strip.

The joint fit already aligns the overlapping tails. Do not apply a second flat_join. Existing limit arrays survive finish(). For unreviewed routes replace the inherited line 12 defaults with the 2/3 speed pass before export. Terrain conditioning, stop faces, vehicle clearance, driving and render checks remain integration work.

## Coverage and controls

The north municipal raster covers every line 2 sample. Line 3 extends past its southern edge near Kaivopuisto and Eira and its western edge near Kuusitie. On 3-0 the missing sample indices are 132–1414 and 8041–8776. On 3-1 they are 0–574 and 7197–8491. Across all four legs the local envelope is x −2473.64…580.45 and z −3535.26…1317.82. The north compiler's smaller tile grid also clips the southern terminal on line 2. At 192 m per tile allow at least x from −14 tiles and z through +8 tiles for the corridor with room around the rail.

The etelä Helsinki 1 m raster covers every sample. Near Neitsytpolku and Kuusitie, sampling a clamped north grid gives 26.17 and 29.26 m instead of 12.68 and 20.28 m. The compiler checks both locations. Zero readings over the water at Pitkäsilta need a deck. The National Land Survey 2 m tiles L4133A–D cover the four paths. For independent checks, transform the EPSG:3879 rail to EPSG:3067 and sample the containing cell. Survey values describe surfaces and can include another level.

Each [control row](../compiler/overrides/23.json) gives station, local x and z, half length, estimated height, signed slope and OSM way. The row replaces unreliable samples over that interval before smoothing. Reproject if the centre moves over 1.5 m. The estimates use the following local evidence.

| Location | Evidence and choice |
| --- | --- |
| Mannerheimintie over Baana | OSM w4253744 is a layer −1 cycle tunnel. Near 2-0 station 2256 and 2-1 station 4275 the city surface is 9.43 m. The national raster falls to 2.55–2.68 m. Keep the street above the tunnel. |
| Auroransilta | Cycle bridge w134200251 crosses both services. The city raster rises to about 13 m. National samples and adjacent road give 6.61–6.68 m below. |
| Eläintarha railway underpass | Beam structures w205152114 and w581960522 carry the railway above 3. Rail ways include w23309244 and w30714635. Cycleway w23910087 is also above. At 3-0 stations 6495, 6515, 6550, 6575 and 6595 the lower samples are 10.34, 9.75, 9.75, 9.52 and 9.88 m. The city raster reaches 18.2 m. Fit a shallow sag through the lower observations in both directions. |
| Pasila pedestrian crossings | On 2-0 the shared 13-1 rail runs below Junailijankuja, w24424772 and Opastinsilta. Further north, w15242092 and w52098517 at Kellosilta cross above a declining street at about 17.78 m. At w12764878 by Messukeskus the national sample is 16.49 m and adjacent street samples 16.21–16.39 m. Use 16.4 m for both copies. |
| Pasilansilta | Follow 13-1 over w16070100 and w742895885, and 13-0 over w1208830165 and w729312014. The separate w729373321 curve on 2-1 starts 7.24 m off 13-0 at station 555. City and national samples there give 30.15 and 30.16 m. The city surface reaches 30.48 at 565 and 30.85 at 576 where the shared grade takes over. The lower raster already drops to 29.18 there. |
| Pitkäsilta | Follow 12-0 and 12-1 on w28590356 and w23952341. Project the longer engineered w34140075 span including landings onto 3-0 at 3839.41–3914.41 and 3-1 at 4693.33–4768.32. |

## Fit and acceptance

Median-filter the street samples over 11 vertices. Solve one sparse least-squares system for the four profiles. Penalise changes in grade. Give the closest finished rail within 0.65 m priority. Tie each new vertex to an interpolated station on each neighbouring path, strongly at coincident rails and crossings, weakly for parallel paths within 5 m. These ties also cover the four terminal overlaps. Refit steep segments toward 4.9% and reject a solve that cannot get below 5.05%. The game export check allows 5.1% after rounding and chord sampling. This is a simulation constraint. In Kallio measured street slopes locally exceed it. Near the steep approaches the fitted rail can differ from raw ground by about 0.55 m. Check the conditioned street, especially around stops and crossing streets.

Run in a northbound checkout with the new files, matched rails, reviewed speeds and etelä cache available.

```sh
RATIKKA_LINES=12,13,11 python -m pytest -q tests/test_korkeus.py tests/test_kierros.py
```

In the scratch copy 10 tests passed. The fixture samples the city raster bilinearly and builds the six reference tracks without generating the city. Peak exported grades in order 2-0, 2-1, 3-0, 3-1 were 4.901%, 4.901%, 4.911%, 4.932%. The largest adjacent change in height increment was 0.00412 m or less. Projected heights at mapped centreline intersections and overlap vertices agreed within 0.50 mm. Across ±30 m of each handoff, at 0.25 m spacing the worst height discrepancy was under 0.01 mm and the four-metre chord grade difference under 0.000001. These numbers measure internal agreement. The controls are estimates and do not establish surveyed railhead heights or structural clearances.

## Local source inventory

[City of Helsinki](helsinki-sources.md) terrain and [National Land Survey of Finland](ground.md) elevation model via Paituli, CC BY 4.0. [HSL](hsl.md) schedule and stop identifiers, CC BY 4.0. [Matched rail geometry](rails.md) and [southern OSM extract](etela.md) © OpenStreetMap contributors, ODbL 1.0. Retain the [source inventory](sources.md) and database obligations for derived data. Heights have been sampled, adjusted and smoothed. No new download was needed.

| File below .local/sources | SHA-256 |
| --- | --- |
| etela/helsinki/raw/terrain.tif | bd38becfac00f7e9c9ddb2318e0cf4f594d057bd9bd4d156a34729506ba4a0ac |
| etela/osm/features.jsonl | 7e659b9690171e95bff70142613b0d07c346f070084952ae5b715d82393ec888 |
| nls/2m/L4133A.tif | ddda565fb4da6173508a642143bef90ea192c63fcf087079a29ae1bde9b7e8f0 |
| nls/2m/L4133B.tif | 042089c8aa358ad2ebd7f91b196d18276dd7872ae1e66ea2c62d82db71428dc6 |
