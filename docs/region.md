# Regional samples for line 15 and the Helsinki rail corridor

Acquired 2026-12-13 UTC. The 58 anonymous HTTPS WFS requests returned 94,258,527 decoded bytes without payment or registration. See [the snapshot](../sources/region/snapshot.tsv) for exact request URLs, times, SHA-256 hashes and normalized counts. These are sample windows, with gaps between them. They do not cover the whole route.

Run from the root with requests, pyproj and Shapely 2.

```sh
.venv/bin/python -B sources/region/fetch.py
.venv/bin/python -B sources/region/normalize.py
.venv/bin/python -B sources/region/check.py
```

The cache is under `.local/sources/region/`. Keep raw files and their metadata together for replay. To refresh, move the cache aside. Live services change. The normalizer verifies the raw SHA-256 and URL and fetches missing files. The offline check verifies the current manifest and index, ID consistency, bounds, ring closure and a second coordinate representation for structure points. On this snapshot it found 5,143 distinct IDs. All 167 retained structure points agreed with their own integer EPSG:3067 fields transformed to EPSG:3879 within 0.001 m. This checks axis order and conversion, not survey accuracy. No response reached the requested 5,000-feature limit. There is no paging or guarantee against smaller server limits.

## Sample windows and normalized object counts

Metres in EPSG:3879, easting then northing. Each row counts its own window, so shared features can occur twice. Espoo columns count buildings, individual vegetation objects and road objects, respectively. HSY columns count register buildings, paved surfaces and vegetation over 20 m. Väylä columns count bridges, tunnels, tracks and passenger platforms. A dash means unqueried.

|Window|SW to NE|Espoo|HSY|Väylä|
|---|---|---|---|---|
|aalto|25490100 6674450 – 25490700 6675050|44 / 62 / 614|42 / 4 / 79|1 / 0 / 0 / 0|
|maari|25489400 6675100 – 25490300 6675850|6 / 6 / 34|6 / 3 / 41|0 / 0 / 0 / 0|
|laajalahti|25489000 6675100 – 25489400 6676100|183 / 9 / 108|180 / 4 / 116|4 / 0 / 0 / 0|
|approach|25488800 6674500 – 25490099 6675100|127 / 520 / 391|120 / 6 / 120|3 / 0 / 0 / 0|
|sello|25489100 6678100 – 25489900 6678800|154 / 519 / 1220|152 / 6 / 15|19 / 0 / 6 / 3|
|pasila|25495600 6675600 – 25496900 6677100|—|—|99 / 5 / 62 / 7|
|central|25496000 6673000 – 25497400 6675600|—|—|35 / 1 / 79 / 10|

## Formats and interpretation

[Espoo WFS](https://kartat.espoo.fi/teklaogcweb/wfs.ashx?service=WFS&request=GetCapabilities) returns CityGML objects inside WFS 1.0 GML. Use four numbers for BBOX and separate srsName. Appending EPSG:3879 to BBOX gave empty collections. [City model](https://www.espoo.fi/fi/rajapintapalvelut) and [municipal CRS](https://www.espoo.fi/fi/paikkatiedon-ja-karttojen-tuotekuvaukset) support GK25 and N2000 metres. In normalized/*.xyz.json each object contains parts with exterior then interior XYZ rings or a single point. Open rings are closed by repeating the first vertex. These preserve vertical walls, roof facets, road triangles and vegetation positions. Keep coordinates double precision until subtracting a local origin. Vegetation Z is a point elevation. Do not infer crown dimensions. Some buildings in building_lod2 contain lod1Solid. Textures, appearance, terrain intersection curves and solid topology remain outside the normalized format. Object bounds are tested for overlap, without clipping. The municipality supplies no enclosing feature ID in these responses. IDs use layer, available rakennustunnus and a hash of ordered geometry including any face IDs. Geometry edits or reordering can change these IDs. Street tunnus alone repeats.

[HSY WFS](https://kartta.hsy.fi/geoserver/wfs?service=WFS&request=GetCapabilities) and [Väylä WFS](https://avoinapi.vaylapilvi.fi/vaylatiedot/ows?service=WFS&request=GetCapabilities) accept BBOX with the EPSG suffix. Projected *.geojson retains complete intersecting shapes after validity repair and removes unverified Z including zero track elevations. IDs use oid, kohde_id or vtj_prt with WFS ID fallback. Deduplicate by ID across windows. Large land-cover polygons can reach well beyond the window.

HSY's pks_rakennukset_paivittyva has poimintapvm 20240419 across the Aalto sample despite the live layer name. Of 42 features, 24 have julkisivu_s Tiili. That indicates brick without colour. Otakaari 1 (103399529N) says Betoni. Verify campus materials independently before applying an override. Compare vtj_prt with rakennustunnus and check spatial overlap before joining. The two maanpeite layers are 2024 classifications, not lane edges or individual trees.

The structure registry gives points for both silta and tunneli. Examples include Leppävaaran ylikulkusilta, Kumpulan ratatunneli and Kaisantunneli. The Maari vicinity includes Laajalahden silta and Sakkolan alikulkukäytävä records but no confirmed tram tunnel portals. Espoo's model explicitly excludes engineered bridges and tunnels. Locationtracks and passenger_platform describe national rail infrastructure. No deck profiles, vertical ordering, tram alignment or usable clearances were established.

## Rights and remaining sources

The following open datasets allow reuse and redistribution, including commercial modifications, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain source links, credit, licence link, download date and change notes for selection, coordinate handling, validity repairs, ring closure and format conversion.

- City of Espoo via HRI, [Espoon 3D-kaupunkimalli](https://hri.fi/data/fi/dataset/espoon-3d-kaupunkimalli).
- Helsinki Region Environmental Services HSY and contributing municipalities via HRI, [buildings](https://hri.fi/data/fi/dataset/paakaupunkiseudun-rakennukset) and [land cover](https://hri.fi/data/fi/dataset/paakaupunkiseudun-maanpeiteaineisto).
- Väylävirasto, Taitorakenteet and Ratatiedot, WFS download 2026-12-13, [attribution terms](https://vayla.fi/vaylista/aineistot/avoindata/kayttoehdot).

Optional [National Land Survey of Finland 0.5 points/m² lidar](https://www.maanmittauslaitos.fi/en/maps-and-spatial-data/datasets-and-interfaces/product-descriptions/laser-scanning-data-05-p) is open CC BY 4.0, LAZ in ETRS-TM35FIN / N2000. Transform XY from EPSG:3067 and preserve N2000 Z if acquired. The [file API](https://www.maanmittauslaitos.fi/paikkatiedon-tiedostopalvelu) returned HTTP 401 at https://avoin-paikkatieto.maanmittauslaitos.fi/tiedostopalvelu/ogcproc/v1/processes without a key. No credentials, orders or paid dense data were used. No lidar files, flight dates or local sheet availability were verified.
