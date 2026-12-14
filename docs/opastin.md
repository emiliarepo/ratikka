# Hopealaakso tram priority

Local six-route build, December 2026. Two simulated advisory heads protect the approaches to Koirasaarentie / Haakoninlahdenkatu. The city register describes a junction under construction. No real signal placement, control logic or permission to move can be inferred from this simulation.

## Evidence and limits

- [Finnish Road Traffic Act, annex 2 item 8](https://www.finlex.fi/fi/lainsaadanto/saadoskokoelma/2018/729) and [Traficom drawing 12-5](https://www.finlex.fi/api/media/authority-regulation/535793/media/LIITE%2012%20Liikennevalojen%20mitoitus.pdf?timestamp=2025-04-16T17%3A36%3A48.000Z&typeDiscriminator=traficom-transport-rail#page=6) informed the white S, bar and forward arrow. The 210 mm aperture, 25 mm strokes and 150 mm bar follow the drawing. The procedural masks approximate the contours. [Helsinki photo pair in Lantto](https://www.theseus.fi/bitstream/handle/10024/159384/ON_Lantto.pdf?sequence=1#page=72) confirms the vertical order. Reviewed through the indexed photo descriptions after direct PDF download returned HTTP 403. No photographs are shipped.
- [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). The bounded EPSG:3879 features extract preserves traffic_signals but filters other tags, including traffic_signals:direction and most railway signal details. The source PBF also had only highway=traffic_signals and traffic_signals=FI:8 on these five nodes. Neither ordinary traffic lights, railway main signals nor pedestrian crossing tags prove a tram head.
- [City of Helsinki, Urban Environment Division, junction register](https://avoindata.suomi.fi/data/en_GB/dataset/helsingin-liikenne-ja-varoitusvaloliittymat/resource/d869cd3e-adfb-43a0-abe8-a919a8e068dc), [regional attribution and CC BY 4.0](https://avoindata.suomi.fi/data/fi/dataset/helsingin-espoon-ja-vantaan-liikennevaloristeykset). WFS Liikennevalot_piste.533, number 655, updated 2026-12-10, says **Rakenteilla** (under construction). The register corroborates the junction only. Its point is not a lamp position. No pole-level WFS layer was found. The compiler joins this record to the two reviewed upstream OSM nodes on the actual rail walks, rejects drift and records SHA-256 for the manifest, paths, local tile, rail walks, register and active OSM extract.

## Direction and occupancy

| Journey | Entry in route metres | Exit in route metres | Indication |
| --- | ---: | ---: | --- |
| 12-0 | 5342.310 | 5385.061 | Forward from west head n14070155412 |
| 11-1 | 8623.393 | 8652.245 | Right from the same head, detected at n12117422864 |
| 12-1 | 2290.563 | 2333.063 | Forward from east head n14070155416 |
| 11-0 | 833.169 | 867.261 | South entrance occupies the junction without calling either head |

The two westbound exits n14070155410 and n14070155411 belong to 12-1 and 11-0 respectively. Their hardware functions are unknown. The south detector projects local (4183, 153) onto each turning route. The eastern exit on 12-0 projects the opposite approach onto that track. These are game boundaries. Both masts use a 3 m right offset and a 2.55 m bottom lens centre. The closest axes on the six-route bake are 2.578 and 3.000 m away. The casing, mounting, contrast rim, cuffs and right arrow are artistic choices.

A forward X54 requests the junction with its nose within 105 m. A stationary car can call from within 18 m, including the Hopealaakso departure. Drive, Ride and scheduled cars share this detector. Parked, reversing, displaced and duplicate controlled entries cannot call. A tram already inside takes precedence, otherwise the earliest estimated arrival wins. Occupancy lasts through rear clearance. The full nearby road simulation is sampled before camera and quality filtering. The game checks swept road vehicle and cycle footprints 1.25 seconds ahead against the called rail path.

After one clear simulated second the relevant arrow appears. Losing the call or detecting a conflict before entry gives two seconds of horizontal bar followed by S. No regular wall-clock cycle runs. The approach resets on a new journey, a backward seek, a clock gap over two seconds or leaving visual range. The road simulator retains its existing tram-yield rules. This controller neither reserves a traffic path nor changes traction, service times or stops. A tram can still pass S. Queues and late turns can defeat short forecasts.

## Surface correction

Call `toivo.prepare(city)` after `pasilansilta.prepare(city)` and before `Space(city)`. The City of Helsinki [street inventory](helsinki-sources.md) gives asphalt strip s658348 between cycle lanes s575650 and s575651. Keep exactly its polygon and material finish across the turning rails. No new zebra or coloured continuation is implied. Rebuilding 21_0 changed 164 texels from asphalt to asphalt cycleway and regenerated the corresponding edges. Heights, blocking, rails, crossings, props and vegetation were unchanged. The unidentified finish of s575686 farther west remains as baked. No new walking obstacles are added, so a walker can intersect a slim mast.

## Reproduce

Use the following after a city bake with the surface correction. Only fetch a missing register. The extras builder advertises signals.rc when the register is present, before traffic and vessel provenance hashes are computed. Without the register the city still builds and loads. After any manifest, paths or tile change regenerate extras together. Running `python -m compiler.signals` alone refreshes the signal bundle without editing the manifest.

```sh
.venv/bin/python sources/signals/fetch.py
.venv/bin/python scripts/build.py --extras-only
npm run build
npm run typecheck
node --test tests/opastin.test.mjs
.venv/bin/python -m pytest -q tests/test_signals.py
.venv/bin/python qa/toivo.py
```

The local run passed five Node and three Python checks. Detector tests cover 12 and 60 Hz. The sweep checks all five X54 sections every 0.1 m over ±25 m on every nearby running path with 0.42 m housing radius and 0.5 m extra margin. ANGLE Metal on M1 Max rendered 1152 × 720 cab, saloon, overhead and walking views at quality 1 and 0 with 12 Hz simulation steps. See the camera list in qa/toivo.py and local captures under .local/captures/toivo. Compare 11-1 at 8599 m with 12-0 at 5318 m for the two arrows. At 8599 m both heads together added four draw calls and 2,440 triangles at each quality. No frame-rate or device reliability claim. Hood edges obscure the arrow at very oblique window angles. The broad paved junction and distant façades still look sparse.
