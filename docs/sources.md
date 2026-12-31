# Source inventory

The checked-in code describes acquisition and processing. The cache and prepared game stay local. Each source note records the relevant coordinate system, snapshot, transformations and limitations.

| Dataset | Use | Provenance and constraints |
| --- | --- | --- |
| Passenger models | Faces and winter clothes close to the camera on Ultra | Original meshes made from [the shape scripts](../scripts/people/pack.py) in Blender 5.3.1 and simplified with meshoptimizer 1.1.1 (MIT) from the locked Node dependencies. All geometry is original. [Rebuild instructions](graphics.md#people). |
| HSL GTFS | Public schedule, bilingual stops and destinations | [HSL](surveys.md#hsl-timetable) CC BY 4.0. Service week and source identifier accompany the build. |
| Finnish Meteorological Institute | Current weather at Kaisaniemi, read by the game and never stored | [Open data WFS](https://en.ilmatieteenlaitos.fi/open-data-manual), station 100971, `fmi::observations::weather::simple`. [CC BY 4.0](https://en.ilmatieteenlaitos.fi/open-data-licence). No key, any origin allowed. Its response headers, checked 22 December 2026, allow 1,000 requests in five minutes and 50,000 a day per address. |
| Fintraffic railway data | Next departures, tracks, delays and cancellations on station boards, the times of the trains in traffic, and the vehicles of long-distance trains, read by the game and never stored | [Live trains by station](https://www.digitraffic.fi/en/railway-traffic/), `rata.digitraffic.fi/api/v1/live-trains/station/`, and [GraphQL](https://www.digitraffic.fi/en/railway-traffic/#graphql) at `rata.digitraffic.fi/api/v2/graphql/graphql`. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credited as `Source: Fintraffic / digitraffic.fi, license CC 4.0 BY`. No key, any origin allowed. Checked 22 December 2026: answers may be kept 30 seconds, and 40 departures from Pasila take 25 KB compressed. The trains in traffic come from one answer for Pasila, or for the airport where only I and P run, asked at most once a minute and only near their tracks. GraphQL sends just the fields that the game reads. In the usual form the answer for Pasila is 2.4 MB, 100 KB compressed. Vehicles are asked every 15 minutes. |
| OpenStreetMap | Rail graph, lanes, piers, signs, streetfronts and network map | [BBBike Helsinki](surveys.md#ground-and-public-infrastructure), [tracks](rails.md), [premises](buildings.md), [atlas](interface.md#the-map). © OpenStreetMap contributors, ODbL 1.0. Keep database and attribution obligations with derived data. |
| City of Helsinki | Surface classes, tree inventory, building register, true roofs and heights, coastline and local terrain | [Municipal data](surveys.md#line-12-municipal-data), [selected LoD2 models](surveys.md#textured-buildings), [façade estimates](surveys.md#building-colours), [REDI and Kalasatama](landmark-evidence.md#redi-and-kalasatama), [Junatie and Kulosaarensilta](track-evidence.md#junatie-and-kulosaarensilta), [metro viaducts](bridges.md). CC BY 4.0. |
| City of Helsinki 3D city model, finest level | Upright walls for about 8,000 houses | [Helsinki 3D LoD2 buildings](https://kartta.hel.fi/3d/), Helsingin kaupunki, Kaupunkimittauspalvelut, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Tileset](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/tileset.json), read 22 December 2026: 7,217 leaves, 154,723,660 bytes. SHA-256 over the sorted leaf names and hashes `76fbf9cdd46c7aef3f6532f24d25e8262a8619fc7aadf8ee1af04614361d548c`. [The compiler step](../compiler/leikkaus.py) writes both to its manifest. |
| City of Helsinki [traffic counts](https://avoindata.suomi.fi/data/fi/dataset/liikennemaarat-helsingissa) | Reference for [ten-minute street counts](../qa/passage_counts.mts) | CC BY 4.0, downloaded 27 December 2026. [CSV](https://www.hel.fi/static/avoindata/kymp/hki_liikennemaarat.csv) SHA-256 `ccb91df3d1b810014d14136a6c05bb91428c312f777e52659e8a8bd24eda488d`. Use 2024 autumn weekdays at A07, A05 and B08, `autot` including buses, excluding trams. Directions 1 and 2 run towards and away from the centre. Multiply the 08:00 and 16:30 quarters by four and take the 12:00 hour as given. Subtract 25497000 from GK25 easting and subtract northing from 6673000. |
| City of Helsinki [road volumes](https://avoindata.suomi.fi/data/dataset/liikennemaarat-helsingissa/resource/d0fc6072-0090-4c45-aa11-07e2385cf6f0) | Context for two streets without hourly counts | CC BY 4.0. [WFS](https://kartta.hel.fi/ws/geoserver/avoindata/wfs?service=WFS&request=GetFeature&version=2.0.0&typeNames=avoindata:Ajoneuvoliikenne_liikennemaarat_viiva&outputFormat=application/json&srsName=EPSG:3879) SHA-256 `5ca4df79e520e16764a35e6eadba0b646266c1fb1e817341ecf4b522ba0cb0a9`, 27 December 2026. Bulevardi section 342 has an estimate of 6705 vehicles a day in both directions together (year 9999). Hämeentie section 482 has 7040 in 2019, before the [restriction on through traffic](https://paatokset.hel.fi/fi/asia/hel-2019-003092/59fc2882-d0cd-cdc3-a5bb-86fddc900007). |
| City of Helsinki street lamps | [Poles, hanging lamps and wall lamps](#street-lamps) | YLRE_Katuosat_piste and YLRE_Viherosat_piste, CC BY 4.0. Helsinki only. Lamps with IDs starting `estimated-` are not surveyed. |
| City of Helsinki kerbs | [Parking bays, street furniture and drains](#kerbs) | Pysakointipaikat_alue, YLRE_Katuosat_piste and YLRE_Katu_ja_viherosat_kaikki_alue, CC BY 4.0. Helsinki only. Which bays are taken is made up. |
| City of Helsinki junction register | [Hopealaakso](commuter-rail.md) junction 655, joined to OSM rail walks | Liikennevalot_piste, CC BY 4.0. Under construction. Head placement and timing are simulated. |
| National Land Survey of Finland | Terrain support, especially east of the water | [Elevation models via Paituli](surveys.md#ground-and-public-infrastructure) CC BY 4.0. |
| Helsinki, Kruunusillat and designers | Engineering dimensions and landmark construction details | [Bridge bibliography](bridges.md), [other crossings](bridges.md). Technical references only. |
| Espoo, HSY and Finnish Transport Infrastructure Agency | Regional samples and line 15 building footprints | The [extent assembler](surveys.md#line-15-and-the-metro-corridor) uses five HSY building windows from the [regional survey](surveys.md#regional-samples). |
| City of Espoo 3D city model | [Roof heights](#roof-heights-in-espoo) of 59,926 buildings | `bldg:building_lod2`, City of Espoo, CC BY 4.0 |
| HSY building register | [Storeys, age and cladding](#building-register) of unsurveyed buildings | `pks_rakennukset_paivittyva`, CC BY 4.0. The client holds a 384 m summary. |
| Municipal aerial photography | Current construction and visual checks | [2026 flight](surveys.md#orthophotos). Internal reference only while distribution terms are unresolved. |
| Valmet MLNRV II | Dimensions, equipment, interior and finish | [Vehicle references and assumptions](vehicles.md#valmet). Original model and generated instrument faces. Keep the reference drawings and photographs out of builds. |
| Sm2 commuter train | Length, layout, colours and interior | [Facts and what is unconfirmed](commuter-rail.md#sm2). Wikipedia, and photographs CC BY 4.0 and CC BY-SA 4.0 that were only looked at. None is stored here or copied into a texture. |
| Sm4 commuter train | Length, layout, colours and interior | [Facts and what is unconfirmed](commuter-rail.md#sm4). Wikipedia, and photographs CC BY-SA that were only looked at. None is stored here or copied into a texture. |
| Sm7 commuter train | Length, layout, colours and interior | [Facts, pictures and what is unconfirmed](commuter-rail.md#sm7). Photographs CC BY 4.0 and CC BY-SA 4.0, only looked at. None is stored here or copied into a texture. |
| Helsinki operator identity | Optional local livery study | [Vehicle study](vehicles.md). Keep generated mark contours and guide outside public builds pending separate review. |
| Scanned materials | [Setts, slabs, asphalt, plaster, brick and steel](#scanned-materials) | ambientCG and Poly Haven, both CC0 1.0. Packed into two textures in `web/materials`. |
| Stars | The 1,146 brightest over Helsinki, in `src/render/night/list.ts` | Bright Star Catalogue, 5th revised edition (Hoffleit and Warren, 1991), from the [Harvard copy](http://tdc-www.harvard.edu/catalogs/bsc5.html). Positions, magnitudes and colours are measured facts, and the copy names no licence. Read 31 December 2026 by [`compiler/sources/stars/fetch.py`](../compiler/sources/stars/fetch.py), SHA-256 `0471ced07fc241e625613baa689b2fa5f4b59fd733f731003e57d2d436036cdb`. |
| Typography | Finlandica and Manrope | Google Fonts [Finlandica](https://github.com/google/fonts/tree/main/ofl/finlandica) and [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope), SIL OFL 1.1. The source distribution includes both notices beside the fonts. |
| Poster typography | Outlines in the pictures of `web/adverts` | Google Fonts [Schibsted Grotesk, Onest, Unbounded, Newsreader, Space Grotesk, Hanken Grotesk, Archivo, Sora, Fraunces, Source Serif 4, Figtree, Public Sans, Bricolage Grotesque, Caprasimo, Outfit, Red Hat Display, Jost, Cinzel, Gabarito, Big Shoulders, Syne, Libre Franklin, Familjen Grotesk, Instrument Serif, Lexend, Anton, Josefin Sans, IBM Plex Mono, Overpass, Playfair Display, Barlow Condensed, League Gothic, Rubik, Manrope, Epilogue, Bitter, Limelight and Lora](https://github.com/google/fonts/tree/main/ofl), SIL OFL 1.1. [`media/adverts/fonts.py`](../media/adverts/fonts.py) fetches them with their notices. No font file ships. |
| Texture unpackers | Basis Universal, ktx-parse and zstddec, as Three.js distributes them | Apache 2.0, MIT and BSD. Their notices are in `web/materials/LICENSE.txt` and in both packages. `scripts/vendor.mts` changes three lines of the Basis unpacker, so that it runs under the content policy of the desktop game. |
| Three.js | WebGPU and WebGL renderer | [Three.js](https://github.com/mrdoob/three), MIT. Preserve the bundled copyright notice. |

The photos used to evaluate style, the handoff archive and the reference simulator never enter a data conversion. The code creates its own drawing, vehicle, map, loading and sound assets. Before supplying any generated city to third parties, review the applicable licence links, attribute providers visibly and satisfy the ODbL distribution or offer obligations for derived databases.

## Optional local inputs

The standard build reads these files under `.local/sources/hri/` when available. Setup does not fetch them. Preserve the files and their source metadata with the build. The [build receipt](../scripts/receipt.py) records the affected output hashes but omits these input hashes.

| Cached input | Use | Source and processing |
| --- | --- | --- |
| `dem_1m.tif` | Fine terrain detail | [Helsinki 2021 LiDAR](../compiler/sources/hri/dem.py), EPSG:3879 and N2000, CC BY 4.0. The [terrain compiler](../compiler/terrain.py) checks the SHA-256 if the sidecar provides one. |
| `landcover/` | Ground cover and atlas greenery | [HSY 2024 land cover](../compiler/sources/hri/fetch.py), CC BY 4.0. The [importer](../compiler/landcover.py) looks under the active survey directory first. The regional bake needs whole layers. The service cuts long answers without an error, so fetch in squares with `--squares 8000 --max-features 60000 --bbox 25477800 6668200 25509672 6692008`. The four tree layers cover the inner city: `--squares 6000 --bbox 25492392 6670504 25504104 6678568`. The fetch compares each layer with the server's own count and fails on a difference. |
| `volumes/` | Relative traffic demand on OSM roads and cycleways | [Helsinki road and cyclist counts](../compiler/sources/hri/volumes.py), CC BY 4.0. The [traffic compiler](../compiler/sources/traffic/extract.py) uses road classes where counts are unavailable. |
| none | Daily volumes and speeds of the named main roads in [region traffic](region-traffic.md) | Medians of the [Digiroad](https://vayla.fi/en/transport-network/data/digiroad) traffic volume layer, Finnish Transport Infrastructure Agency, CC BY 4.0, entered in [map.ts](../src/life/traffic/flow/map.ts). Itäväylä uses an estimate. |
| `osm/fences.jsonl` | Fences, garden walls, gates and house entrances | [Second reading](../compiler/sources/osm/fences.py) of the pinned OpenStreetMap extract, © OpenStreetMap contributors, ODbL 1.0. [The stage](regional-ground.md#fences-and-garden-walls) makes it when it is missing. The shape of the fence of the Kindergarten Museum follows photographs of 2021 and 2023 on Wikimedia Commons (CC BY 4.0 and CC BY-SA 4.0). They are references only, and none is in the game. |
| `maritime/` | Buoys, beacons and lights in local waters | [Väylävirasto and Fintraffic](../compiler/sources/hri/maritime.py), CC BY 4.0. The [marine compiler](../compiler/marine.py) selects marks within the water geometry. |

## December street survey

The [National Museum](landmark-evidence.md#national-museum-of-finland-from-mannerheimintie) uses the city’s register and measured roofs for building `b740067`. The [Saari shopping centre](landmark-evidence.md#saari-at-yliskylän-keskusta) and [Gunillankallio apartment frontages](landmark-evidence.md#gunillankallio-apartment-fronts-on-line-12) keep their municipal shells. The [eastern entrance survey](landmark-evidence.md#eastern-line-12-street-entrances) supplies their mapped entrances. The site notes distinguish measured positions from visual estimates. The distribution contains original geometry and lettering. Reference photographs stay outside the game.

## Kallio and Arkadianmäki

[Karhupuisto](landmark-evidence.md#karhupuisto-from-line-3) documents municipal planting and path geometry, the park inventory and measured street checks. [Parliament House](landmark-evidence.md#eduskuntatalo-on-arkadianmäki) records the source outline, references for the colonnade, estimated step dimensions and ground fit.

## Tram maintenance cars

Checked on 22 December 2026. [Facts and links](vehicles.md#maintenance-cars-1) are with the vehicles. Photographs from [Suomen Raitiotieseura](https://www.raitio.org/suomen-raitiotiet-ja-raitiovaunut/helsingin-raitiotiet/raitiovaunut-hkl/kalusto/tyovaunut/hkl-2010-2012/), Flickr and the press were only looked at. None is stored in the repository or copied into a texture, and the models carry no maker's or operator's marks.

## Streets on a hall

For road bridges, [the deck survey](../compiler/sources/bridge_scan/build.py) uses class 17 of the City of Helsinki laser scan of June 2021, CC BY 4.0. The [survey specification](https://kartta.hel.fi/avoindata/dokumentit/2021_Laserpisteet_kuvaus.pdf) defines the classes. For the 2.28.0 road outlines, all 463 quarter sheets selected within or touching Helsinki were checked. There are 163,046 reduced points. On 110 sheets no two-metre cell met the return count. Coverage outside Helsinki is partial. Each [sheet](../compiler/overrides/bridge_scan/) records the SHA-256 of its LAZ file and one observed point at the median height of each 2 m cell with at least eight returns. Coordinates are local metres and N2000 heights.

Run `python compiler/sources/bridge_scan/build.py compiler/overrides/bridge_scan 681500b` with laspy and lazrs to reproduce a sheet. The script downloads one LAZ file at a time and checks the recorded hash before replacing measurements. Use `--list CITY` instead of a sheet name to find missing quarter sheets from the road outlines in a compiled city. The map extends beyond the survey. Add `--boundary FILE` with the [Helsinki regional municipal boundaries in EPSG:3879](https://kartta.hel.fi/ws/geoserver/avoindata/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=avoindata:Seutukartta_aluejako_kuntarajat&srsName=EPSG:3879&outputFormat=application/json) to list only sheets touching Helsinki (selection file SHA-256 `93ae0e531c1fa91da58176955456a3ca120c353a7dccb356bdbf02799f4f447b`). Run `python qa/bridge_heights.py CITY --before OLD_CITY --csv slabs.csv --strict` to compare the median signed error of each slab with four or more cells. The check includes bridge ends. It fails if a measured slab disappears or fewer than nine in ten are within 0.5 m. Check the sheet list separately to establish coverage.

`compiler/sources/slabs/build.py FOLDER CITY STORE` measures `compiler/overrides/street_slabs.json`. It needs `laspy` and `lazrs`, and downloads two sheets of the city's laser scan of June 2021 by City of Helsinki, CC BY 4.0. [The specification](https://kartta.hel.fi/avoindata/dokumentit/2021_Laserpisteet_kuvaus.pdf) lists the classes. The script reads ground (2) and bridge decks (17).

| Sheet | SHA-256 |
| --- | --- |
| [677504a](https://ptp.hel.fi/DataHandlers/Lidar_kaikki/Default.ashx?q=677504a&y=2021) | `1234ccd12e5aeeabb6941f3e6170f9188af631c1546f72336273d5dae14c9708` |
| [677504b](https://ptp.hel.fi/DataHandlers/Lidar_kaikki/Default.ashx?q=677504b&y=2021) | `a52895346f0b2c39a80b6f02d9740101c21037c09f97d0dd5a18af9bcc8d84a6` |

The slab is where the scan stands more than 1.5 m above the ground that the compiler blends, up to the houses beside it and down each street until it is level with the ground. Its heights are a 6 m grid. Half of the scan lies within 3 cm of it and 95% within 36 cm, most of the rest along the edge, where the slab bends down to the ground of the game.

## Launch film

[Yli veden](../media/film/README.md) uses the game’s original tram model, existing city and type assets, and original music, synthesis and animation. The route overlay reads the same compiled map geometry as the game. The [landmark shortlist](landmarks.md) uses horizontal offsets from the existing HSL and OpenStreetMap survey inputs. No new asset downloads are required.

The models, textures and sounds in [`src/scene/antics`](../src/scene/antics/index.ts) are drawn and synthesized in code for RATIKKA. They use no outside asset, photograph or recording.

## Five city landmarks

The [civic model inventory](landmark-evidence.md#five-landmarks-along-the-inner-network) lists the Helsinki survey records, OSM identifiers, photographic references and estimates for Oodi, Musiikkitalo, the National Opera, Kallio Library and Paavalinkirkko. These use the existing Kaari inputs. No photographs, external meshes or new textures are distributed.

[Upper storeys and standing seams](buildings.md) derive from each packed Helsinki building and the existing colours. No new downloads or geometry sources.

The [western crossings and Tilkanvierto link](track-evidence.md#lines-4-and-10) and [Ilmalantori terminal](rails.md) reuse the Kaari municipal surface, building and OpenStreetMap extracts. The linked City of Helsinki planning documents informed the clearance and square-level interpretation. The game contains no extracts of their illustrations.

The [Ilmala waterworks inventory](rails.md) records the two RATU IDs, mapped retaining walls, staircase, HSY archive, Helsinki planning section and street photographs used for the original models. No photographic textures or external meshes are required.

## Korkeasaari tram shelters

[WSP Design Studio's 2026 portfolio, page 72](https://www.wsp.com/-/media/service/finland/documents/portfolio_wsp_design_studio_2026.pdf#page=72) describes glazed steel shelters, green roofs, timber seats and leaning rails, and live departures at Mischan ja Maschan aukio. The [opening photograph of 7 November 2026](https://commons.wikimedia.org/wiki/File:Ensimm%C3%A4inen_raitiovaunu_saapuu_Korkeasaareen.jpg) guided the dark frame, folded roof profile and glazing in preference to the earlier [city rendering](https://kruunusillat.fi/rakentaminen/korkeasaari/).

The model estimates the bay dimensions, lighting, glass markings and furniture layout. Both stops use the existing packed platform coordinates and HSL service data. These are visual references only. The game contains no copies of the images.

## Street lamps

[`compiler/sources/lamps/fetch.py`](../compiler/sources/lamps/fetch.py) caches the lamps in the City of Helsinki's [register of public areas](https://hri.fi/data/fi/dataset/helsingin-kaupungin-yleisten-alueiden-rekisteri) (YLRE). Helsinki Region Infoshare lists the register as [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit the City of Helsinki, Urban Environment Division. The requests select `alatyyppi='Valaisimet'` from two layers of one WFS in EPSG:3879, `avoindata:YLRE_Katuosat_piste` for streets and `avoindata:YLRE_Viherosat_piste` for parks. The script keeps the ID, mount and position in ID order, so an unchanged register gives the same bytes. The copy of 22 December 2026 has 44,026 street lamps, 27,149 park lamps and SHA-256 `27ce6eda619f9dd080717219a746df7c9095a44c0aae4679c169daa969472149`. A manifest beside it records the URL, licence and retrieval time.

The register covers streets and parks that Helsinki maintains. Espoo, Vantaa and Kauniainen are absent and keep their OpenStreetMap and estimated poles. The register gives no lamp height, wire or wall position.

The [lamp compiler](../compiler/streetlamps.py) runs on finished tiles.

- An OpenStreetMap pole within 8 m of a registered pole keeps its position and ID. New poles have IDs starting `ylre:`.
- A registered pole whose place is taken, mostly by our carriageway or a low wall, moves to the nearest free pavement within 3 m. It stands behind the kerb, 0.6 m from the line of a path and 2.4 m from a track. Without such a place it is left out. On map 18 this brings back 511 of the 1,188 missing street lamps and 104 of the 163 missing park lamps.
- Registered hanging lamps, and lamps of unknown type over a carriageway, hang between the two nearest facing walls. The lantern is 8 to 11 m above the street, within the 7 to 11 m of the city's lighting guide. A lamp without two walls is left out, since the register does not locate the posts that carry it.
- Dark streets with facades at least 9 m high on both sides, 8 to 32 m apart, get estimated lamps about 26 m apart. Their IDs start `estimated-hanging:`. Bridges, squares and streets with lamps are left alone.
- Dark main streets between tall buildings that are too wide for a wire get estimated lamps too. A lamp arm on a tram mast comes first, with an `estimated-mast:` ID. Poles at the kerb fill the rest at about 28 m, with `estimated-pole:` IDs, clear of crossings, platforms, rails and doors.
- Dark side streets with houses at least 9 m high on one side only, as beside a park, get one row of 8 m poles at the kerb, about 28 m apart. The row stands on the side with more places, or else away from the houses. It keeps 2 m from walls, clear of gateways, and 17 m from park lamps. Their IDs start `estimated-row:`. The register has no lamp on many of these, for example around Karhupuisto.
- Park lamps stand where the register has them, as 5 m poles. Paths without a registered lamp stay dark.
- Wires stay 0.6 m from tram span wires, 1 m from masts and 0.8 m from tree trunks. Over tram rails they are at least 7.1 m up.
- Bollards, floodlights and lights set in the ground are skipped.

To add lamps to a finished bake, run `RATIKKA_OUT=PATH .venv/bin/python -m compiler.streetlamps` with the line profile and geodata of that bake.

## Scanned materials

[`scripts/materials.py`](../scripts/materials.py) fetches six scans, checks them against the SHA-256 hashes in [`materials.json`](../scripts/materials.json) and packs them into `web/materials`. For the smaller textures, run the same packer with `--size 512 --out web/materials/phone`. The raw pictures stay in `.local/materials`. Licences were read on 25 December 2026: [ambientCG](https://docs.ambientcg.com/license/) and [Poly Haven](https://polyhaven.com/license) both give their assets away under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

| Layer | Scan | Width in the game |
| --- | --- | --- |
| Setts | [PavingStones070](https://ambientcg.com/view?id=PavingStones070), ambientCG | 1.5 m |
| Slabs | [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02), Poly Haven | 1.8 m |
| Asphalt | [Asphalt 04](https://polyhaven.com/a/asphalt_04), Poly Haven | 0.8 m |
| Plaster | [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall), Poly Haven | 4 m |
| Brick | [Brick Wall 10](https://polyhaven.com/a/brick_wall_10), Poly Haven | 1.9 m |
| Roof metal | [Galvanized Sheet Metal](https://polyhaven.com/a/galvanized_sheet_metal), Poly Haven, [CC0 1.0](https://polyhaven.com/license) | 2 m |

The steel layer stores photographed roughness in place of joint height. The [source inventory](../scripts/materials.json) records the SHA-256 of each 2K diffuse, OpenGL normal and roughness image.

The script evens out stains, turns green joints to sand and gives every layer the same average brightness. The city's own colours then set the tone of each street, so a scan can be changed without repainting the city. See [scanned ground](graphics.md#scanned-ground).

## Building register

[`compiler/sources/buildings/fetch.py`](../compiler/sources/buildings/fetch.py) caches the [buildings of the capital region](https://hri.fi/data/fi/dataset/paakaupunkiseudun-rakennukset) from Helsinki Region Environmental Services (HSY), listed by Helsinki Region Infoshare as [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit HSY. It reads the layer `asuminen_ja_maankaytto:pks_rakennukset_paivittyva` of `https://kartta.hsy.fi/geoserver/wfs` in EPSG:3879, sorted by permanent building ID, 8,000 at a time. The copy of 23 December 2026 has 154,154 buildings in 20 pages, 182 MB, and SHA-256 `257123993b3fa9469ac5ef93b13d982bbdd1ffa1d0a5140061600aae9562c7ce` over the pages in order. The register is updated all the time, so a new copy has another hash. A manifest beside it keeps the hash of each page, and pages that are there are not fetched again.

The compiler reads storeys, floor area, construction year and cladding. See [building heights](buildings.md).

## Roof heights in Espoo

[`compiler/sources/roofs/fetch.py`](../compiler/sources/roofs/fetch.py) reads the buildings of the [City of Espoo's 3D city model](https://kartat.espoo.fi/) from its open WFS, `https://kartat.espoo.fi/teklaogcweb/wfs.ashx`, layer `bldg:building_lod2`, in EPSG:3879 and N2000 heights. The licence is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit the City of Espoo. It asks for 1,683 squares of 500 m and keeps the lowest wall, the mean and the highest part of the roof, its spread and the outline of each building. The model itself is not kept. The copy of 25 December 2026 has 59,926 buildings, 18 MB, and SHA-256 `3735b6d6837075b77fd4083697e5cf7b8572eac0bf3fdb4ee631d99c159e93fb`. Delete the file to fetch a newer one.

For stepped roofs, run `.venv/bin/python -m compiler.sources.roofs.parts .local/espoo compiler/overrides/espoo_roofs.json` after fetching those heights. It downloads the 500 m squares with roofs at least 25 m high and a spread of at least 8 m. The 26 December 2026 extract from the same City of Espoo WFS contains 115 candidate profiles and the SHA-256 hashes of all 85 source sheets. The key is the SHA-256 of the survey outline in the height file. A changed outline therefore needs a fresh profile. Raw CityGML stays outside Git.

## Kerbs

[`compiler/sources/kerbside/fetch.py`](../compiler/sources/kerbside/fetch.py) caches the City of Helsinki's [parking bays](https://hri.fi/data/fi/dataset/helsingin-pysakointipaikat) and the litter bins and bollards of its [register of public areas](https://hri.fi/data/fi/dataset/helsingin-kaupungin-yleisten-alueiden-rekisteri). Both are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit the City of Helsinki, Urban Environment Division. The copy of 23 December 2026 has 8,754 bays, 8,985 bins and barriers, and SHA-256 `45230319491e33e6d091c7fe617ee33ed1183d9fb43841aeca71adef11738af4`.

Run `python -m compiler.sources.kerbside.verges` to cache the YLRE edges between carriageways, cycle lanes, pavements, grass and driveways. The five queries in `verges.manifest.json` cover 115,860 surfaces on 30 December 2026. The SHA-256 of `verges.json` is `7793d7ac5c2c9d3ab0affeaa32ef0c8b2a4ac45d101f6f41991f1eb954627684`. The City of Helsinki, Urban Environment Division supplies the outlines under CC BY 4.0. The game supplies the 11 cm stone profile and lowers it at openings. The register has no levels, so `upper` in `compiler/verges.py` leaves out whatever lies on the outline of a bridge: the ground of a tile there is the way underneath.

Run `python -m compiler.sources.kerbside.parking` to cache the **Pysäköintialue** polygons from the same public area register. Keep `parking.json` and `parking.manifest.json` next to the bays. The 30 December 2026 extract contains 3,768 simple polygons with surface materials in EPSG:3879, SHA-256 `a62830a640ebc7699a8635e9be728cb7da65f5c26f15ae7050fe781b1d52a9ac`. The manifest records the query and CC BY 4.0 attribution to the City of Helsinki, Urban Environment Division.

Only straight strips up to 3.4 m across supply parallel places along the nearest street. The compiler leaves marked bays and lanes first choice, including reserved and empty bays. It checks parking restrictions on that side of the street, keeps 3 m clear of mapped fire hydrants and applies the same checks for traffic, doors, stops and crossings as for marked bays. Larger lots and bridge parking areas supply no extra places. The register gives the material but no height. Asphalt and setts continue to the road on the existing ground, with the kerb beyond the mirrors. A cycle lane, a tram track or a steep lip between the bay and the street leaves the place empty.

Run [`.venv/bin/python -m compiler.sources.kerbside.utilities`](../compiler/sources/kerbside/utilities.py) to fetch **Kaivot** and **Jakokaappi** from the same register. Keep `utilities.json` beside `kerbside.json` in the source cache used for the bake. If the parking register is present without the utility register, the bake stops before terrain work. The kerb summary includes counts for manhole covers, gullies and cabinets even when a count is zero.

The extracts of 26 and 29 December 2026 in EPSG:3879 each yielded 43,035 usable points after excluding pumps and unknown fittings. Both copies of `utilities.json` had SHA-256 `def704afdb85c4f39fae8a0152089c5845174293501b02ae70da55594a25c9e9`. Keep `utilities.manifest.json` with the extract for its query, retrieval time and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) attribution to the City of Helsinki, Urban Environment Division. The rebuild record lists the two kerb registers separately.

The [kerb compiler](../compiler/kerbside.py) runs on finished tiles, after the lamps.

- The compiler reads parking restrictions and entrances from the extent's pinned Helsinki OpenStreetMap PBF. It joins them to the normalised ways by ID. With the register present, these records replace the guesses made during lamp placement.
- A mapped parking lane needs a permitted side and continuous asphalt or setts up to the kerb. Surface car parks get rows along straight edges that leave room to reverse. Private lots stay empty. The arrangement and occupancy of these rows are estimates.
- Before clearance checks the compiler tries seven out of eight marked or street places and three out of four places on car park edges. A parallel row allows 5.6 m per car. Reserved bays, loading zones, bans and bays at a slant stay empty. Within a wide marked bay a car can move sideways to leave room for traffic.
- A car needs paved, even ground under the largest body (4.86 × 1.90 m). Traffic clearance includes the mirrors (2.25 m across). It keeps 1.95 m from the middle of a track, 5 m from a crossing, 12 m from the sign of a stop and 2 m from a platform. It also keeps clear of walls, trees, posts, walking routes, cycle paths and the lines that cars, buses and cyclists follow.
- Car lanes shift to what these cars and the empty bays between them leave of the road, and never lean towards a parked car. On tiles marked `kerbParking` they also allow for estimated cars. Older tiles can put those cars in the middle of a lane.
- In builds without a kerb register, an estimated car (`offroute-car:`) stands right at the kerb, on the side with more room, and only where 1.4 m stay free beside every line that cars and buses follow, and 0.6 m beside those of cyclists. On residential streets the two edges of the surveyed carriageway are measured separately. An eight-metre street can have 5.25 metres on one side of the mapped line and 2.75 on the other. Only the wider side has room. Where there is no survey the street model gives the widths.
- Where the register places a car, estimated cars within 25 m give way.
- Bins keep 0.95 m from the middle of a walking route and bollards 0.6 m. Both keep 1.6 m from doors. Ashtrays, recycling bins and movable barriers are skipped.
- A cabinet needs room for both doors and a clear walking route. Manholes and gullies follow the paved surface and stay off platforms, bridge decks, tracks and crossings.

To fill the kerbs of a finished bake, run `RATIKKA_OUT=PATH .venv/bin/python -m compiler.kerbside` with the line profile and geodata of that bake.

## Metro expansion terrain

With the [HSL feed](surveys.md#hsl-timetable) at `.local/sources/hsl/hsl.zip`, run
`.venv/bin/python -m sources.metro_ground` to fetch missing sheets and check
both platforms at each of the 14 stations beyond Tapiola and Itäkeskus.
Use `--offline` to check cached files only. Use `--cache PATH` to select
another source directory. The default build skips this step.

The command checks SHA-256 before sampling the [National Land Survey 2 m model](https://www.nic.funet.fi/index/geodata/mml/dem2m/2008_latest/L4/L41/)
(CC BY 4.0). [Base pins](../compiler/sources/extent/base.sha256) cover L4133F.
[Extent pins](../compiler/sources/extent/sheets.sha256) cover L4134E, L4131H and L4131G.
[Metro acquisition](../compiler/sources/metro_ground.py) pins `metro/L4131E.tif` to
`4082e4803efcaa200a1ef31e754d3727c930ad4311de21c2ee9e2bd519c8fab9`.

Each output row gives the station, GTFS stop ID, sheet and N2000 ground
height in metres at the projected EPSG:3067 position. The command exits
with an error for missing sheets, incomplete platform pairs or invalid
samples. Ground coverage at these points establishes neither rail heights
nor coverage between stations.

## Niittykumpu reference material

The [station notes](metro-stations-west.md) link the HSL sheet, Espoo
drawings and reference photographs checked on 20 December 2026. Keep these
outside the game. The covered approaches use the existing packed footprints
and the [OSM extract](https://api.openstreetmap.org/api/0.6/map.json?bbox=24.7611,60.1702,24.7634,60.1719)
(© OpenStreetMap contributors, ODbL). The API returns current data. Compare
object IDs and the L4131H samples before revising the fitted level.

| Reference | SHA-256 of local copy |
| --- | --- |
| HSL 11 August 2025 | `24ca61d8328757de331bb4beb97ed52c8af5302a7bcd56ed1b094e15d017f9a9` |
| Espoo 6916/002 | `20755cdc1fbb6137f78c6b7fb622158b994fd0043d2e44e3e5cff87f95e7e35a` |
| Espoo 6916/010A | `0d362c250769ac3c483b1376bd66bea91af39da392a4e0ab28cd363231a2e378` |
| Espoo 7470/902A | `656cea8ed606ded0456e553c0dd2543e64ec2b15611dc4e8b8ae961699173eb2` |
| OSM JSON | `f45765d77508f73eeb0b233296a53739180ab173ee693ba1c69c32c8a0a6cc2e` |

## Tapiola façades

The [HSL station map of 11 August 2025](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/tapiola_865x1180_11082025.pdf) locates the entrances around AINOA.
[SarcSigge’s street view](https://sarcsigge.fi/wp-content/uploads/2024/02/2400px_002_AINOA_Espoo_2025_photo_SarcSigge_Vesa_Loikas-300x300.jpg) shows continuous shop glazing below pale perforated concrete.
[The reverse view](https://sarcsigge.fi/wp-content/uploads/2024/02/2400px_010_AINOA_Espoo_2025_photo_SarcSigge_Vesa_Loikas-300x300.jpg) shows the light apartment end walls.
The [architects’ gallery](https://sarcsigge.fi/projects/ainoa-shopping-center/) also shows glazed balconies facing the square. The game approximates these with existing window bays and pale swatches. No photographs are packaged.

The [client](../src/town/buildings/index.ts) matches the 25 misclassified Geometry 20 shells by OSM way or relation ID. The [extent importer](../compiler/sources/extent/build.py) retains historic, heritage and start date tags for future builds. Refresh the normalized extent from the pinned PBF to include those tags.

## Kivenlahti rail levels

The [offline supplement](metro-stations-west.md) reuses the pinned Metro OSM and HSL inputs. The 2012 Länsimetro project plan linked there has SHA-256 `165aca1235e52059b71fe97a0862236622147336e0038bcee6647d89b6d134e4`. Only the five platform design levels enter the compiler. Keep the report, diagrams and photographs outside the game. No redistribution rights assumed.

### Kivenlahti city source preflight

Generate the [rail supplement](metro-stations-west.md) and point the
read-only check at the previous extent manifest and pinned source cache.

```sh
python -m qa.kivenlahti_sources /tmp/kivenlahti21.json "$PREVIOUS/extent/manifest.json" --cache "$CACHE"
```

With Matinkylä's `-63 -39 40 13` grid, both track tails, all platform
corners, mapped subway entrances within 300 m of each platform centre and
the Meritie handoffs at cc9bee6d fit in `-92 -39 40 17` (7,392 tiles).
The westmost track reaches x = −17521.234 and the southernmost reaches
z = 3178.863. The source builder adds a 192 m border on every side.

For a later assembly use a **separate checkout with its own writable
.local/sources/extent**. Copy the pinned inputs including `extent/raw`
and `metro/L4131E.tif` there first. The following command replaces extent
outputs in that checkout.

```sh
python compiler/sources/extent/build.py --offline --kivenlahti --tiles -92 -39 40 17
```

The flag checks the Metro pin and overlays L4131E after the 10 m sheets.
Without it, the old extent inventory stays unchanged. The padded MML scan
found 47,014,227 one-metre cells outside fine coverage before municipal
overlays. Coarse sheets cover the gaps. All five station centres, 12 mapped
entrances and four Meritie probes have 2 m ground samples. Each has closed
OSM building ways, roads and outdoor path candidates within 192 m. Counts
exclude ways starting outside the probe envelope plus 384 m and omit
multipolygon relations. They establish local source presence only.
Municipal Helsinki street polygons do not extend to these stations.

Meritie A door and walk start sample 2.325 and 1.986 m N2000. B samples
2.059 and 1.691 m. These are containing DEM cells. The finished plaza
levels, packed walk surfaces and connections to the doors remain unverified.

## Ring Rail

Run `python -m compiler.ring_rail .local/sources .local/ring.json` for the
[HSL week](surveys.md#hsl-timetable) beginning 14 December 2026. The compiler joins
[OpenStreetMap relation 358139](https://www.openstreetmap.org/relation/358139)
and [357191](https://www.openstreetmap.org/relation/357191) separately.
The input is `osm/Helsinki.osm.pbf`, SHA-256
`46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`,
© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
The output records both source hashes. Preserve null speed limits for review.
Stop distances are ordered projections of HSL coordinates. Some reference
points lie at the buffers or across the yard. Fit the train to the platform
before using these distances for boarding.

### Ring Rail north of Pasila

The optional local branch overlay uses the Helsinki 1 m municipal terrain
mosaic `extent/helsinki/raw/terrain.tif` (SHA-256
`c49f7e066a5b8a97b9bc1154c1feac72551b3a47def767d4cda03c3dfd490a13`).
Sample the I and P paths every 20 m from Pasila in EPSG:3879. Read N2000
ground levels, bridge over the upper street returns and add 0.36 m to
estimate rail heads. The [control points](../compiler/ring_north.py) join
the earlier profile at local z = −3480 m. OSM ways 479861045 and 724036616
give the sides of Ilmala's island. Käpylä uses 26504264 and 479891318.
© OpenStreetMap contributors, ODbL.

The [Ilmala platform](https://pupupukaya.sblo.jp/s/article/190406551.html)
and [oblique approach](https://commons.wikimedia.org/wiki/Category:Ilmala_railway_station)
show the dark canopy, glass windscreens, adjacent bridge and signs.
[Käpylä](https://mediani.fi/product/asemamainonta-kapylan-rautatieasema-2-pystynayttoa/3612/)
shows side platforms with a fence between the tracks. A second Käpylä
photo on Wikimedia returned HTML. The HSL printable map request returned
a browser check. Station access layouts remain unverified. Reference
photos stay local.

Ilmala's canopy uses the hipped outline of OSM way 1555932130.
The two platform polygons enclose two stair wells. The canopy overhangs
the southeast end by about 0.9 m. The posts, glazing, seating, lights
and signs follow the platform photos above. Their spacing and heights
are estimates. The compiled outline measures 90.94 by 6.29 m.

### Halls of Helsinki Central

Looked at on 24 December 2026 for the plan in `src/town/landmarks/asema/hall-plan.ts`. Nothing of them is stored in the game.
[OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL) gives the street doors n315279614 and n315279616, the lobbies and the stairs to the Metro.
The [list of advertising places](https://paarautatieasema.fi/info/mainonta) and [accessibility page](https://paarautatieasema.fi/info/esteettomyys) are the station owner's, all rights reserved.
[Commons photographs of the interior](https://commons.wikimedia.org/wiki/Category:Interior_of_Helsinki_Central_railway_station) are CC BY-SA 4.0 and 3.0, CC BY and CC0.
The stairwell of exit J and the main doors follow photographs of the hall from [April 2020](https://commons.wikimedia.org/wiki/File:Great_hall_of_the_Central_Station_in_Helsinki,_Finland_during_the_COVID-19_pandemic,_2020_April.jpg) (CC BY 4.0), [September 2023](https://commons.wikimedia.org/wiki/File:Diagonal_view_of_interior_of_Helsinki_Central_railway_station_on_an_evening_in_September_2023.jpg), [December 2023](https://commons.wikimedia.org/wiki/File:Interior_of_Helsinki_Central_railway_station_with_a_puddle_on_the_floor.jpg) and [2025](https://commons.wikimedia.org/wiki/File:Helsingin_p%C3%A4%C3%A4rautatieaseman_aula_2025L-3-marit_Henriksson.jpg) (all CC BY-SA 4.0). They gave the measures.
Photographs from [May 2022](https://commons.wikimedia.org/wiki/File:Central_station,_Helsinki_%28IMG_20220521_102942_1-RR%29.jpg) (CC BY-SA 4.0) and [2015](https://commons.wikimedia.org/wiki/File:Up_the_stairs_into_the_great_hall_of_Central_railway_station_in_Helsinki,_Finland,_2015.jpg) (CC BY 2.0) confirmed them.
The clock and the letters over the main doors follow photographs from [October 2024](https://commons.wikimedia.org/wiki/File:Entrance_to_Helsinki_Central_railway_station_in_October_2024.jpg) (CC BY-SA 4.0) and [December 2022](https://commons.wikimedia.org/wiki/File:Helsinki_Central_railway_station_main_entrance,_Finland,_2022_December.jpg) (CC BY 2.0).
The state after the renovation was looked at on 31 December 2026, all rights reserved by their publishers: the station's [news and pages](https://paarautatieasema.fi/), its [museum](https://paarautatieasema.fi/kansalaismuseo) and [letting plan](https://paarautatieasema.fi/toimitilat), a [report on the closed gateway hall](https://www.vantaansanomat.fi/paikalliset/8369735) of March 2025, and reports by Yle, [74-20204607](https://yle.fi/a/74-20204607) and [74-20158474](https://yle.fi/a/74-20158474).
OpenStreetMap also gives the doors of the west wing. Photographs in the same Commons category, from May and November 2026 (CC BY-SA 4.0), show the long hall, the lobbies and the restaurants.
No photograph was found of the gateway hall after its works, or of the eight-sided kiosks after 2024. The game leaves those kiosks out.
See [what is known and what is invented](commuter-rail.md#central-halls).

### Ways beneath the tracks of Helsinki Central

Looked at on 31 December 2026 for `src/stations/rail/central-tunnel-plan.ts`. No picture is stored in the game.
[OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), read through Overpass at 12:42 UTC, gives the outlines, stairs, lifts and names.
Finnish Wikipedia on the [station underpass](https://fi.wikipedia.org/wiki/P%C3%A4%C3%A4rautatieaseman_k%C3%A4velytunneli) and on [Kaisantunneli](https://fi.wikipedia.org/wiki/Kaisantunneli) (CC BY-SA 4.0) gives years, lengths, widths and heights.
Photographs on Wikimedia Commons (CC BY 4.0 and CC BY-SA 4.0) gave the finishes: the [underpass](https://commons.wikimedia.org/wiki/File:Underpass_at_the_Central_Station_in_Helsinki,_Finland,_2021.jpg) on 4 September 2021, and [Kaisantunneli](https://commons.wikimedia.org/wiki/Category:Kaisantunneli) since 2024.
See [what is certain, estimated and invented](commuter-rail.md#ways-beneath-the-tracks).

### Ring Rail station diagrams

See the [dated HSL inventory and layout audit](ring-stations.md) for all
24 stations, source URLs and SHA-256 hashes. The directory's Oulunkylä
edition of 11 August 2025 replaces the older PDF found through search.
The current map includes tram 15. The directory opened through the web
reader and all 24 originals downloaded from HSL's static file host.

The outer overlay uses OSM ways 852607669 and 852607670 at Huopalahti.
At Oulunkylä the two sides are composed of 34858637, 34858638, 34858640,
462401132–462401134 and 479889310–479889312. The branch profiles continue
the 20 m samples from the Helsinki municipal terrain, excluding the street
crossings. These are fitted rail heights. The photographs show
[Oulunkylä tracks 3 and 4](https://mediani.fi/product/asemamainonta-oulunkylan-rautatieasema-2-pystynayttoa/3614/),
[the length of its roof](https://commons.wikimedia.org/wiki/File:Oulunkyl%C3%A4_station.JPG)
and Huopalahti's [timber supports](https://vaunut.org/kuva/288) and
[platform ends](https://vaunut.org/kuva/161).

### Regional Metro and Ring Rail bake

For the complete I/P alignment and both Metro branches, use a separate writable
copy of the Kivenlahti source cache and run `python compiler/sources/extent/build.py --regional`.
Use `--offline` once the seven additional sheets are cached. This preset includes
the western survey. It retains 174 × 124 candidate cells at 192 m per cell,
from (-108, -99) inclusive to (66, 25) exclusive. The outermost measured track
points have at least 1.5 km to the boundary. The source raster includes another
192 m on each side. Water-only cells can be omitted from the packed city.

The published city still starts at column -100. The [next full bake](coast-line.md#inputs-for-the-next-full-bake)
takes the eight new columns.

The [MML 2 m survey](https://www.nic.funet.fi/index/geodata/mml/dem2m/2008_latest/L4/L41/)
adds L4134B, D and F for the northern loop, and L4131D and F for the coast line west of
x −12206. The [10 m survey](https://www.nic.funet.fi/index/geodata/mml/dem10m/2019/L4/L41/)
adds L4141 and L4143 along the northern border. The assembler checks SHA-256
pins in `REGIONAL_SHEETS` and applies coarse data before finer surveys.
This changes terrain coverage only. Service and public release selection remain separate.

### Regional wall finishes

Regional OSM footprints retain single recognised building:material values and explicit six-digit hexadecimal building:colour values during extent assembly. Registry buildings still take priority. Reassemble the source extent before recompiling to pick up these properties. No new download is required with the original PBF available. The private Puistola model uses the owner's replacement canopy photograph and the HSL diagram in [Ring Rail stations](ring-stations.md). Tapuliaukio brick and glazing are fitted estimates from the [local plaza photograph](https://kaupunginosat.fi/tapulikaupunki/wp-content/uploads/sites/43/2022/05/Tapulipaiva-2008-1.jpg) and [Helsinki street view](https://kerrokantasi.api.hel.fi/media/images/2022/08/41eZz6qZ.jpeg).

### Regional railway equipment

[Rail equipment](../compiler/rail_equipment.py) reuses the BBBike Helsinki OSM extract (SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`, © OpenStreetMap contributors, ODbL 1.0). Signal records retain the OSM node ID. Positions snap to a compiled track within 1.5 m and shift 3 m to a clear side. Side, orientation, dark double-sided heads and dimensions are scenic estimates. They convey no movement authority.

The compiler estimates gantries at 48 m intervals with a 2.55 m minimum post offset from all track centrelines. It excludes the authored Helsinki approach, mapped bridges, railway tunnels, platforms and compiled station islands and decks. Wide yards and fragmented ways can have gaps. Messenger spans follow the compiled grade between supports on the same line up to 72 m apart. The sag and five intermediate droppers per span are illustrative.

## Suburban retail frontages

[Retail frontage inventory](../scripts/retail.py) uses the same [BBBike Helsinki extract](https://download.bbbike.org/osm/bbbike/Helsinki/) (SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`, © OpenStreetMap contributors, ODbL 1.0). The city packs retail, commercial and office use together. Only `building=retail` qualifies for the additional displays. A supermarket or convenience store takes a single food frontage. Only a retail shell or mall with several mapped shop nodes gets a row of individual shops. The signs, displays and entrance positions are illustrative.

Run `.venv/bin/python scripts/retail.py .local/sources/extent/osm/Helsinki.osm.pbf web/city > src/town/buildings/shopfronts/retail.ts` against the pinned city when footprints, platforms or track alignments change. The inventory stores stable building IDs and eligible wall indices. It excludes walls near mapped stops, platforms, tracks or tile barriers. The client checks pavement, grade and standing room before placing windows.

## Coast line snapshots

Fetched on 22 December 2026 for the [coast line](coast-line.md). They stay in the local cache under `coast/`. The regional extent uses `osm/west-strip.osm` and the two height sheets. The rest is evidence. The HSL station maps and the agency's design maps, with hashes, are in that guide.

| File | Source and terms | SHA-256 |
| --- | --- | --- |
| `hsl_lahiljuna_06_2026.pdf` | HSL commuter train map. All rights with HSL. | `a6051f2028174f87354bef3cc94b2b1b1100859338195c94a847faa9285f7c88` |
| `Helsinki-2026-12-19.osm.pbf` | [BBBike](https://download.bbbike.org/osm/bbbike/Helsinki/), modified 19 December 2026 16:27 UTC. © OpenStreetMap contributors, ODbL 1.0. Compared only. The build keeps the pinned extract. | `482ceecd60604fb277dcac2a228c3194b72230f86b6dee9ffb4266c51391b2b7` |
| `kauklahti-west.osm` | [OSM API](https://api.openstreetmap.org/api/0.6/map?bbox=24.555,60.172,24.600,60.190), same terms | `d97729f1e23cf0b3dbe2f4cd8604f729c93b42be1d0a8956d59ca5e521860425` |
| `west-strip.osm` | [Overpass API](https://overpass-api.de/), same terms. See the [query](#western-strip). | `ccc0c2d1637db0f13f7ca2b91a64e81bc582a864d8d407dc4b4ea2b16f03da2a` |
| `L4131D.tif` | [National Land Survey 2 m model](https://www.nic.funet.fi/index/geodata/mml/dem2m/2008_latest/L4/L41/), CC BY 4.0 | `b24fe31eeb761f50fcd7a595f478965c4ccbd021d6bf5711343d5d1e5523c34a` |
| `L4131F.tif` | Same | `0820e0fd17eecda16239f395e01a9edd5132bcdcd5592e6620ee34a41b3aa808` |
| `train.json` | [HSL boardings by station](https://hri.fi/data/en/dataset/hsl-n-nousijamaarat-pysakeittain), trains, November 2016, CC BY 4.0. Fetched on 23 December 2026. Sets the [order of the stations](coast-line.md#order-of-the-stations). | `5408c9ca522cc64c6c78018dcb82d418cc38786d9804c4cc0dbbf4ccaf399488` |

#### Western strip

The pinned BBBike extract ends at x −20047. This strip, 24.560–24.600° E and 60.120–60.345° N, covers the outer columns from the south edge to the north edge. The `date` gives the state of the pinned extract, so the two agree where they overlap. `merge` in the [extent assembler](../compiler/sources/extent/build.py) joins them into `extent/osm/Helsinki.osm.pbf`, which is the file every later step should read. Joined, they hold 4,789,441 nodes, 747,510 ways and 11,689 relations. No way is cut, and 16 railway ways reach past the old edge instead of 2.

```text
[out:xml][timeout:90][maxsize:536870912][date:"2026-12-12T00:00:00Z"][bbox:60.120,24.560,60.345,24.600];
(node;way;relation[type=multipolygon];)->.a;way(r.a)->.w;node(w.a)->.n;node(w.w)->.m;(.a;.w;.n;.m;);out meta;
```

The answer carries the time of the server's data, so a new download has another hash.

Fintraffic's [infra-api](https://rata.digitraffic.fi/infra-api/) 0.8 is open under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit it as `Source: Fintraffic / digitraffic.fi, license CC 4.0 BY`. Coordinates are EPSG:3067. The list of all tracks timed out, so the 93 tracks on these two stretches were fetched one by one and saved in one file.

| Data | Requested as | SHA-256 |
| --- | --- | --- |
| Tracks | `raiteet/ID.json`, 93 requests | `f339b9b6595230e4a584b1654d4cf88124de286467b4f8b965e58fc00e19a629` |
| Platforms | `laiturit.json` | `c813f154ae53d20ad2281ef77b50ae9df291e841d6e29030c5e311a0b99ce276` |
| Switches | `vaihteet.json` | `3e29e27a7dbc2c1ff42829a43e22583cf6cfd45f2ef2bdea90c1b713b904c49c` |
| Bridges | `sillat.json` | `72e0b32f43a71ca48e75178a27e9a2364be8d16731ba6d41b9492a89ff32136e` |
| Tunnels | `tunnelit.json` | `7f6160a9c9cba007207fe17706e1473a8e002cf4e82a0a59b473577271123bee` |
| Level crossings | `tasoristeykset.json` | `78d0f217f3db964ba2bf022137e46473d19d8f261175561fa3607249647d2d30` |
| Traffic operating points | `rautatieliikennepaikat.json` | `500cda975350d8e924b76be6ee955b9d11ab8ed563ec3f655c02ab31625854c5` |
| Railway lines | `radat.json` | `0ea26c26e6dcaf3e31d29afc3772e651c528cc5379e05fd9dd032c6183d43f55` |

#### Train tracks

Which track every train used, and when it came and left, from Fintraffic's [train data](https://www.digitraffic.fi/en/railway-traffic/) at `https://rata.digitraffic.fi/api/v1/trains/DATE`, under the same licence. The [tracks at Helsinki](coast-line.md#tracks-at-helsinki) follow the first two days. Nothing reads the files at build time.

| Day | SHA-256 |
| --- | --- |
| 15 December 2026, a Tuesday | `a06c1bae80ff166c76f4d2422982619ac56f2f12ec65656468fd2dfca61afcee` |
| 19 December 2026, a Saturday | `5a3648823315da631cafc87e3d0464f91d36efa06b50436dadbcbec9cf1e0d7e` |

#### Long-distance trains

`python -m compiler.sources.rails.long_distance OUTPUT` fetches the trains and their vehicles for the week from 14 December 2026, from `trains/DATE` and `compositions/DATE` at `https://rata.digitraffic.fi/api/v1`, under the same licence. It keeps the times and tracks at Helsinki, Pasila, Tikkurila and Leppävaara, and leaves out museum trains and cancelled ones. The answer is 876 trains, SHA-256 `f117cee99d3de536da2dfbf8747abd0b0cc2a42e52218523675a221d3655e7b9`. Fintraffic can correct old days, so a new download can have another hash.

#### Commuter train lengths

How many units each commuter train had, from `trains/DATE` and `compositions/DATE` at `https://rata.digitraffic.fi/api/v1` for 15 to 20 December 2026, under the same licence. The [table of lengths](commuter-rail.md#trains-of-several-units) keeps the hours when every train of a line had more than one unit, on each day from Tuesday to Friday, on the Saturday or on the Sunday. The Sm2 trips were checked through 23 December 2026. Nothing reads the files at build time.

## Soundtrack

Checked on 22 December 2026. Eight pieces of the [game’s music](sound.md#music) and the [auditions](../media/score/auditions/render.py) behind them use 276 recordings from two libraries by Versilian Studios, both under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) according to the licence file at the pinned commit.

| Library | Commit | Used for |
| --- | --- | --- |
| [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) | `440300901dfe9275fd84e0b7763af1f8443ae62e` | Violins, violas, cellos, solo violin, plucked double bass, upright piano |
| [Versilian Community Sample Library](https://github.com/sgossner/VCSL) | `c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e` | Free reeds, psaltery, vibraphone, glockenspiel, cymbals, shaker, frame drum, sleigh bells |

[samples.json](../media/score/auditions/samples.json) lists every file with its SHA-256 value. [samples.py](../media/score/auditions/samples.py) downloads them to `.local/samples` and stops if one differs. The recordings stay out of Git. The game ships only the finished pieces.

### Tree bark

The tree atlas takes its bark from `web/materials/bark.webp`, and the ready-made sheets for phones in `web/materials/trees` hold the same bark. These photographs are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The hashes cover the downloaded JPEGs before cropping. The white bark has its broad lighting gradient removed. The other two strips use higher contrast and reduced saturation.

| Use | Source | SHA-256 |
| --- | --- | --- |
| Birch | WiseMan42, [Birch bark from Denmark](https://commons.wikimedia.org/wiki/File:Birch_bark_from_Denmark.jpg), [original](https://upload.wikimedia.org/wikipedia/commons/4/4b/Birch_bark_from_Denmark.jpg) | `657542a7245988fe6f902d8b6f94066cbdc4726ce9360da396fc62680bb3ca45` |
| Linden and other furrowed bark | Poly Haven, [Bark Brown 02](https://polyhaven.com/a/bark_brown_02), [1K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_diff_1k.jpg) | `920fa0bed0c9d78c1d530e99795113afd532d7db746de440f4a85d7c83ed0f1a` |
| Pine and spruce | Poly Haven, [Pine Bark](https://polyhaven.com/a/pine_bark), [1K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pine_bark/pine_bark_diff_1k.jpg) | `89ddfbff0388d30caff902ba600cdf75eb1e651ca71ece6594b5a9b27abb47ab` |

## City bike stations

[HSL via HRI](https://hri.fi/data/en_GB/dataset/hsl-n-kaupunkipyoraasemat) and the City of Vantaa supply the station names, positions and capacities under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The HSL dataset dates from 2021. Stations may have moved. The game places a shorter row where the street has room and simulates availability locally.

| Snapshot | SHA-256 |
| --- | --- |
| [hsl.geojson](https://opendata.arcgis.com/datasets/726277c507ef4914b0aec3cbcfcbfafc_0.geojson), 457 Helsinki and Espoo stations, EPSG:3879 geometry | `90d4f5db6a1eacbe830892fc634d0528b124f2617cd41441f080238e3fa86c8f` |
| [vantaa.geojson](https://opendata.arcgis.com/api/v3/datasets/681a1aea01e34c0d9e11fa06ac4e2c47_0/downloads/data?format=geojson&spatialRefId=4326), 120 stations, longitude and latitude transformed to EPSG:3879 | `af08a39b247891b18a4d60c24d8277dc7b2dba17370fd73dae7142e18134edc8` |

Save the two downloads under those names in one folder. Run `python -m scripts.city_bikes FOLDER STAGE/city` to regenerate the client list and print omitted stations. Repeat after street or building changes. `--mend` moves only the racks that a fence of the new map runs through or that lost their paving, and leaves the others where players know them. The script reads the packed ground and keeps the city files untouched.

Each row follows a mapped street or path. On an open square it follows the paving edge and leaves a two-metre passage. Rows fit 4 to 24 docks within 25 m of the source point. A second search extends to 40 m along the same street. The script excludes platform and bridge footprints, rail access, Metro entrances, walls, fences, vegetation and street furniture. The fitter also reserves the client-built Kalasatama pavilion and lift, the Tietotie street hall and the covered approaches on the Vuosaari branch. Helsinki Central’s east steps extend 2.91 m beyond the wall in [the station model](../src/town/landmarks/asema/wings.ts), so the approach starts at the foot of those steps.

### Grass between tram tracks

Where the street inventory does not record the finish, `compiler/overrides/grass_beds.json` supplies two grass reservations on line 15. The outlines follow the ends of the grass at paved crossings. The sides are estimated from the tracks and the April 2026 [Helsinki orthophoto](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi), © Helsingin kaupunki, kaupunkimittauspalvelut, CC BY 4.0. Mapped streets and paths keep priority. The photos are for inspection only.

[Helsinki WMS](https://kartta.hel.fi/ws/geoserver/avoindata/wms) GetMap 1.1.1, `avoindata:Ortoilmakuva_2026_5cm`, JPEG, EPSG:3879.

| Bounds | Pixels | SHA-256 |
| --- | --- | --- |
| 25496282,6679894,25496342,6679954 | 900 × 900 | `66bf6b12ceec6960ff0b7caab297855571b4df586a62cbec9b93692fed16fa76` |
| 25496220,6679890,25496340,6680080 | 720 × 1140 | `4cbb00c8b08362e1c8982dfbe0f3e4c258560954a87044b5e2febbb51b527929` |
| 25496040,6680040,25496280,6680280 | 720 × 720 | `1196feb0c86a6525ef5fce23383806049bf8c0a918f661efafbd407dd276fd13` |

### Measured planting on line 15

[Helsinki orthophotos](https://avoindata.suomi.fi/data/fi/dataset/helsingin-ortoilmakuvat) lists the 2026 false-colour layer under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit © Helsingin kaupunki, kaupunkimittauspalvelut. The [flight record](https://kartta.hel.fi/paikkatietohakemisto/metadata/?id=691) covers 14–17 April 2026 and lists restrictions on delivery. Keep imagery local. The game uses measured distances along OpenStreetMap ways, © OpenStreetMap contributors, ODbL 1.0.

Read the Helsinki WMS above with layer `avoindata:Vaaravariortoilmakuva_2026_5cm`, JPEG, EPSG:3879. Follow both directions of line 15 at one-metre intervals. For each occupied 180 m square with local west edge x ≥ −7020 m, request 1280 × 1280 pixels with a 6 m margin on every side. The 142 images are named `h_x_z.jpg` by the local north-west corner of the square. SHA-256 of their SHA-256 list in filename order (two spaces before each name, LF endings) is `c6f79942ff783e7a881085f6c389da9a00d1a0403c2d0b4cdcc0694fa4f2294c`.

For each metre take the median of (red − green) / (red + green + 1) at the centre and 0.16, 0.64 and 0.80 m on either side. Use the median over nine metres. These are display channels of the false-colour image. The −0.18 cutoff applies only to this flight and rendering. Against the street inventory it picked up 1,343 of 1,399 m of `Istutusalue - nurmi` and left all 2,402 m of `Sepeli` as ballast. That is 3,745 m correct and 56 m missed on the calibration data. Concrete can also exceed the cutoff.

In `compiler/overrides/track_beds.json` each track is a way ID and two distances in metres from its first point. Keep continuous runs on both tracks where the inventory is blank, the bed is visible between crossings and the two tracks agree. Leave at least 1.5 m at the measured ends. The file records both planted stretches and unchanged ballast controls. The compiler cuts out streets, paths, platforms and decks.

[Espoo and Kauniainen orthophotos](https://avoindata.suomi.fi/data/fi/dataset/espoon-ja-kauniaisten-ortoilmakuvat) are published under CC BY 4.0 by the City of Espoo. Its [WMS](https://kartat.espoo.fi/teklaogcweb/wms.ashx) advertised `Ortokartta_CIR` but returned HTTP 401. The 2024 and 2026 ordinary images did not provide a reliable control set for planting. No new stretch relies on them. The Helsinki flight also covers parts of Espoo.
