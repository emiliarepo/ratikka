# Helsinki municipal scene data for tram 12

Downloaded 2026-12-13 UTC. The WFS records sampled report a 2026-12-10 service update. Dates of survey, construction, publication and download differ. The cache uses about 349 MiB, including the decoder. No API credentials are required.

## Rebuild from the repository root

Use the project Python environment with requests, numpy, pyproj, shapely 2 and rasterio. The separate local target keeps the additional Draco decoder out of the shared environment.

```sh
.venv/bin/python -m pip install --only-binary=:all: --target .local/sources/helsinki/draco DracoPy==2.2.0
.venv/bin/python -B sources/helsinki/fetch.py
PYTHONPATH=.local/sources/helsinki/draco .venv/bin/python -B sources/helsinki/normalize.py
shasum -a 256 .local/sources/helsinki/manifest.json
```

Install the decoder once. The middle fetch command is optional. The normalizer also downloads missing inputs, including the 3D hierarchy. Subsequent runs verify and reuse raw bytes. To refresh, move the entire raw directory aside first. These are live services, so preserve the raw directory to reproduce this snapshot. No HSL or game files are required.

All paths below are relative to `.local/sources/helsinki/`. The request window is **25495900, 6672000 to 25504200, 6675800** in ETRS-GK25FIN, EPSG:3879, easting then northing in metres. Both HSL line 12 shapes from the 2026-12-12 feed fit with at least 847 m to the nearest edge. This covers Rautatientori, Kaisaniemi, Hakaniemi, Merihaka, Nihti, Korkeasaari, Kruunuvuorenranta and Yliskylä. A rectangular extract retains island and skyline context.

## Integration

Read `normalized/*.geojson` as projected FeatureCollections. The legacy crs member is deliberate. Do not feed coordinates to an RFC 7946 longitude/latitude reader. WFS 2.0 GeoServer short-form EPSG:3879 BBOX and output use XY. Features intersect the window, with complete shapes except for water clipped to the window. Invalid surfaces are repaired and tree placeholder Z values removed. Polygon and MultiPolygon holes matter.

Feature.id combines the WFS type and original source key. Properties include source_id (building and tree id, street osan_id, sea tietopalvelu_id) and wfs_id (original service identifier). They are stable on replay. The service may reassign IDs across releases, especially derived sea polygons. Preserve nulls for missing attributes.

| File in normalized | Count | Attributes and interpretation |
|---|---:|---|
| buildings.geojson | 9,414 | tyyppi, katunimi_suomi, osoitenumero, ratu, vtj_prt, ratu_vastaavuus_koodi, ratu_laatu_koodi, c_kayttark, c_rakennusluokka, i_raktilav (m³), year from c_valmpvm, floors from i_kerrlkm, facade from c_julkisivu, material from c_rakeaine. Both material codes remain available. |
| trees.geojson | 13,888 | Point. tunnus, kadunnimi, puistonnimi, paatyyppi, suomenknimi, suku, laji, kokoluokka (size class string), istutusvuosi. Municipal streets and parks only. Forest and private trees are largely absent. Size class is not canopy width. |
| streets.geojson | 47,198 | paatyyppi, alatyyppi, materiaali, aluetieto, alueen_nimi, alueen_kayttotarkoitus, osan_leveys, muutos_vuosi. Municipal maintenance polygons may overlap. Filter paatyyppi for Ajorata or Kevyt liikenne. Subtypes include Jalankulkualue, Erotettu jalkakäytävä, Erotettu pyörätie and Puistokäytävät. Also contains landscaping, kerbs, islands and equipment. Use geometry for width. |
| water.geojson | 3 | tyyppi. Sea area formed from base-map linework. Island holes define shorelines. Window edges are artificial. Excludes an exhaustive inland hydrography inventory. |

Within 300 m of HSL shape 12-0 the snapshot has 1,122 buildings (752 measured heights), 1,506 trees, 7,186 YLRE polygons and one sea feature. New construction may precede the municipal registers.

### Buildings and roofs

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

### Terrain

Read **raw/terrain.tif** directly with rasterio. This [Helsinki laser terrain model](https://hri.fi/data/fi/dataset/helsingin-korkeusmalli) is N2000 metres. The [WCS](https://kartta.hel.fi/ws/geoserver/avoindata/wcs?service=WCS&request=GetCapabilities) advertises Korkeusmalli_2021_1m despite the catalogue describing 50 cm. The actual WCS 1.0.0 GeoTIFF is north-up 8300 × 3800, 1 m pixels, float32, nodata −32767. All pixels were valid with values −4.415 to 45.672 m. Pixel centre at column c, row r is (25495900.5 + c, 6675799.5 − r). Use the sea polygon for water. The 2021 terrain predates parts of the development and bridges.

## Sources and credit

Credit **City of Helsinki, Urban Environment Division, City Survey Services and registers, Helsinki 3D, via Helsinki Region Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**. Include linked sources, download date and changes (selection, clipping, repair, attribute translation, mesh conversion and joins) when sharing. See [municipal open geodata terms](https://www.hel.fi/fi/paatoksenteko-ja-hallinto/tietoa-helsingista/kartat-ja-paikkatieto/paikkatiedot-tehokayttoon/avoimet-paikkatiedot).

The [official WFS](https://kartta.hel.fi/ws/geoserver/avoindata/wfs?service=WFS&version=2.0.0&request=GetCapabilities) exposes these avoindata layers.

- [Rakennukset_alue_rekisteritiedot](https://hri.fi/data/fi/dataset/helsingin-rakennukset) and [material code definitions](https://kartta.hel.fi/avoindata/dokumentit/2017-01-10_Rakennusaineisto_avoindata_koodistot.pdf)
- [Puurekisteri_piste](https://hri.fi/data/fi/dataset/helsingin-kaupungin-puurekisteri)
- [YLRE_Katu_ja_viherosat_kaikki_alue](https://hri.fi/data/fi/dataset/helsingin-kaupungin-yleisten-alueiden-rekisteri)
- [Merialue_kantakartasta](https://kartta.hel.fi/paikkatietohakemisto/metadata/?id=430)

The cache manifest.json lists all 210 input URLs, UTC download times, sizes and SHA-256 values plus five output hashes. Each input has a matching .json sidecar. Snapshot manifest SHA-256 is `2892787ff769f9d5ed575d4fd884129ca960a5854f5f47c9aa30c1bdd4665a87`.
