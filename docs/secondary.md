# Secondary bridge approaches

Local compiler work, 13 December 2026. These six joins were checked against OSM topology, Helsinki street and LoD2 building data and the city's 2026 orthophoto. The measurements below are local metres, x east and z south from EPSG:3879 (25497000, 6673000). Heights are N2000. All fitted gradients and clearances are estimates.

## What the sources establish

* **Bryga, two joins.** [REDI](https://www.redi.fi/liikkeet-ja-palvelut/bryga-puistokansi/) places the park on floor 5 and [its access guide](https://www.redi.fi/en/info/arrival/) places the metro on floor 3. The aerial shows two transverse bridges. OSM w1095467437 and w1095467436 enclose the footways w631518600 and w1095467434. The latter turns onto w1450016886 before reaching the south roof. They had been assigned to the longitudinal metro outline w731943690 solely by intersection. Use distinct surfaces, including the adjoining level 5 and 6 rooftop approaches. The Helsinki mesh for b872803 (RATU 59766) has roof planes near 22.8/26.2 m west and 22.1/25.7 m east. The compiled paths sit about 12 cm above those planes. The resulting climbs are steep. The roof model does not resolve individual steps or the park landscaping. No street entrance or interior circulation is implied.
* **Kulosaarensilta.** The north arm of w442578579 is separated from the main road by a slot. Helsinki s614527 and s580975 identify the cycle and foot lanes. OSM w265932306 descends west onto w792635991 at Capellan puistotie, below the through lanes. Its fitted west tie is 3.83 m. The mesh triangles and rim share the descent. Remove the DEM's elevated road imprint on dry ground beneath the two viaducts, retaining the water grid. The exposed ground still has patches of upper-road paint and the ramp lacks individual surveyed supports.
* **Portus.** Helsinki b874238 (RATU 66382, Capellanranta 3) is a one-storey sauna. The LoD2 shell closes it from 0.019 to 11.43 m. [Westpro's photographs and courtyard description](https://www.westpro.fi/portus/taloyhtio/) and the orthophoto show a raised courtyard above the marina. The promenade w1075187951 and pier access w1075187952 meet beneath the east edge. Retain the upper shell, set its soffit at an estimated 7.28 m and add a western podium. The podium drives the obstacle mask. The wall location is inferred, and the courtyard and marina beyond the bridge remain simplified. No public access rights are inferred.
* **Pyysaari.** The aerial shows the end of Kävelylaituri (A) meeting the wooded bank. Continue the southern tip of w1447845265 another 1.85 m along the existing axis to carry w38355189 over the last wet grid row to w38916813. The water mask is unchanged. The generic deck still lacks the timber finish.
* **Väylänsuu.** The photo shows one continuous roadway flanked by walks. The separate short spans w28213036 and w4263832 share a road node. The latter's old 2.69–3.72 m fit was lower than the adjoining span and the two footways w30620825 and w131698877. Tie its western end to 4.14 m and east to 4.44 m. The generic individual parapets still overstate the separation between road and walk.

## Checks

Run `python -m compiler.bake`, `python -m compiler.validate` and `python -m pytest -q tests/test_secondary.py` with the local source cache. The test runs the unmodified coastcheck Ground.move driver over eight complete paths in both directions at 3 m/s, 15 and 60 Hz. The six target joins and the additional Bryga turn are also covered by `sources/coastcheck/audit.py`. No level exemption or movement tolerance change is used.

Repeat with qa/stage.py cameras at 63°, summer clouds, 15.2 hours. The first three numbers are the eye and the next three the target.

| View | Eye | Target |
| --- | --- | --- |
| West roof | 1795.5, 24.6, −1924 | 1805, 25, −1951 |
| East roof | 1899, 27.5, −1937 | 1887, 23, −1910 |
| Ramp | 2018, 5.45, −1884 | 2041, 5, −1879 |
| Ramp side | 2030, 32, −1920 | 2055, 5, −1878 |
| Sauna | 2165, 5.5, −2027 | 2153, 5.3, −2030 |
| Pyysaari | 4259, 4, −1001 | 4265, 2, −1015 |
| Väylänsuu | 5698, 6.1, −2238 | 5670, 4, −2237 |

## Inspection imagery

© Helsingin kaupunki, kaupunkimittauspalvelut. [Helsinki WMS](https://kartta.hel.fi/ws/geoserver/avoindata/wms), layer `avoindata:Ortoilmakuva_2026_5cm`, GetMap 1.1.1, EPSG:3879, JPEG 1024 × 1024, fetched 2026-12-13. Inspection only. No images are bundled. OSM geometry © OpenStreetMap contributors.

| Bounding box | SHA-256 |
| --- | --- |
| 25501230,6673978,25501294,6674042 | 6250fcacc2bafac26af0cbdc73338d374101fb6fdbd4d2d88b50d3cdd29dda7b |
| 25498754,6674829,25498946,6675021 | a14e09430d3153a6dc70ecc2b04a7f7baf924d8dc5b3bf4de5efd1b99fe45ccb |
| 25499126,6674997,25499190,6675061 | 30b57069d88f2532074664e8334dddefbbb94faf95dee48d0ff0b711917d59ae |
| 25498960,6674814,25499096,6674950 | 5aa5e59b34e6cddc129f6d055b2018253d510b8d321e04b0f8b5a4fb6baabc8c |
| 25502650,6675197,25502730,6675277 | 5f81885f6eb9a974d42acfe7736a8f458d7dd34c495df8fa784cfcc0c2a6b820 |
