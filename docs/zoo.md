# Paanu · Mischan ja Maschan aukio 1

Paanu opened on 1 December 2025. The 2026 scene shows the completed AFKS entrance, its covered west passage and security office, the shop and café facing the square, and the long planted roof running into the island. Public access to the shop and café is independent of the zoo ticket gates. The plaza side faces north, with a north-west-facing glazed return towards the café. The bridge approach arrives from the north across the tram alignment.

## Placement

Import `createZoo` from `web/landmarks/zoo/index.js`, call `createZoo({ground})`, add the returned group directly to the world, pass normalized night intensity to `update({time,night})` and remove the group and call `dispose()` on unload. The ground callback takes world X,Z and only affects the buried skirt. The compiler should suppress both generic buildings by source_id. Exported `footprint` is the open canopy perimeter for spatial queries. Use `hall` and `security` separately for occupied space, keeping the passage clear.

| Helsinki source_id | RATU | VTJ-PRT | N2000 base | N2000 high point |
| --- | --- | --- | ---: | ---: |
| 881279 | 73877 | 104149266R | 4.979 m | 13.197 m |
| 881280 | 73878 | 104149265P | 5.050 m | 12.308 m |

The combined east-west span is 114.84 m. Main door centre is approximately E 25499043.67, N 6673772.01 in EPSG:3879, or X 2043.67, Z −772.01. Meet the threshold near +4.99 m. The projected 11.07 m portal is in the city footprint. The 6.76 m glazed opening, 2.6 m door height, shingle dimensions and canopy fillets are visual estimates. The high point is interpolated across the passage. The eastern roof falls towards +9.62 m. Keep the existing service gate west of the building, the plaza paving, bicycle parking, benches and the cut rock and vegetation south of the roof in the surrounding city.

## Evidence and attribution

* [Korkeasaari opening notice and exterior, interior and aerial photographs](https://korkeasaari.fi/2025/uuden-sisaankayntirakennuksen-avajaiset/) and [English opening report](https://korkeasaari.fi/en/2025/korkeasaari-zoos-new-entrance-building-opens/) establish the date, program, timber construction and green roof.
* [Zoo accessibility report](https://korkeasaari.fi/2026/esteettomyys-ohjasi-korkeasaaren-sisaankayntirakennuksen-suunnittelua/) and [visitor directions](https://korkeasaari.fi/en/visit-us/arriving-to-the-zoo/) describe step-free automatic doors, the bridge and bicycle parking. [Versaali installation photos](https://versaali.fi/referenssi/korkeasaari-zoo/) informed the placement of plain text and display panels. All imagery is reference only. The model generates its own surfaces and typography.
* City of Helsinki, Urban Environment Division, building register, LOD2 and [2026 orthophoto](https://kartta.hel.fi/ws/geoserver/avoindata/wms?service=WMS&request=GetMap&version=1.1.1&layers=avoindata:Ortoilmakuva_2026_5cm&styles=&srs=EPSG:3879&bbox=25498990,6673740,25499120,6673800&width=1300&height=600&format=image/jpeg), CC BY 4.0. Coordinates simplified, locally transformed and roof traced by eye. See Helsinki acquisition manifest for raw source URLs and digests. Normalized buildings GeoJSON SHA-256 `e8e1b92c761084468f1853d2ec195e0387d036aa2a12097d1be2084566f46ffb`, LOD2 NPZ `19a27465a4577070a9e63a39806dcdfce858bb74ac044bb42b291ccefd41a096`, aerial JPEG `e018ab3c437f32652114c93c9e3602718929fd89d3e1c9c81969a404bb17146a`. The earlier Mieritzinranta plan (mieritzinranta1.pdf) shows a possible temporary gate and predates the final building.

## Render review

Chromium WebGL2 on Apple M1 Max Metal, Three.js r187, 1470 × 700, vertical FOV 49°, looking from the following world positions. Local QA only, with a flat +4.95 m plaza and a simple 34 m tram for scale. Run `PYTHONPATH=. .venv/bin/python .local/zoo/render.py` in the originating workspace. Six material batches including the planted roof, 66,038 model triangles before shadow passes. Both directions exercised over 20 and 60 equal time steps with a night ramp, 164 frames total. These are simulation samples, not measured frame rates or an integrated line 12 test.

| Capture | Eye | Target |
| --- | --- | --- |
| plaza | 2011,6.7,-795 | 2053,8.35,-772 |
| door | 2056,6.6,-786 | 2041,7.85,-772 |
| east | 2101,7.1,-802 | 2064,7.9,-778 |
| aerial | 2002,45,-846 | 2050,6,-777 |
| night | 2062,6.85,-795 | 2044,8,-771 |
| back | 2011,7,-747 | 2025,8,-764 |

The second pass closed the wedge under the west shingles and corrected the ridge seam. The glass still has a fixed stylized treeline reflection that repeats at pane groups. The interior suggests shop fittings and a ticket counter. The rotating gate, door motion, detailed rear service fittings and exact bird-safe glass pattern are omitted. The rear roof floats over the flat QA plane until the actual hillside meets it. Check this join and threshold elevations in the compiled city.
