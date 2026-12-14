# Nihti turn for line 13

Local compiler work, 14 December 2026. Acceptance covers the original H0871 arrival, a continuous mapped loop, a full-car handoff at H0870 and unchanged HSL trips. No public build or service change.

## Compiler hook

Call once on the in-memory matched dictionaries before local conversion, leads or alignment sampling.

```python
from compiler import nihti

bounds = nihti.connect(routes['13-1'], routes['13-0'])
# After constructing the incoming alignment
loop = nihti.loop_mask(incoming.station - incoming.lead, bounds)
```

Only 13-1 gains points, a new geometric length and a copied H0870 with its own projected station and offset. Leave the 13 published stop times through H0871 intact. Mark the 13-1 turn to 13-0 with `reverse: false` and `connector: true` as in [ajot](ajot.md). OSM w987231683 specifies 15 km/h. The mask selects its extent, excluding the common tracks. For a conservative turn limit the local timing check used 15 km/h from H0871 onward.

| Bounds key | Unled metres | Location in local x,z metres |
| --- | ---: | --- |
| arrival | 5870.454 | H0871 at 1566.402, −959.526 |
| matched | 5891.663 | Original endpoint on w986960986 at 1545.204, −958.850 |
| entry | 5901.599 | Loop entry at 1535.272, −958.577 |
| exit | 6181.966 | Join w960987599 at 1440.926, −952.094 |
| departure | 6309.820 | H0870 at 1568.709, −956.313 |
| end | 6339.820 | Tail at 1598.693, −957.306 |

The 13-0 match starts **24.494 m beyond H0870**. Prepend the preceding 60 m of w960987599 to its first point, omitting the duplicate vertex. Set its lead to 60 m and project H0870 onto that lead. The first stop then sits at 35.506 m with 3.986 m lateral offset. Keep the same vertical profile as 12-0 on the overlap. The original 13-0 dictionary stays unchanged. A lead shorter than 48.5 m risks clipping the rear of an early stop during the duty transfer.

The connector filters half-metre samples with a 5.5 m Gaussian, compensates for inward displacement on bends and fades to the source tangents. The final 20 m before H0870 and 30 m beyond follow the original stock rail. At 0.5 m sampling the minimum horizontal radius was 20.18 m. The fitted loop stayed within 0.45 m Hausdorff distance of the source. All three proposed holds at 219, 274 and 345 m before departure fall on the loop. The arrival and departure positions lie within 1 mm of their respective line 12 axes.

## Terrain and surface audit

Compared the local surfaces checkout at 628dcd7 and its existing city tiles with the northern municipal 1 m DEM, street records and April 2026 Helsinki aerial tiles. The overhead view used x 1380–1780 and z −1100 to −900, north up. All imagery remains local. The aerial credit is © Helsingin kaupunki, kaupunkimittauspalvelut.

- The raw model rises to 8.15 m near (1638, −958) east of the stops. The conditioned city there is 3.83 m. From H0871 through the tail, half-metre samples of the packed triangular ground ranged from 3.29 to 3.80 m N2000 with a maximum absolute sampled slope of 2.99%. Both stops were about 3.77 m at the ground. Use the existing conditioned surface for the detached section and the common line 12 profile at both ends. Recheck after the integrated bake. These are ground estimates, not surveyed railhead heights.
- The red strip is north of (1710, −950), which itself samples as granite. Municipal s650093 specifies coloured asphalt for a cycle crossing. OSM w1492579977 crosses four tram ways there. The packed ground already reports cycle at (1704, −963), (1707, −965) and (1710, −967). Keep the crossing and check rail visibility in the integrated renderer.
- The aerial shows parked vehicles and unfinished ground north of the bend. The tile at (1460, −1100) is soil with no municipal street polygon there. At (1460, −1070) s576439 and the packed ground agree on asphalt. The boundary of the parking surface remains unresolved. The east leg at (1506, −1000) samples as pavement with no corresponding municipal street polygon. The aerial alone does not establish a replacement material or grade. No terrain correction or additional infrastructure was justified, so there is no `grade(city)` hook.

## Checks and limits

Run `.venv/bin/python -m pytest -q tests/test_nihti.py`. The straight control runs without rail files. The mapped checks use the local rails cache and verify the original points, stationing, mask, offset, curvature, end tangent, whole-car overlap and rejection of a detached input. The source SHA-256 values were `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe` for routes.json and `dbf8a30525a22290e990a78c383da09da74a1b939308f62e5ac14c27cacfd48a` for tracks.geojson.

The ignored local fixture runs from `.local/nihti` with `.venv/bin/python measure.py` followed by `node --test tests/nihti.mjs`. It substitutes this connector and the 60 m lead in the ajot flat fixture. The HSL week passed with 3,413 trips and 3,308 links. Both 15 and 60 Hz passed the early manual transfer and seated handoff checks. Separate flat Nihti alignment samples from −23 to +17 m differed by less than 0.1 mm horizontally. The older surfaces alignment rejected H0853 elsewhere on the full route at 10.81 m offset, so that comparison selected only the Nihti stops. Integrated elevations, physical contact geometry and a moving cab view remain unverified.
