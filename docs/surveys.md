# Survey downloads

Use this when you download, refresh or check the data the city is built from. Each section covers one acquisition script: what it fetches, how to run it, the formats and the credit it needs. The licence and hash overview is in [sources](sources.md), and the build steps are in [rebuilding](rebuilding.md).

Dated counts and hashes describe the snapshot they were measured on. A live download can differ. Downloads stay in `.local/sources`, outside Git.

| Section | Acquired by |
| --- | --- |
| [Ground and public infrastructure](#ground-and-public-infrastructure) | `compiler/sources/acquire.py`, `compiler/sources/osm`, `compiler/sources/rails` |
| [Line 12 municipal data](#line-12-municipal-data) | `compiler/sources/helsinki` |
| [HSL timetable](#hsl-timetable) | `compiler/sources/hsl` |
| [Regional samples](#regional-samples) | `compiler/sources/region` |
| [North: lines 11 and 13](#north-lines-11-and-13) | `compiler/sources/north` |
| [Etelä: southern centre](#etelä-southern-centre) | `compiler/sources/etela` |
| [Kaari: the default central network](#kaari-the-default-central-network) | `compiler/sources/kaari` |
| [Line 15 and the Metro corridor](#line-15-and-the-metro-corridor) | `compiler/sources/extent` |
| [Orthophotos](#orthophotos) | `compiler/sources/aerial` |
| [Textured buildings](#textured-buildings) | `compiler/sources/textured` |
| [Building colours](#building-colours) | `compiler/sources/colours` |
| [Mapped greenery](#mapped-greenery) | the OSM extract, in `compiler/landcover.py` |
| [SpåraKOFF circuit](#spårakoff-circuit) | `compiler/sources/pubirata` |

## Shared input hashes

Evidence pages refer to these inputs instead of repeating them. Paths are under `.local/sources`.

| Input | SHA-256 |
| --- | --- |
| `osm/Helsinki.osm.pbf`, BBBike snapshot of 12 December 2026 | `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09` |
| `rails/routes.json` | `8f9ed4f6c2ff77c900baa1cb97093737a78149b469592a23dafaaa72c625cbbe` |
| `rails/tracks.geojson` | `dbf8a30525a22290e990a78c383da09da74a1b939308f62e5ac14c27cacfd48a` |
| `etela/helsinki/manifest.json` | `b974530564078c1c37663a6507cf3fb62bc4da6d8d15c0cda9e0c607265fc3fe` |
| `etela/osm/manifest.json` | `0d792124ce10fb39310bf9cabc50020f40197356e04c95e5ae17eac3169afad7` |
| `etela/helsinki/normalized/buildings.geojson` | `1326c4c50564577173641e10afaad533c379391e284960cb20a5276d98d495ae` |
| `etela/helsinki/normalized/buildings_lod2.npz` | `ebb5a7c058da8e7e87e312a2627dccdee18aeea88206b59515dbf529c7025ce5` |
| `etela/helsinki/normalized/streets.geojson` | `a8321f913ec6cdc9ddedf11d21ae9e706984f1ffa208a3370b3e49b71e56c1a4` |
| `etela/helsinki/raw/terrain.tif` | `bd38becfac00f7e9c9ddb2318e0cf4f594d057bd9bd4d156a34729506ba4a0ac` |
| `etela/osm/features.jsonl` | `7e659b9690171e95bff70142613b0d07c346f070084952ae5b715d82393ec888` |
| `kaari/helsinki/normalized/buildings.geojson` | `77334edb8c6cd44a86c6d95048b328a16204ec3caac0746e659aa075fc994471` |
| `kaari/osm/features.jsonl` | `939109309d010d8e8620cba2bdd2d761f7443e1d41048086f7c0be2a11c354c2` |
| `hsl/hsl.zip`, feed of 12 December 2026 | `e725e9436bfc63df5a8569547e3b11f1f9e74d56e30d052440d10a847cf14ac7` |
| `etela/helsinki/normalized/water.geojson` | `add7cbbbd18ab956da679e1a131b1083558d9cfd41f76004388554b86ecb8170` |
| `kaari/helsinki/normalized/buildings_lod2.npz` | `433f8b581347766cb8fd5c1b7762a6b71a5d77fe39148953f5b17b101b7d3e81` |
| `north/osm/features.jsonl` | `4c73bfb8dee37650ed2b30a6abda07d8c868b70f7970e26864666b60c85b7639` |
| `north/helsinki/normalized/streets.geojson` | `4026571b8ddf6caef40017bc1582edc804f44b084ba8873552a608122b3347b1` |
| `north/helsinki/raw/terrain.tif` | `435f803bf361a3e695fa83e7e7de3982ee1618fc194f1d1083b541ac44bfacca` |
| `north/helsinki/normalized/water.geojson` | `fa6a9eb4675478941101d7983a80a04f8ef2219eee51e1e2e911111539edc7b9` |
| `kaari/helsinki/normalized/streets.geojson` | `9bd18a207dc86bbbe1efaabc158a86e992dd912d036799b4f8c7f0ca418a98f8` |
| `helsinki/normalized/buildings.geojson` | `e8e1b92c761084468f1853d2ec195e0387d036aa2a12097d1be2084566f46ffb` |
| `helsinki/normalized/buildings_lod2.npz` | `19a27465a4577070a9e63a39806dcdfce858bb74ac044bb42b291ccefd41a096` |
| `kaari/helsinki/normalized/streets.geojson` (later extract) | `f4325581e4c508dfd3dc70ccf849e62d84c74996bdbc7658bb94a43270acffe5` |
| `osm/features.jsonl` (fresh extract with crossing tags) | `7aa8b87a5f2ad0f1a826be9d2d1190907963b48e2d4c7718360b3c5c16251622` |
| `nls/2m/L4133A.tif` | `ddda565fb4da6173508a642143bef90ea192c63fcf087079a29ae1bde9b7e8f0` |
| `nls/2m/L4133B.tif` | `042089c8aa358ad2ebd7f91b196d18276dd7872ae1e66ea2c62d82db71428dc6` |
| `nls/2m/L4133D.tif` | `424bdd92fb16cd0745b5b6234616ad427d2d26d6979968365668ebd615d2a6a4` |
| Helsinki LoD2 tile 15/18653/9484 | `48bbb77653e8da9538be1c6a6e03a1915a8fb300ab122d3fd2eea4884fdbdbe7` |

## Ground and public infrastructure

Run `.venv/bin/python compiler/sources/acquire.py` and `.venv/bin/python compiler/sources/osm/extract.py` first. The [rail matcher](rails.md) consumes the same PBF. Add `--bridges` for the separately catalogued [engineering references](bridges.md). Use `--verify` to re-hash cached downloads offline. A local `.local/sources/ground.json` records file sizes, source URLs, dates and SHA-256 values. The PBF and the 2 m archive are rolling services. Retain the complete cache for reproducibility.

- [BBBike Helsinki](https://download.bbbike.org/osm/bbbike/Helsinki/) supplies [OpenStreetMap](https://www.openstreetmap.org/copyright) in WGS 84, longitude then latitude. Snapshot modified 12 Dec 2026 16:28 UTC. PBF SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`. The PBF filter projects coordinates to EPSG:3879 and retains individual way and node IDs. The 8.7 by 4.2 km inspection window yielded 65,482 tagged ways and 30,397 nodes. Completeness, level tags and offsets vary. Relations and ways crossing without any vertex inside the window are excluded from this supplementary layer. The rail graph processes the wider region separately.
- Credit © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep OSM inputs and any derived databases identifiable. Distributing adapted databases or using them publicly to generate a produced work can require offering the adapted database or alteration files under ODbL. Review the [OSMF guidance](https://osmfoundation.org/wiki/Licence/Community_Guidelines) and publish the necessary offers and attribution before distributing generated city bundles. The local build has no distribution step.
- [National Land Survey of Finland](https://www.maanmittauslaitos.fi/kartat-ja-paikkatieto/aineistot-ja-rajapinnat/tuotekuvaukset/korkeusmalli-2-m) through [CSC Paituli](https://paituli.csc.fi/download?data_id=mml_korkeusmalli_2m_all_tif_euref), ground elevation models in ETRS-TM35FIN EPSG:3067 and N2000 metres. The 2 m model uses the L4133 A–H set. Laser-derived class I is about 0.3 m vertically, class II about 0.3–1 m. No per-pixel claim of survey class is implied. L4133D has a 9 Feb 2025 modification date. L4131–4 form a wider [10 m model](https://www.maanmittauslaitos.fi/kartat-ja-paikkatieto/aineistot-ja-rajapinnat/tuotekuvaukset/korkeusmalli-10-m) from 2019, approximately 1.4 m vertical accuracy. Credit Maanmittauslaitos, Korkeusmalli 2 m and 10 m, accessed 13 December 2026 via Paituli, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Reprojected and conditioned for simulation.
- Use the municipal [1 m model](#line-12-municipal-data) for local detail. Neither survey represents today's whole route. A clear example is the newly reclaimed ground around Mieritzinranta. The municipal sea polygon and [design levels on the west](https://www.hel.fi/static/hkr/nahtavilla/020517/mieritzinranta1.pdf) and [east approaches](https://www.hel.fi/static/hkr/nahtavilla/020517/mieritzinranta2.pdf) supersede outdated seabed elevations. Treat intermediate heights as modelled estimates. Plan documents are visual references only. Verify permission independently before redistributing any of them.

## Line 12 municipal data

Downloaded 2026-12-13 UTC. The WFS records sampled report a 2026-12-10 service update. Dates of survey, construction, publication and download differ. The cache uses about 349 MiB, including the decoder. No API credentials are required.

### Rebuild from the repository root

Install the [project requirements](rebuilding.md#individual-steps), including DracoPy 2.2.0. The normalizer downloads missing inputs, including the 3D hierarchy.

```sh
.venv/bin/python -B compiler/sources/helsinki/normalize.py
shasum -a 256 .local/sources/helsinki/manifest.json
```

Subsequent runs verify and reuse raw bytes. To refresh, move the entire raw directory aside first. These are live services, so preserve the raw directory to reproduce this snapshot. No HSL or game files are required.

All paths below are relative to `.local/sources/helsinki/`. The request window is **25495900, 6672000 to 25504200, 6675800** in ETRS-GK25FIN, EPSG:3879, easting then northing in metres. Both HSL line 12 shapes from the 2026-12-12 feed fit with at least 847 m to the nearest edge. This covers Rautatientori, Kaisaniemi, Hakaniemi, Merihaka, Nihti, Korkeasaari, Kruunuvuorenranta and Yliskylä. A rectangular extract retains island and skyline context.

### Integration

Read `normalized/*.geojson` as projected FeatureCollections. The legacy crs member is deliberate. Do not feed coordinates to an RFC 7946 longitude/latitude reader. WFS 2.0 GeoServer short-form EPSG:3879 BBOX and output use XY. Features intersect the window, with complete shapes except for water clipped to the window. Invalid surfaces are repaired and tree placeholder Z values removed. Polygon and MultiPolygon holes matter.

Feature.id combines the WFS type and original source key. Properties include source_id (building and tree id, street osan_id, sea tietopalvelu_id) and wfs_id (original service identifier). They are stable on replay. The service may reassign IDs across releases, especially derived sea polygons. Preserve nulls for missing attributes.

| File in normalized | Count | Attributes and interpretation |
|---|---:|---|
| buildings.geojson | 9,414 | tyyppi, katunimi_suomi, osoitenumero, ratu, vtj_prt, ratu_vastaavuus_koodi, ratu_laatu_koodi, c_kayttark, c_rakennusluokka, i_raktilav (m³), year from c_valmpvm, floors from i_kerrlkm, facade from c_julkisivu, material from c_rakeaine. Both material codes remain available. |
| trees.geojson | 13,888 | Point. tunnus, kadunnimi, puistonnimi, paatyyppi, suomenknimi, suku, laji, kokoluokka (size class string), istutusvuosi. Municipal streets and parks only. Forest and private trees are largely absent. Size class is not canopy width. |
| streets.geojson | 47,198 | paatyyppi, alatyyppi, materiaali, aluetieto, alueen_nimi, alueen_kayttotarkoitus, osan_leveys, muutos_vuosi. Municipal maintenance polygons may overlap. Filter paatyyppi for Ajorata or Kevyt liikenne. Subtypes include Jalankulkualue, Erotettu jalkakäytävä, Erotettu pyörätie and Puistokäytävät. Also contains landscaping, kerbs, islands and equipment. Use geometry for width. |
| water.geojson | 3 | tyyppi. Sea area formed from base-map linework. Island holes define shorelines. Window edges are artificial. Excludes an exhaustive inland hydrography inventory. |

Within 300 m of HSL shape 12-0 the snapshot has 1,122 buildings (752 measured heights), 1,506 trees, 7,186 YLRE polygons and one sea feature. New construction may precede the municipal registers.

#### Buildings and roofs

The city’s [Helsinki 3D description](https://www.hel.fi/en/decision-making/information-on-helsinki/maps-and-geospatial-data/helsinki-3d) and [Finnish HRI listing](https://hri.fi/data/fi/dataset/helsingin-3d-kaupunkimalli) describe the semantic CityGML model. The [CityDB WFS](https://kartta.hel.fi/3d/citydb-wfs/wfs?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities) returned an overload exception on GetFeature. Instead this cache uses Helsinki's public [Rakennukset_LOD2 tileset](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/tileset.json) from [the city viewer](https://kartta.hel.fi/3d/). This is an untextured 3D Tiles representation, without original CityGML surface labels. The REPLACE tree is sampled at tile level 15 (99 GLBs). This level preserves individual building geometry but may simplify or omit fine detail.

The join requires one model per positive RATU, one-to-one registry correspondence, compatible VTJ-PRT when present, and bounding rectangle intersection over union of at least 0.75. Of 9,414 buildings, 5,990 have year, 6,102 floors, 4,501 facade and 6,079 structural material. There are 5,669 linked meshes and 5,661 height_m values marked measured by the source (lowest ground point to top of construction). gml_id identifies the city model. base_z and roof_z are minimum and maximum mesh elevations in metres. In 229 cases the mesh span differs from height_m by over 2 m. Use actual triangle Z for mesh rendering and height_m for approximate extrusion. Unmatched records have nulls and mesh_count zero.

```python
import numpy as np
mesh = np.load('.local/sources/helsinki/normalized/buildings_lod2.npz')
triangles = mesh['triangles']  # 354543 x 3 vertices x 3 coordinates
origin = mesh['origin']  # float64 [25500000, 6674000, 0]
# p is one building's properties
if p['mesh_count']:
    i = p['mesh_start']
    xyz = triangles[i:i+p['mesh_count']].astype('float64') + origin
```

The triangle soup includes roofs, walls and bases. Preserve local float32 offsets or subtract the scene origin in float64 before sending to a GPU. The decoder applies glTF Y-up conversion and accumulated tile translations, then converts geocentric XYZ to GK25. The model uses N2000 per the city. The tile conversion yields the city's numerical elevations directly, consistent with tile bounds and local terrain. Do not add a geoid offset. Against 755 nearby centroid DEM samples, median mesh minimum minus terrain is −1.05 m. Sloping ground, changes since 2021 and model outliers make these unsuitable as interchangeable survey points.

#### Terrain

Read **raw/terrain.tif** directly with rasterio. This [Helsinki laser terrain model](https://hri.fi/data/fi/dataset/helsingin-korkeusmalli) is N2000 metres. The [WCS](https://kartta.hel.fi/ws/geoserver/avoindata/wcs?service=WCS&request=GetCapabilities) advertises Korkeusmalli_2021_1m despite the catalogue describing 50 cm. The actual WCS 1.0.0 GeoTIFF is north-up 8300 × 3800, 1 m pixels, float32, nodata −32767. All pixels were valid with values −4.415 to 45.672 m. Pixel centre at column c, row r is (25495900.5 + c, 6675799.5 − r). Use the sea polygon for water. The 2021 terrain predates parts of the development and bridges.

### Sources and credit

Credit **City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D, via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**. Include linked sources, download date and changes (selection, clipping, repair, attribute translation, mesh conversion and joins) when sharing. See [municipal open geodata terms](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/avoimet-paikkatiedot).

The [official WFS](https://kartta.hel.fi/ws/geoserver/avoindata/wfs?service=WFS&version=2.0.0&request=GetCapabilities) exposes these avoindata layers.

- [Rakennukset_alue_rekisteritiedot](https://hri.fi/data/fi/dataset/helsingin-rakennukset) and [material code definitions](https://kartta.hel.fi/avoindata/dokumentit/2017-01-10_Rakennusaineisto_avoindata_koodistot.pdf)
- [Puurekisteri_piste](https://hri.fi/data/fi/dataset/helsingin-kaupungin-puurekisteri)
- [YLRE_Katu_ja_viherosat_kaikki_alue](https://hri.fi/data/fi/dataset/helsingin-kaupungin-yleisten-alueiden-rekisteri)
- [Merialue_kantakartasta](https://kartta.hel.fi/paikkatietohakemisto/metadata/?id=430)

The cache manifest.json lists all 210 input URLs, UTC download times, sizes and SHA-256 values plus five output hashes. Each input has a matching .json sidecar. Snapshot manifest SHA-256 is `2892787ff769f9d5ed575d4fd884129ca960a5854f5f47c9aa30c1bdd4665a87`.

## HSL timetable

### Source and rights

[HSL open data (Finnish)](https://www.hsl.fi/hsl/avoin-data) publishes the
[daily GTFS ZIP](https://infopalvelut.storage.hsldev.com/gtfs/hsl.zip).
Credit the source and release date and indicate modifications. Suggested credit
for this snapshot is **© HSL 2026-12-12, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**.
RATIKKA selected tram services, projected and cleaned shapes, matched platforms
and expanded the timetable. Keep the source and licence links with redistributed
data. This extraction uses only the GTFS archive. No journey planner map data,
reference assets, logos or live vehicle positions are included.

Downloaded 2026-12-13 18:21 UTC, 92,122,659 bytes. Feed version
`2026-12-12 07:31:10` covers 2026-12-11 through 2027-02-08.
SHA-256 hashes for the local snapshot follow.

| File | SHA-256 |
| --- | --- |
| hsl.zip | e725e9436bfc63df5a8569547e3b11f1f9e74d56e30d052440d10a847cf14ac7 |
| lines.json | 76cf9494f450607999d58ab7179ab77e4e6e96307dbbc54eb47dd1c1296c3fb2 |
| schedule.json | c2f3aba423341eb1086383c79cf1133fdac77d74209d30f203f61ad86d02c2b7 |

### Run from the repository root

Use Python 3.11+ with numpy, pyproj and requests. Files stay under
`.local/sources/hsl/`. The converter downloads on cache miss. Use `--refresh`
to replace the archive with HSL's latest release. Without `--week` it selects
the first complete Monday–Sunday week. Rebuilding this specific week requires
an archive covering it. The live link rolls forward.

```sh
.venv/bin/python compiler/sources/hsl/convert.py --week 2026-12-14
.venv/bin/python -B -m unittest discover -s compiler/sources/hsl
shasum -a 256 .local/sources/hsl/{hsl.zip,lines.json,schedule.json}
```

The integration test runs when schedule.json exists. Its network and terminal
expectations describe this snapshot and may need revision after service changes.
The streaming reader assumes HSL's trip_id-first, one-record-per-line stop_times.

### Interface

Both UTF-8 JSON files include `source`, archive `sha256`, GTFS `feed` metadata,
`week` (Monday ISO date) and `timezone` (Europe/Helsinki).

* `lines.json` has `crs` and `routes`. Keys are `<line>-<direction_id>`.
  For each scheduled tram route (types 0 and 900) and direction, take the
  most frequent combination of shape and ordered platform IDs, counting
  actual service dates. Ties prefer more stops then lexical order. There
  are 53 representatives, including both directions of 1–13 and 15.
  Lettered services include short turns and depot trips. Some run only one way.
* Each route carries string `line`, `route_id`, `shape_id`, integer `direction`,
  sample `headsign` and `headsign_sv`, `color` (null, HSL supplies no route_color),
  `spikes_removed`, `length` in metres, `points` and ordered `stops`.
  Points are [easting, northing] in EPSG:3879 metres, including the zone prefix.
* Stops contain GTFS `id`, public `code`, `platform` (empty if absent), Finnish
  `name`, Swedish `name_sv`, projected platform `x` and `y`, distance `s` along
  points and lateral or endpoint error `offset`, all distances in metres.
  Interpolate points at s for the vehicle. Platforms can lie beside the track.
  Translations use GTFS field values. Eteläranta, Vihdintie and Kalevankatu use
  matching street translations from stop_desc where stop_name lacks Swedish.
* `schedule.json.routes[key]` is a chronological list of runs. Each has
  `date` (ISO service day), `trip_id`, `arrivals` and `departures` in integer
  seconds from local service midnight, indexed like the matching stops.
  Apply calendar_dates additions/removals to calendar before expanding.
  Times can exceed 24 hours. The week of 14–20 December 2026 has 21,085 runs
  from 03:57 to 29:47 across service days. Intermediate times may be estimates.
  Identify runs by date and trip_id together.
* Resolve geometry in `lines.json.routes` or, for 86 additional patterns
  suffixed `~1`, `~2`, etc., in `schedule.json.variants` with the same schema.
  Preserve these suffixes when matching stops. Pattern ranks can change by week.

### Line 12 and geometry checks

[HSL's Finnish FAQ](https://www.hsl.fi/hsl/kruunusillat/kysymyksia-ja-vastauksia)
dates the opening of 11 and 12 to 7 November 2026.
[HSL's Kruunusillat page](https://www.hsl.fi/kruunusillat) describes initial
service to Rautatientori during the 2027 metro works and a later move to
Hakaniemi when Kaivokatu and Kaisaniemenkatu works begin. Refresh the feed
before assuming future termini. The current archive contains both directions.

| Key | From → to | Shape | Metres | Stops | Runs |
| --- | --- | --- | ---: | ---: | ---: |
| 12-0 | Rautatientori → Yliskylän keskusta | 1012_20261102_1 | 7596.237 | 13 | 823 |
| 12-1 | Yliskylän keskusta → Rautatientori | 1012_20261102_2 | 7554.327 | 12 | 868 |
| 12-0~1 | Päärautatieasema → Yliskylän keskusta | 1012 6_20261102_1 | 7780.276 | 13 | 45 |

Outbound headsign is Laajasalo (Degerö). Only outbound serves Kaisaniemenkatu.
Both directions traverse Hakaniemi, Nihti, Korkeasaari and Kruunuvuori in
opposite order. The outbound Rautatientori platform lies 23.089 m from the
shape start. Neither direction needed spike removal. The longest segments
are 389 m outbound and 299 m inbound. Sparse vertices on straights are normal.

Sort vertices by sequence, omit adjacent duplicates and drop the first apex
of short (<30 m) backward steps between two forward segments. This removes
three reversals on 15-1 (about 9, 0.2 and 27 m) and one each on 2-0, 7-1,
4H-0, 10H-0 and H-1. Retain the source ZIP for exact original vertices.
Match stops jointly by minimum squared offset among strictly increasing
projections within 30 m of each stop's best error. All 139 patterns had
ordered matches under 30 m, no zero-length steps, no step over 500 m and no
remaining heading change over 93°. Opposing numeric routes' corresponding
ends are within 104 m. Paths can differ substantially at loops and one-way
streets (up to 309 m between line 2 shapes by discrete Hausdorff distance).
These checks cover GTFS continuity and direction only. They do not establish
physical rail alignment, switches, driving clearance or real-time operation.

## Regional samples

Acquired 2026-12-13 UTC. The 58 anonymous HTTPS WFS requests returned 94,258,527 decoded bytes without payment or registration. See [the snapshot](../compiler/sources/region/snapshot.tsv) for exact request URLs, times, SHA-256 hashes and normalized counts. These are sample windows, with gaps between them. They do not cover the whole route.

Run from the root with requests, pyproj and Shapely 2.

```sh
.venv/bin/python -B compiler/sources/region/fetch.py
.venv/bin/python -B compiler/sources/region/normalize.py
.venv/bin/python -B compiler/sources/region/check.py
```

The cache is under `.local/sources/region/`. Keep raw files and their metadata together for replay. To refresh, move the cache aside. Live services change. The normalizer verifies the raw SHA-256 and URL and fetches missing files. The offline check verifies the current manifest and index, ID consistency, bounds, ring closure and a second coordinate representation for structure points. On this snapshot it found 5,143 distinct IDs. All 167 retained structure points agreed with their own integer EPSG:3067 fields transformed to EPSG:3879 within 0.001 m. This checks axis order and conversion, not survey accuracy. No response reached the requested 5,000-feature limit. There is no paging or guarantee against smaller server limits.

### Sample windows and normalized object counts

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

### Formats and interpretation

[Espoo WFS](https://kartat.espoo.fi/teklaogcweb/wfs.ashx?service=WFS&request=GetCapabilities) returns CityGML objects inside WFS 1.0 GML. Use four numbers for BBOX and separate srsName. Appending EPSG:3879 to BBOX gave empty collections. [City model](https://www.espoo.fi/fi/rajapintapalvelut) and [municipal CRS](https://www.espoo.fi/fi/paikkatiedon-ja-karttojen-tuotekuvaukset) support GK25 and N2000 metres. In normalized/*.xyz.json each object contains parts with exterior then interior XYZ rings or a single point. Open rings are closed by repeating the first vertex. These preserve vertical walls, roof facets, road triangles and vegetation positions. Keep coordinates double precision until subtracting a local origin. Vegetation Z is a point elevation. Do not infer crown dimensions. Some buildings in building_lod2 contain lod1Solid. Textures, appearance, terrain intersection curves and solid topology remain outside the normalized format. Object bounds are tested for overlap, without clipping. The municipality supplies no enclosing feature ID in these responses. IDs use layer, available rakennustunnus and a hash of ordered geometry including any face IDs. Geometry edits or reordering can change these IDs. Street tunnus alone repeats.

[HSY WFS](https://kartta.hsy.fi/geoserver/wfs?service=WFS&request=GetCapabilities) and [Väylä WFS](https://avoinapi.vaylapilvi.fi/vaylatiedot/ows?service=WFS&request=GetCapabilities) accept BBOX with the EPSG suffix. Projected *.geojson retains complete intersecting shapes after validity repair and removes unverified Z including zero track elevations. IDs use oid, kohde_id or vtj_prt with WFS ID fallback. Deduplicate by ID across windows. Large land-cover polygons can reach well beyond the window.

HSY's pks_rakennukset_paivittyva has poimintapvm 20240419 across the Aalto sample despite the live layer name. Of 42 features, 24 have julkisivu_s Tiili. That indicates brick without colour. Otakaari 1 (103399529N) says Betoni. Verify campus materials independently before applying an override. Compare vtj_prt with rakennustunnus and check spatial overlap before joining. The two maanpeite layers are 2024 classifications, not lane edges or individual trees.

The structure registry gives points for both silta and tunneli. Examples include Leppävaaran ylikulkusilta, Kumpulan ratatunneli and Kaisantunneli. The Maari vicinity includes Laajalahden silta and Sakkolan alikulkukäytävä records but no confirmed tram tunnel portals. Espoo's model explicitly excludes engineered bridges and tunnels. Locationtracks and passenger_platform describe national rail infrastructure. No deck profiles, vertical ordering, tram alignment or usable clearances were established.

### Rights and remaining sources

The following open datasets allow reuse and redistribution, including commercial modifications, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain source links, credit, licence link, download date and change notes for selection, coordinate handling, validity repairs, ring closure and format conversion.

- City of Espoo via HRI, [Espoon 3D-kaupunkimalli](https://hri.fi/data/fi/dataset/espoon-3d-kaupunkimalli).
- Helsinki Region Environmental Services HSY and contributing municipalities via HRI, [buildings](https://hri.fi/data/fi/dataset/paakaupunkiseudun-rakennukset) and [land cover](https://hri.fi/data/fi/dataset/paakaupunkiseudun-maanpeiteaineisto).
- Väylävirasto, Taitorakenteet and Ratatiedot, WFS download 2026-12-13, [attribution terms](https://vayla.fi/vaylista/aineistot/avoindata/kayttoehdot).

Optional [National Land Survey of Finland 0.5 points/m² lidar](https://www.maanmittauslaitos.fi/en/maps-and-spatial-data/datasets-and-interfaces/product-descriptions/laser-scanning-data-05-p) is open CC BY 4.0, LAZ in ETRS-TM35FIN / N2000. Transform XY from EPSG:3067 and preserve N2000 Z if acquired. The [file API](https://www.maanmittauslaitos.fi/paikkatiedon-tiedostopalvelu) returned HTTP 401 at https://avoin-paikkatieto.maanmittauslaitos.fi/tiedostopalvelu/ogcproc/v1/processes without a key. No credentials, orders or paid dense data were used. No lidar files, flight dates or local sheet availability were verified.

## North: lines 11 and 13

The 14 December 2026 survey used `777831f`. The [build](rebuilding.md) selects North for `RATIKKA_LINES=12,13` and `RATIKKA_LINES=12,13,11`. Acceptance covers both directions of both lines, preservation of earlier records and valid 1 m terrain throughout the requested city.

### Reproduce from the project root

Use the existing [municipal cache and DracoPy installation](#line-12-municipal-data), [ground inventory and OSM extract](#ground-and-public-infrastructure) and [matched routes](rails.md). Keep the original raw bytes, sidecars and manifests. The live services can change.

```sh
nice -n 15 .venv/bin/python -B compiler/sources/north/build.py all
nice -n 15 .venv/bin/python -B compiler/sources/north/build.py audit
```

The independent stages are `municipal`, `osm` and `audit`. Each runs from the project root. Use normal Python assertions. The CLI writes under `.local/sources/north/`. Keep its manifests and audit.json alongside the cache. The compiler selects the tile bounds from the line profile. `RATIKKA_GEODATA` overrides the survey directory only. Leave HSL, MML, rails and other sources on their existing paths.

- `helsinki/normalized/` contains buildings.geojson, buildings_lod2.npz, streets.geojson, trees.geojson and water.geojson. The street layer includes maintenance areas and ground labels.
- `helsinki/raw/terrain.tif` is 9,200 × 5,200 float32 N2000 metres. No missing pixels. EPSG:3879 E,N bounds are (25495000, 6672000, 25504200, 6677200).
- `osm/features.jsonl` covers the extractor window (25494800, 6671800, 25504400, 6677400) using the existing Helsinki PBF. It retains footway, cycleway, indoor and access for crossing analysis. The original geographic envelope and way vertex filter still apply.

### Snapshot and checks

Two WFS and WCS strips cover the north above N 6675800 and west below it to E 25495900. The third concurrent request stream traverses the LoD2 hierarchy. Cached inputs are checked by SHA-256. Full WFS geometries are deduplicated by source key before normalization. Conflicting geometry or properties stop the build. Raster strips use integer windows without interpolation. Both WCS downloads succeeded.

The union contains 13,990 buildings, 24,719 trees, 73,765 maintenance areas and 5 water features. Each prior serialized building, tree and maintenance record survives byte for byte, although new records can appear between old ones. One prior water shape extends to the new clip boundary. Its overlap with the old window agrees within 0.0001 m². Terrain pixels in the original window and the prefix of the triangle array compare exactly. Complete files have new hashes.

Of 149 LoD2 references, two use the empty scene and one tile (15/18660/9479) contains two models without RATU. Neither can be joined safely. The other 146 references yielded 7,877 matched meshes and 496,689 triangles. OSM contains 46,127 nodes and 94,597 ways. All 95,879 previous records retain their IDs, coordinates and original tags.

| Matched route | Valid DEM samples | Maximum distance to OSM rail (m) | Within 5 m of municipal areas |
|---|---:|---:|---:|
| 11-0 | 11,257 | 0.20 | 10,343 |
| 11-1 | 11,437 | 0.16 | 10,316 |
| 13-0 | 7,051 | 0.22 | 7,051 |
| 13-1 | 7,075 | 0.16 | 7,075 |

All points fit x −1920…7104 and z −4032…960. Rail distance includes tram and light rail, including construction, following the matcher. This measures extract consistency because the alignments already use OSM. Terrain alone cannot establish deck height. Line 11 has municipal coverage gaps inside the previous window. Maximum distances are 60.26 m at (25500940.801, 6672320.754) and 60.53 m at (25501114.823, 6672628.338). Review surface and bridge treatment separately.

Credit City of Helsinki, [municipal layers and urban model](#line-12-municipal-data), extended and normalized on 14 December local time, and © OpenStreetMap contributors, [ODbL and extract limitations](#ground-and-public-infrastructure). Snapshot manifest SHA-256 values are `9a4dac919441fe304260f893527c43b466eb47c5d90a6b1b83d4ceb9b019cea5` for Helsinki and `19968f2b016ab4f184e0494e7e4a2a08d189d75d4023e5da72ae962daca597fc` for OSM.

[Nihti and Sompasaari](landmark-evidence.md#nihti-sompasaari-and-junonkatu) also use selected entrance and shop nodes from the same Helsinki PBF. The filtered line extract omits these tags. The compiler retains their OSM IDs and local metre offsets.

## Etelä: southern centre

The 14 December 2026 survey supplies the [five-line build](rebuilding.md#choose-a-line-profile) and the base for [Kaari](#kaari-the-default-central-network). Keep all source data, manifests and derivatives under ignored `.local/sources/etela/`.

### Rebuild

Run from the root with the [north snapshot](#north-lines-11-and-13), original [municipal raw data and DracoPy](#line-12-municipal-data), [Helsinki PBF and ground inventory](#ground-and-public-infrastructure), [matched routes](rails.md) and [PUB-0](#spårakoff-circuit) in `.local/sources/pubirata/routes.json`. Use the project Python environment on macOS or Linux. Preserve original bytes and sidecars for repeatability against changing services.

```sh
nice -n 15 .venv/bin/python -B compiler/sources/etela/build.py all
nice -n 15 .venv/bin/python -B compiler/sources/etela/build.py audit
shasum -a 256 .local/sources/etela/{helsinki,osm}/manifest.json
```

For independent WFS and WCS downloads replace `all` with `south` or `west`. The `lod2` stage fills only missing 3D hierarchy entries. The `municipal` stage completes those three downloads and merges the layers. The `osm` stage reuses the verified local PBF. The offline `audit` stage checks hashes, preserved records, mesh ordering, raster coverage and route distances. The CLI serializes runs because an initial overlapping acquisition raced on the temporary south WCS file. Its completed hash verified and the rebuild succeeded. No outstanding download failures.

### Bounds for integration

Use EPSG:3879 easting and northing in metres and N2000 heights. The north rectangle extends 1,000 m west and 1,600 m south. South covers E 25494000…25504200 and N 6670400…6672000. West covers E 25494000…25495000 and N 6672000…6677200. The municipal union has a 200 m OSM buffer on all sides. OSM retains the extractor's geographic envelope and way vertex filter.

Proposed 192 m grid relative to E 25497000, N 6673000 is **x −2880…7104, z −4032…2496**. Tile multiples are −15…37 and −21…13 with exclusive upper limits, 52 × 34 cells. The rectangle E 25494120…25504104, N 6670504…6677032 leaves at least 96 m inside every municipal edge. PUB-0 spans E 25496089.709…25497577.297 and N 6671195.870…6673472.833. Line 3 reaches E 25494573.699. The southern line 9 approach reaches N 6670853.132.

### Verified snapshot

The 112 additional raw inputs total 148,798,561 bytes. Both WCS strips joined by integer windows. All 69,360,000 pixels in `helsinki/raw/terrain.tif` are finite and valid at 1 m resolution. The north window is identical. WFS joins require complete responses and matching geometry and properties for repeated source keys. The merged `helsinki/normalized/` contains 16,721 buildings, 30,592 trees, 87,858 maintenance areas and five water features. Existing serialized records remain exact prefixes except for water. One water geometry extends to the new clip and agrees within 0.0001 m² over the old window. Tree registry checks found 690 KAIVOPUISTO and 43 EIRAN PUISTO records.

Of 200 LoD2 references, five point to the empty scene and one contains two models without RATU. The registry join retains 7,877 earlier meshes and adds 1,675. All 496,689 prior triangles and their offsets survive in the 605,840 triangle array. Unmatched footprints still need fallback geometry. All 140,724 earlier OSM records occur byte for byte among 163,696 records in `osm/features.jsonl`.

Both directions of 2, 3, 7, 11 and 13 and all 2,106 PUB-0 points fit with valid terrain. Both directions of 1, 4, 6 and 9 were checked south of N 6673000, including Katajanokka and the Jätkäsaari and West Harbour approaches. This does not claim their entire northern or western alignments. Maximum distance to OSM tram or light rail including construction was 0.22 m across the checks. The alignments themselves use OSM.

All line 2 and 3 points intersect municipal maintenance polygons. **20 PUB-0 points are farther than 5 m from them**, up to 36.85 m at E 25496141.48, N 6671210.74. Line 6 direction 0 has 16 such southern points around the same loop. Earlier line 11 gaps remain up to 60.53 m. Inspect these surfaces before riding. Terrain alone cannot establish deck or rail height. See `audit.json` for per-direction extrema, counts and route hashes.

Manifest SHA-256 values are `b974530564078c1c37663a6507cf3fb62bc4da6d8d15c0cda9e0c607265fc3fe` for Helsinki and `0d792124ce10fb39310bf9cabc50020f40197356e04c95e5ae17eac3169afad7` for OSM. Credit City of Helsinki, [municipal layers and urban model](#line-12-municipal-data), extended and normalized 14 December local time, and © OpenStreetMap contributors, [ODbL and extract limitations](#ground-and-public-infrastructure).

## Kaari: the default central network

Local acquisition and coverage checks, 14 December 2026. This adds the northern and western margins for both directions of 1, 1T, 2, 3, 4, 5, 5T, 6, 7, 8, 9, 9N, 10, 11, 12 and 13. The checks include PUB-0 and exclude line 15. No city bake, gameplay or public release is implied.

### Rebuild and verify

Run from the repository root in the project Python environment. Prepare the [Etelä snapshot](#etelä-southern-centre) and its upstream caches, including the [municipal decoder](#line-12-municipal-data), [Helsinki PBF](#ground-and-public-infrastructure), [matched routes](rails.md) and local pubirata routes. Keep all caches under ignored `.local/sources/`. The builder verifies the Etelä manifests and reads upstream files in place. Only `.local/sources/kaari/` receives writes.

```sh
nice -n 15 .venv/bin/python -B compiler/sources/kaari/build.py all
nice -n 15 .venv/bin/python -B compiler/sources/kaari/build.py audit
shasum -a 256 .local/sources/kaari/{helsinki,osm}/manifest.json .local/sources/kaari/audit.json
```

The optional stages `north`, `west` and `lod2` fetch missing inputs. The `municipal` stage runs all three with at most three concurrent requests and assembles the layers. The `osm` stage extracts from the pinned local PBF. The offline `audit` stage checks the result and records route hashes, bounds and distances in `audit.json`. A lock serializes invocations. Preserve raw bytes and matching sidecars across the cache chain for identical rebuilds. Live services and retrieval timestamps can change.

### Integration bounds

EPSG:3879 easting and northing in metres, N2000 heights. The north strip spans E 25492200…25504200 and N 6677200…6678800. West spans E 25492200…25494000 and N 6670400…6677200. Together with Etelä they tile a 12,000 × 8,400 m rectangle. The OSM request envelope adds 200 m on each side before geographic conversion and the existing vertex filter.

Use 192 m tiles with inclusive indices i = −24…36 and j = −29…12, 61 × 42 cells. Relative to E 25497000 and N 6673000 the local limits are x = −4608…7104 and z = −5568…2496. The compile rectangle E 25492392…25504104 and N 6670504…6678568 leaves 192 m west, 96 m east, 104 m south and 232 m north inside municipal coverage.

Credit City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Municipal sources](#line-12-municipal-data) were selected, clipped, repaired, joined, converted and mosaicked on 14 December 2026 local time. Credit © OpenStreetMap contributors, [ODbL and extract limitations](#ground-and-public-infrastructure).

### Local checks

The 161 new raw inputs total 241,646,716 bytes. All eight WFS responses matched their declared counts. No download failures remain. All 100,800,000 one-metre terrain pixels are finite and valid. Integer windows match the Etelä raster and each new WCS strip exactly.

The cache contains 23,844 buildings, 41,878 trees and 119,173 maintenance areas. Each previous collection is an exact record prefix. One of five water geometries grew with the clip and agrees within 0.0001 m² inside Etelä. Of 275 LoD2 references, six point at the empty scene and one contains two models without RATU. The registry join yielded 13,818 meshes and 799,569 triangles, including all 605,840 earlier triangles at their original offsets. Other buildings still need fallback geometry. All 163,696 previous OSM records occur byte for byte among 222,023.

All 309,482 regular route samples and 2,106 PUB-0 samples fit the compile bounds and have valid terrain. Maximum distance to OSM tram or light rail including construction was 0.22 m. These routes were matched to OSM, so this measures extract consistency. Ground elevation does not establish rail or bridge deck height.

Maintenance polygons lie more than 5 m from 16 samples on 6-0 (maximum 17.98 m), 914 on 11-0 (60.26 m), 1,121 on 11-1 (60.53 m) and 20 on PUB-0 (36.85 m). Inspect the southern loop and line 11 surfaces in the compiler. See `audit.json` for the farthest coordinates and each direction's extrema.

| File under kaari | SHA-256 |
| --- | --- |
| helsinki/manifest.json | `c4a2c85d8f8f463d4489d309029fa7ae4a6d0f2e42d5f2c92077bce53d06fef0` |
| osm/manifest.json | `04840b1a2fcb5fb51fc8e0ac83cf72695e5f8d46d0766dce0bf611d97d9e57b4` |
| audit.json | `50720bd9084705b7ebe6d46a24a4e7ae13befa4ca3b5501ca9c2c1d47ef99e1c` |

A second full build in an isolated APFS clone of the cached inputs reproduced both manifests and the audit byte for byte.

## Line 15 and the Metro corridor

Line 15 needs terrain and street data beyond Kaari, including Espoo. The local
assembler accepts a rectangle of 192 m tiles. It leaves the compiler, public
edition and service definitions unchanged.

### Rebuild

For a prepared [Kaari cache](#kaari-the-default-central-network), run these commands from the repository root.

```sh
.venv/bin/python compiler/sources/region/normalize.py --buildings
.venv/bin/python compiler/sources/extent/build.py
```

Add `--offline` to require all six extra elevation sheets in the local cache.
The default `--tiles -42 -39 39 13` gives half-open x and z indices. The
rectangle contains Kaari and both directions of line 15 with a full tile to
spare. The importer adds another tile of source data on each edge. Custom
rectangles must retain the Kaari source area and fit available terrain.
For line 15 the [compiler](../compiler/geo.py) also requires the rectangle
to contain the entire default grid.

Keep the following paths under `.local/sources`.

- The [base hashes](../compiler/sources/extent/base.sha256) cover the ten intersecting NLS rasters, Helsinki OSM extract, Kaari features, terrain and building meshes, and five HSY files. The assembler verifies these bytes directly. Acquisition timestamps and optional bridge reports can vary.
- `region/normalized` supplies the HSY building sample. The `--buildings` option fetches only the five HSY building windows and leaves any broader regional inventory in place. See
  [regional source URLs and hashes](../compiler/sources/region/snapshot.tsv).
- `extent/raw` holds the new [MML 2 m sheets](https://www.nic.funet.fi/index/geodata/mml/dem2m/2008_latest/L4/L41/).
  The [sheet hashes](../compiler/sources/extent/sheets.sha256) pin the six downloads.
  Their combined size is 137,271,748 bytes.
- `hsl/lines.json` enables both direction checks on the default rectangle.

Run `.venv/bin/python -m pytest -q tests/test_extent.py -rs`. Without an
extent manifest, the real assembly test skips. Custom rectangles get output
hash and coverage checks. Only the default rectangle gets the fixed tile
counts and line 15 elevation checks.

### Read the result

The line 15 profile selects `.local/sources/extent` automatically. Its `manifest.json` records
EPSG:3879 bounds, output hashes and the N2000 terrain inputs in coarse-to-fine
order. The compiler must use these bounds and DEM paths when selecting the
expansion. The Kaari-only DEM list omits the northern and western sheets.

The 1 m raster in `helsinki/raw/terrain.tif` has a matching `coverage.tif`.
Each byte gives the survey spacing in metres. The default assembly used
100,800,000 Helsinki pixels and 64,424,448 MML 2 m pixels. No pixel needed the
10 m fallback. An uncovered pixel stops assembly. Each row of `coverage.json`
reports the Kaari rectangle overlap in square metres and counts of intersecting
municipal carriageways, OSM roads, buildings and water features. An empty road
count may indicate open water or a source gap.

Kaari IDs and mesh offsets stay intact. The extension adds 492 HSY footprints
and 16,388 OSM ways and relations with no assigned elevation or mesh.
The source importer keeps layer, location and parking tags. It omits below-ground
footprints when location is explicitly underground or underground parking is
paired with a negative layer. An explicit surface location or positive count of
above-ground storeys takes precedence. This excluded w688214510 and w1323916721
and preserved the surface levels of w168200784. Exactly two records disappeared
from the 40,726 original buildings. The other geometries were unchanged.
Municipal tree and street inventories end at Kaari. OSM features beyond it
depend on mapped tags. The importer preserves the Kaari water polygons and
clips OSM coastline faces and inland water to the extension. Shoreline surveys
can disagree at the join. The synthetic seam test checks continuity for matching
surveys. The assembler checks source coverage only.

### Compile the expanded city

With the [central inputs](rebuilding.md#choose-a-line-profile) and regional cache prepared, run the following in a checkout where you can replace `web/city`. Keep the profile set for validation and tests.

```sh
export RATIKKA_LINES=12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15
.venv/bin/python scripts/build.py
```

Adding `--fetch` reruns the upstream surveys and both assembly commands above. It replaces any custom tile rectangle with the default.

The default profile keeps the 30 central directions. The extended profile reads the ordered DEM mosaic from the assembler manifest and sends the two extra directions through the same grade, deck, surface and platform checks as the central city. See [the stop and bridge review](rails.md).

The new OSM ways preserve mapped sidewalk sides, cycleway sides, segregation, buildings, covered links and squares. Existing Kaari rows retain their original bytes, so a missing tag in those rows still means unknown. Keep mode and source priority separate from material selection. The pixel counts above include the survey margin.

## Orthophotos

The [City of Helsinki WMS inventory](https://kartta.hel.fi/avoindata/dokumentit/Aineistolista_wms_avoindata.html)
lists Ortoilmakuva_2026_5cm as [catalogue entry 690](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi).
Field Finland Oy photographed Helsinki on 14–17 April 2026. The city published
the 5 cm orthophoto on 16 October 2026. It covers Helsinki's land and most
of its sea area, subject to statutory imagery restrictions. The advertised
EPSG:3879 WMS envelope is E 25490000–25515000, N 6668000–6688000.

**Keep imagery and reviews local.** Use the credit “© Helsingin kaupunki,
kaupunkimittauspalvelut” alongside imagery. The [city's open WMS terms](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/avoimet-paikkatiedot)
default to [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) unless
otherwise specified. Entry 690 also labels public availability restricted
and refers to city terms for orders and contracts. Public GetMap works
without credentials. Resolve the scope of that restriction with the city
before redistributing imagery or derivatives. Identify resampling, crops
and overlays when crediting adaptations. The overlays also use HSL stops
and © OpenStreetMap contributors via the [rail matcher](rails.md).

### Reproduce

From the repository root with the matched routes present, use requests,
Shapely and Pillow (10.1+ for review labels).

```sh
.venv/bin/python compiler/sources/aerial/acquire.py
.venv/bin/python compiler/sources/aerial/acquire.py --check
.venv/bin/python compiler/sources/aerial/review.py 0 -2 --show
.venv/bin/python compiler/sources/aerial/review.py 10 -5 --crop 0 640 1024 980 --show
```

The downloader selects every closed cell within 130 m of either direction
in `.local/sources/rails/routes.json`, including water. It uses two workers
with a one-second pause per request and delayed retries. Rerun to resume
or repair. The offline check recomputes coverage, checks the route digest,
verifies JPEG hashes, dimensions and RGB decoding and rejects solid fills.
Use only successful records from `.local/sources/aerial/manifest.json`.
Each has the original request URL, UTC retrieval time, byte count, SHA-256
and west/south/east/north bounds. Old files outside the selection may remain.

WMS 1.1.1 uses easting then northing. Each unchanged response in
`.local/sources/aerial/tiles/<i>_<k>.jpg` is north-up, 1024 × 1024 pixels
across exactly 192 m (18.75 cm per pixel). The NW edge is at
`(25497000 + 192*i, 6673000 - 192*k)`. Pixel centres are half a pixel
east and south of their NW edges. No elevations are supplied.

### Local check on 13 December 2026

All 103 selected cells downloaded and verified, with 103 distinct hashes,
11,440,092 JPEG bytes and no failed cells. The selection spans
E 25496808–25502952 and N 6672616–6674344 with gaps outside the corridor.
A mosaic showed continuous bridge crossings and natural RGB colours.
Some water cells have very little contrast.

Review writes `.local/sources/aerial/review_<i>_<k>.png` and optionally
opens it. Crop edges are left, top, right, bottom in cell pixels.
Cyan follows 12-0 and pink follows 12-1. Rings mark HSL coordinates.
At Korkeasaari (10, −5) the paths follow the curved approach through
the platform area with rings on opposite sides. At Kaisaniemenkatu
(0, −2) the paths follow the street and diverge at the junction.
Deep shadows hide sections of rail. The April scene can predate later
construction and the December timetable. These are visual placement
checks only. Keep the compiler's alignment unchanged.

## Textured buildings

The [city's textured LoD2 catalogue entry](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=457)
specifies open access, ETRS-GK25, N2000 and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Keep visible attribution, source and licence links and describe modifications when distributing. Suggested credit follows.

> Helsingin kaupunki, Kaupunkimittauspalvelut, [Helsinki 3D textured LoD2 buildings](https://kartta.hel.fi/3d/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selected buildings, transformed coordinates and converted geometry and textures.

### Rebuild

From the repository root with Node 20 and the project Python environment, run

```sh
cache=.local/sources/textured
mkdir -p "$cache"
.venv/bin/python -m pip install --target "$cache/deps" DracoPy==2.2.0
npm install --prefix "$cache" --ignore-scripts --no-audit --no-fund three@0.180.0
.venv/bin/python compiler/sources/textured/extract.py
```

The Python environment also needs requests, numpy, pyproj and Pillow. No credentials, Cesium ion subscription or running browser are needed. All downloads and results stay in the ignored cache. The test cache including dependencies and investigation files was about 62 MiB.

| Building | RATU / GLB | Textured / total triangles | N2000 min–max (m) |
| --- | --- | ---: | ---: |
| Helsinki Central Station | 324.glb | 3543 / 3946 | 1.54–52.00 |
| Ateneum | 401.glb | 613 / 752 | 1.967–30.591 |
| Finnish National Theatre | 310.glb | 581 / 654 | 1.848–39.80 |

For another selection, look up positive RATU values in the city building footprints and provide a search window around the complete buildings. Example for Ateneum alone

```sh
.venv/bin/python compiler/sources/textured/extract.py --bbox 25496830 6672975 25496950 6673060 --ratu 401 --origin 25496800 6673100
```

Use small windows (at most 1 km per side). The script traverses overlapping REPLACE leaves, selects whole records by RATU and fails on duplicate features or missing IDs. Buildings without reliable RATU need separate matching by GML ID or geometry. Reusing an ID overwrites its output. Each adjacent JSON records the origin, ENH bounds, IDs, address, triangle counts, source URLs, cache timestamps, SHA-256 digests and credit. The city updates its model. Keep the downloaded JSON hierarchy and leaf GLBs to reproduce this snapshot. Move those cached tiles aside together before refreshing.

### Placement

The default origin is E 25496800, N 6673100 metres. GLB vertices are already in right-handed Three.js metres, with X east, Y elevation and Z south. Copy selected GLBs into the build's served assets and load with ordinary GLTFLoader. For scene origin (E0,N0,H0), position the loaded scene as follows.

```js
const { scene: landmark } = await loader.loadAsync('/city/324.glb')
landmark.position.set(25496800 - E0, -H0, N0 - 6673100)
scene.add(landmark)
```

Use the selected origin from the sidecar if overridden. Suppress the matching generic building by RATU. Keep the city elevations when using N2000 terrain. Minimum heights include buried wall skirts. Avoid snapping minima to the pavement.

The extractor accumulates column-major tile matrices, maps glTF (x,y,z) to tile (x,−z,y), transforms into ECEF and uses pyproj EPSG:4978 → EPSG:3879 with always_xy. It subtracts the horizontal origin in float64 before exporting float32. This layer encodes city elevations directly in the radial height channel. The 2D target leaves those values intact. Do not apply a second geoid correction. This convention is specific to these tiles. The extracted horizontal bounds agree with city footprints within a metre and nearby terrain samples were 2.18–3.37 m. The WFS returned an overload exception during investigation, so there is no independent CityGML vertical comparison.

### Appearance and checks

Draco faces are expanded by feature ID. The Basis Universal transcoder distributed with Three.js decodes KTX2 to RGBA, then Pillow saves opaque JPEGs at quality 92. The GLBs retain UVs, sampler wrap modes and plain fallback materials, with double-sided faces and flat normals generated at load. No runtime codecs needed. JPEG is lossy and decoded maps can consume substantially more GPU memory than their file sizes. Stream a few landmarks close to the route.

All three files passed Khronos glTF Validator with zero errors and warnings. Local software renders confirmed facade orientation and recognizable detail. Expect baked shadows, station scaffolding, Ateneum banners, stretched pixels and simplified roofs. Some surfaces have no imagery. The source does not establish a uniform capture year.

### Source discovery

[Helsinki 3D in Finnish](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/helsinki-3d)
and [English](https://www.hel.fi/en/decision-making/information-on-helsinki/maps-and-geospatial-data/helsinki-3d)
describe textured CityGML and the Cesium viewer. [HRI](https://hri.fi/data/en_GB/dataset/helsingin-3d-kaupunkimalli)
points to Kartta and the [open mesh archive](https://3d.hel.ninja/data/mesh/).
The central 2017 OBJ archive 672496x2 alone was listed as 1,937,055,920 bytes, so it was skipped. Kartta also lists a 2024 mesh. This workflow uses the explicitly licensed building layer, which allows individual replacements.

If the [tileset](https://kartta.hel.fi/3d/datasource-data/e5e7158a-52df-45a1-9be0-1be8f2828abd/tileset.json)
moves, follow the modules in [Kartta's app configuration](https://kartta.hel.fi/3d/app.config.json)
and locate Rakennukset_LOD2_tekstuureilla. Verify the licence and schema before updating BASE. The decoder targets this particular public layer's identity mesh node, Draco attributes, KTX2 images and structural metadata.

## Building colours

Credit Helsingin kaupunki, Kaupunkimittauspalvelut, [Helsinki 3D textured LoD2 buildings](https://kartta.hel.fi/3d/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selected buildings, transformed coordinates, sampled imagery and estimated diffuse wall and roof colours. See the [catalogue](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=457) and [texture inventory](#textured-buildings). Preserve the credit, links and modification notice in any downstream use. Capture dates may vary.

### Rebuild locally

Use the compiled city and the Python and Three.js dependencies in [textured buildings](#textured-buildings). Only the dependency installation steps are needed there. Also install Shapely and SciPy in the project environment. Tested with Node 20, DracoPy 2.2.0, Three.js 0.180.0, NumPy 2.5.5, pyproj 3.8.0, Pillow 13.0.0, requests 2.34.2, Shapely 2.2.0 and SciPy 1.18.1.

```sh
.venv/bin/python -B compiler/sources/colours/test_colours.py
.venv/bin/python -B compiler/sources/colours/acquire.py
.venv/bin/python -B compiler/sources/colours/sample.py
.venv/bin/python -B compiler/sources/colours/fit.py
```

All generated files stay ignored. Acquisition traverses the public Kartta hierarchy over the city bounds plus 80 m, nearest line 12 leaves first. Three workers back off on failures. The raw cache limit is 3 GB. Re-run to resume, keeping a single tileset revision together. For a live refresh move both colour cache directories aside. For a changed target set or sampling code, start with a fresh `.local/colours/` and repeat sampling and fitting. For fit changes alone reuse the samples.

Under `.local/sources/colours/`, `manifest.json` gives the base URL, relative paths, Unix cache times, sizes, SHA-256 digests, transforms and failures. `coverage.json` links RATUs to leaves and records input, pipeline and output hashes, coverage and gaps. Check unprocessed and failed lists after each run. `colours.json` is directly indexed by decimal RATU string. Only positive compiled IDs are in scope. Duplicate source matches and insufficient evidence yield null. The sample counts per surface are [passed pixel filters, tested, in winning cluster]. Confidence zero means missing.

### Use in daylight

Read wall and roof independently as sRGB. Decode to linear once for lighting or blending. The confidence scores measure support, consistency and exposure. They are heuristics without ground-truth calibration. Suggested starting weights for mixing each estimate into an existing restrained material default are 80–100% at 0.65 and above, 45–75% at 0.45–0.64 and 15–35% below 0.45. Keep the default for null. A brick tag alone gives little evidence of red paint. Relative channel differences on lit, matte surfaces are more dependable than absolute brightness or the wall-to-roof luminance ratio. Avoid inferring material class from colour alone.

The sampler reuses the textured extractor's Draco, ECEF and Basis conventions. It works in double-precision EPSG:3879 E/N and N2000 metres. Upward triangles with unit normal Z above 0.50 contribute roofs, near-vertical faces with absolute Z below 0.16 contribute walls. It skips untextured, tiny or undersampled areas, draws area-weighted interior points and measures a five-texel neighbourhood. A building-wide wall height band removes the base and upper edge. Filters reject strong blue casts, foliage, deep shade, clipping and high local variation. A smoothed mode of luma and channel differences favours better-exposed elevations and reduces white trim when warm masonry competes. The fit lifts shadows, reduces cool casts and compresses highlights, retaining darker roof tones. Short walls receive less weight and close warm roof matches are suppressed.

Inspect `.local/colours/examples.png` for nearby buildings and `.local/colours/audit.png` for landmark and failure cases. Left is wall, right roof. Black with a dash means abstention. Each crop shows the largest qualifying triangle's atlas rectangle with unrelated areas masked. Swatches use all qualifying triangles across all sides. Crops may be rotated or narrow. The station has scaffolding, some Merihaka elevations mix balcony glass with concrete, and trees or adjacent roofs obscure low buildings. A coherent wrong projection can still win. These are artist estimates from lit imagery, with no calibrated reflectance, per-street-face separation or guaranteed rejection of scaffolding.

### Measured snapshot, 2026-12-13

Kartta tileset 309763299649, root SHA-256 `7fcfda24bfa548ab1d39910f1c531b06f58c823ef25775aa2c6f60488cabf925`. The 106 JSON files and 2,606 GLBs total 870,687,961 bytes. No download failures or unprocessed leaves. Rechecked every cached digest. Output SHA-256 `933583997139647ad09028780550de075ce3a942b16a06e4cc45872f72483774`.

| Selection | Positive RATUs | Wall | Wall ≥0.45 | Wall ≥0.65 | Roof | Roof ≥0.45 | Roof ≥0.65 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Compiled city | 5744 | 2977 | 2015 | 766 | 4240 | 4092 | 3708 |
| Within 150 m of either direction | 371 | 235 | 167 | 73 | 292 | 286 | 266 |

Distance uses the largest exterior footprint polygon. Zone counts in the report use centroid distance up to 300 m from the sample centres in fit.py and overlap. Of the 5,744 IDs, 2,950 have both estimates, 15 are unmatched and 51 ambiguous. There are 95 leaves with no RATU column and 2,716 compiled buildings without a positive ID. They cannot be joined here. The five synthetic tests cover winding, UV orientation, no evidence, impostor colours, projected roofs and dark metal versus light plaster. Visual checks include Snellmaninkatu 18, where the warm masonry beats bright window frames, and Hopeasalmentie 13 and 16, where leafy wall crops now produce null. Hakaniemenranta 16 still reads darker than its sunlit balconies.

## Mapped greenery

`compiler/landcover.py` paints tagged planting that the ordinary OSM export misses.

### Evidence and precedence

The ordinary OSM export includes nodes and ways. A garden can instead consist of several open ways carrying no garden tags, with a relation describing the planted outer boundary and a house or paved yard as an inner ring. Closing those ways independently would invent edges and lose holes.

Use the same cached BBBike Helsinki extract as the export. For the central network the input is `kaari/osm/Helsinki.osm.pbf`, SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`, © OpenStreetMap contributors, ODbL. The compiler checks the active manifest or the original line 12 ground receipt. It assembles multipolygons with libosmium, transforms to EPSG:3879 and offsets the result into local metres. No new download is needed.

The central extent intersects 347 eligible relations before exclusions, including 241 grassy areas, 82 woods, 19 scrub patches and five flowerbeds. Generic residential plots are insufficient evidence. Only tagged planting qualifies. Existing mapped and authored surfaces take precedence. Broad parks rank below more specific relation cover. Stable relation IDs break ties. No new material, plant density or walking rule is introduced.

The compiler reserves water, buildings, platforms, bridge and crossing footprints, rail corridors, grass pavers, tree locations and mapped hardstandings before painting. Existing procedural planting still uses the shared occupancy and clearance checks. The pass runs after local corrections and before the placement grid, tile textures and edge samples are generated.

### Known gaps

The sample of 15 December 2026 kept 345 relation geometries. The lawn outline at Yliskylä has a conspicuous angular colour transition, garden tufts look repetitive and scrub uses one rounded form.

## SpåraKOFF circuit

**PUB-0 is an 8,803.30 m forward circuit on mapped track.** It is a candidate for future play. No service, city or release has changed. Its street sequence has contemporary secondary support. No 2026 dispatcher sheet, ride trace or dated switch list was found.

### What ran

[Sinebrychoff's 2026 launch notice](https://www.sinebrychoff.fi/newsroom/ravintolaraitiovaunu-spaarakoff-aloittaa-kesaen-46/) names Kaupunkiliikenne, Sinebrychoff and HOK-Elanto. From Thursday 4 June, walk-up departures on the hour from Mikonkatu by Rautatientori, about 45 minutes a lap, with karaoke on Wednesdays. The announcement gives 30 August and two further weekends. Its weekday for 30 August is wrong (Sunday in 2026). Don't infer Sunday service or exact September dates. At 45 minutes this geometry implies 11.74 km/h inclusive of traffic and a nominal 15 minutes between circuits on consecutive hourly slots.

[Raflaamo in Finnish](https://www.raflaamo.fi/fi/ravintola/helsinki/sparakoff) and [English](https://www.raflaamo.fi/en/restaurant/helsinki/sparakoff) confirm Mikonkatu 17 through October and Kauppatori H0429 at Havis Amanda from 1 November. The [Finnish daily list](https://www.raflaamo.fi/fi/ravintola/helsinki/sparakoff/sivu/aikataulut-2026) and [English exceptions](https://www.raflaamo.fi/en/restaurant/helsinki/sparakoff/page/schedule-2026) now show Christmas service and warn of traffic and private bookings. For example the published 4 December schedule lists only 19 and 20. The summer day list was unavailable. The six familiar slots at 14, 15, 17, 18, 19 and 20 are documented in 2025 and for Christmas. Leave the 2026 summer calendar open.

[September 2026 Finnish account](https://koeajolle.com/historia/sparakoff-raitiovaunu/) describes the southern route and a different Christmas circuit. [Suomen Raitiotieseura's chronology](https://www.raitio.org/suomen-raitiotiet-ja-raitiovaunut/helsingin-raitiolinjastohistoriikki/raitiolinjat-vuodesta-1908-nykypaivaan/linjat/sparakoff/) gives the detailed southern itinerary in earlier seasons. The September description resembles [an older summary](https://fi.wikipedia.org/wiki/Sp%C3%A5rakoff), so its hours and intermediate streets deserve verification. [English visitor guidance](https://rotacurta.com.br/en/destinations/helsinquia) describes a non-stop tour with possible variations. Model boarding and alighting only at Mikonkatu, [OSM node 506726723](https://www.openstreetmap.org/node/506726723), on the right of southbound track. Its old H0342 tag is distinct from the December HSL platform position. Use the same on-track virtual node as both line 12 walks, 2.49 m from the pub platform.

### Track evidence

PUB-0 leaves via Kaisaniemenkatu, turns at Varsapuistikko towards Snellmaninkatu and passes Kauppatori, Olympiaterminaali and Eira. It continues along Perämiehenkatu, around Eiranranta and up Telakkakatu to Bulevardi, turns from Mannerheimintie onto Aleksanterinkatu and returns by Senaatintori, Kruununhaka and Kaisaniemi. The Eiranranta terminal curve keeps the same cab leading. The precise terminal excursion and special turns remain inferred.

The comparison uses all 53 HSL variants for the week of 14 December, including the 12 terminus, 7 through Kruununhaka, 2 to the harbour, 3 around Kaivopuisto, 1 towards Telakkakatu and 6 from Eiranranta. Exact directed HSL walks support 8,435.24 m. The six gaps below still have continuous one-way tram rails. Check points, traffic permissions, contact wire and construction dates before integration.

| Metres from departure | Outside matched HSL walks |
| --- | --- |
| 489–540 | Outbound Varsapuistikko turn |
| 1,328–1,360 | Senate Square towards Unioninkatu |
| 3,293–3,352 | Through movement at Eiran sairaala |
| 4,431–4,549 | Eiranranta turning loop |
| 6,858–6,906 | Mannerheimintie to Aleksanterinkatu |
| 8,269–8,330 | Return at Varsapuistikko |

Edge midpoints representing 149.26 m are over 5 m from every HSL shape and 149.68 m from every derived alignment. These proximity tests allow either direction. Only the edge audit tests direction.

[KALLIO-0](https://www.openstreetmap.org/relation/335178) is a 7,476.59 m historical comparison. The OSM PUB relation timestamp is December 2025. It lists Rautatientori, Linnanmäki south H0246, Ooppera H0242, Aleksanterinkatu H0403, Kauppatori H0429 and Rautatientori. These are historical references only. Five former tram ways on Hämeentie and breaks near Hakaniemi and Sörnäinen preclude direct use. Follow line 3 through Kallio to the shared westbound line 8 track at Urheilutalo. The comparison uses 99 relation ways.

TOOLO-0 is a 6,076.71 m non-passenger feasibility check via Kaivokatu, Mannerheimintie, the Töölö depot approach (way 378010027 at 2,159 m), Helsinginkatu and Kallio. It proves access around the forecourt only. [The brewery photographed the car at Töölö](https://www.sinebrychoff.fi/newsroom/ravintolaraitiovaunu-spaarakoff-taeyttaeae-30-vuotta/). [The tram society](https://www.raitio.org/suomen-raitiotiet-ja-raitiovaunut/helsingin-raitiotiet/raitiovaunut-hkl/kalusto/mainosvaunut/koff/) reports early storage at Koskela and a planned transfer to Töölö. Vallila was the original conversion and launch site. The 2026 overnight depot, shed road and actual transfers remain unconfirmed.

### Northbound coverage and grades

The available northbound city contains only the two line 12 running paths and 689 cells. At roughly 1 m spacing, project onto the nearest running or tiled branch segment. Keep heights within 1 m in loaded cells. Compare independently with the 1 m municipal terrain raster. Grades use complete 20 m windows. These are diagnostic N2000 samples, unsuitable for traction until the compiler checks decks, junctions and crossings.

| Candidate | Missing rail and cell range (m) | Maximum nearest distance | Peak absolute rail grade | Missing municipal terrain |
| --- | --- | --- | --- | --- |
| PUB | 2,314–5,646 | 848.8 m | 6.39% at 684 m | 3,246 m |
| KALLIO | 3,471–3,826 | 152.9 m | 21.38% at 2,878 m | 0 m |
| TOOLO | 1,646–2,631 | 290.7 m | 21.33% at 3,637 m | 0 m |

Extend southern coverage past the Olympic terminal through Eira to Telakkakatu. Covered PUB rail grades have a 95th percentile of 4.47%. Ground peaks at 6.69%. The northern spikes near the Helsinginkatu crossings and terrain slopes near 39% indicate unreliable levels. Inspect bridge profiles separately. A nearby centreline alone cannot identify the correct height at crossings.

### Reproduce

From the repository root with the usual Python environment and local OSM, HSL and rails caches.

```sh
.venv/bin/python compiler/sources/pubirata/build.py
.venv/bin/python -m pytest -q compiler/sources/pubirata
```

All outputs stay in ignored `.local/sources/pubirata`. The builder verifies live source hashes and records provenance in `audit.json`. It reads the optional installed city and northern terrain cache. See [OSM attribution and ODbL](https://www.openstreetmap.org/copyright) and [HSL open data](https://www.hsl.fi/en/hsl/open-data). No publication rights for operator materials are assumed.

`routes.json` retains absolute EPSG:3879 metre coordinates and local research IDs. Select PUB-0 alone for summer. `walks.json` uses incoming way IDs, OSM nodes and the existing rail matcher's ≤5 m subdivisions. The third field indexes the exported vertex. Shortest paths between ordered gates require active one-way tram edges and a heading change below 45° at every join. No snapping across gaps, smoothing or fallback chords. Tests replay every edge, including the seam, and compare occupied metres using compiler.pointwork. The largest raw PUB turn is 28.02°. Check sparse curve sampling before driving. PNGs show chainage and unmatched edges in orange. CSVs preserve sample distances and missing levels. No game render or vehicle clearance trial has been performed.
