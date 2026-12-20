# Source inventory

The checked-in code describes acquisition and processing. The cache and prepared game stay local. Each source note records the relevant coordinate system, snapshot, transformations and limitations.

| Dataset | Use | Provenance and constraints |
| --- | --- | --- |
| HSL GTFS | Public schedule, bilingual stops and destinations | [HSL](hsl.md) CC BY 4.0. Service week and source identifier accompany the build. |
| OpenStreetMap | Rail graph, lanes, piers, signs, streetfronts and network map | [BBBike Helsinki](ground.md), [tracks](rails.md), [premises](streetfront.md), [atlas](kartta.md). © OpenStreetMap contributors, ODbL 1.0. Keep database and attribution obligations with derived data. |
| City of Helsinki | Surface classes, tree inventory, building register, true roofs and heights, coastline and local terrain | [Municipal data](helsinki-sources.md), [selected LoD2 models](textured.md), [façade estimates](colours.md), [REDI and Kalasatama](redi.md), [Junatie and Kulosaarensilta](junatie.md), [metro viaducts](metrosilta.md). CC BY 4.0. |
| City of Helsinki junction register | [Hopealaakso](opastin.md) junction 655, joined to OSM rail walks | Liikennevalot_piste, CC BY 4.0. Under construction. Head placement and timing are simulated. |
| National Land Survey of Finland | Terrain support, especially east of the water | [Elevation models via Paituli](ground.md) CC BY 4.0. |
| Helsinki, Kruunusillat and designers | Engineering dimensions and landmark construction details | [Bridge bibliography](bridges.md), [other crossings](crossings.md). Technical references only. |
| Espoo, HSY and Finnish Transport Infrastructure Agency | Regional samples and line 15 building footprints | The [extent assembler](extent.md) uses five HSY building windows from the [regional survey](region.md). |
| Municipal aerial photography | Current construction and visual checks | [2026 flight](aerial.md). Internal reference only while distribution terms are unresolved. |
| Valmet MLNRV II | Dimensions, equipment, interior and finish | [Vehicle references and assumptions](valmet.md). Original model and generated instrument faces. Keep the reference drawings and photographs out of builds. |
| Helsinki operator identity | Optional local livery study | [Vehicle study](vehicle.md). Keep generated mark contours and guide outside public builds pending separate review. |
| Typography | Finlandica and Manrope | Google Fonts [Finlandica](https://github.com/google/fonts/tree/main/ofl/finlandica) and [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope), SIL OFL 1.1. The source distribution includes both notices beside the fonts. |
| Three.js | WebGL renderer | [Three.js](https://github.com/mrdoob/three), MIT. Preserve the bundled copyright notice. |

The photos used to evaluate style, the handoff archive and the reference simulator never enter a data conversion. The code creates its own drawing, vehicle, map, loading and sound assets. Before supplying any generated city to third parties, review the applicable licence links, attribute providers visibly and satisfy the ODbL distribution or offer obligations for derived databases.

## Optional local inputs

The standard build reads these files under `.local/sources/hri/` when available. Setup does not fetch them. Preserve the files and their source metadata with the build. The [build receipt](../scripts/receipt.py) records the affected output hashes but omits these input hashes.

| Cached input | Use | Source and processing |
| --- | --- | --- |
| `dem_1m.tif` | Fine terrain detail | [Helsinki 2021 LiDAR](../sources/hri/dem.py), EPSG:3879 and N2000, CC BY 4.0. The [terrain compiler](../compiler/terrain.py) checks the SHA-256 if the sidecar provides one. |
| `landcover/` | Ground cover and atlas greenery | [HSY 2024 land cover](../sources/hri/fetch.py), CC BY 4.0. The [importer](../compiler/landcover.py) looks under the active survey directory first. |
| `volumes/` | Relative traffic demand on OSM roads and cycleways | [Helsinki road and cyclist counts](../sources/hri/volumes.py), CC BY 4.0. The [traffic compiler](../sources/traffic/extract.py) uses road classes where counts are unavailable. |
| `maritime/` | Buoys, beacons and lights in local waters | [Väylävirasto and Fintraffic](../sources/hri/maritime.py), CC BY 4.0. The [marine compiler](../compiler/marine.py) selects marks within the water geometry. |

## December street survey

The [National Museum](kansallinen.md) uses the city’s register and measured roofs for building `b740067`. The [Saari shopping centre](saari.md) and [Gunillankallio apartment frontages](reiheri.md) keep their municipal shells. The [eastern entrance survey](eastern-fronts.md) supplies their mapped entrances. The site notes distinguish measured positions from visual estimates. The distribution contains original geometry and lettering. Reference photographs stay outside the game.

## Kallio and Arkadianmäki

[Karhupuisto](karhupuisto.md) documents municipal planting and path geometry, the park inventory and measured street checks. [Parliament House](eduskunta.md) records the source outline, references for the colonnade, estimated step dimensions and ground fit.

## Launch film

[Yli veden](../cinema/README.md) uses the game’s original tram model, existing city and type assets, and original music, synthesis and animation. The route overlay reads the same compiled map geometry as the game. The [landmark shortlist](landmarks.md) uses horizontal offsets from the existing HSL and OpenStreetMap survey inputs. No new asset downloads are required.

## Five city landmarks

The [civic model inventory](civic.md) lists the Helsinki survey records, OSM identifiers, photographic references and estimates for Oodi, Musiikkitalo, the National Opera, Kallio Library and Paavalinkirkko. These use the existing Kaari inputs. No photographs, external meshes or new textures are distributed.

[Upper storeys and standing seams](roof.md) derive from each packed Helsinki building and the existing colours. No new downloads or geometry sources.

The [western crossings and Tilkanvierto link](nelonen.md) and [Ilmalantori terminal](ysi.md) reuse the Kaari municipal surface, building and OpenStreetMap extracts. The linked City of Helsinki planning documents informed the clearance and square-level interpretation. The game contains no extracts of their illustrations.

The [Ilmala waterworks inventory](ysi.md#ilmala-water-towers) records the two RATU IDs, mapped retaining walls, staircase, HSY archive, Helsinki planning section and street photographs used for the original models. No photographic textures or external meshes are required.

## Korkeasaari tram shelters

[WSP Design Studio's 2026 portfolio, page 72](https://www.wsp.com/-/media/service/finland/documents/portfolio_wsp_design_studio_2026.pdf#page=72) describes glazed steel shelters, green roofs, timber seats and leaning rails, and live departures at Mischan ja Maschan aukio. The [opening photograph of 7 November 2026](https://commons.wikimedia.org/wiki/File:Ensimm%C3%A4inen_raitiovaunu_saapuu_Korkeasaareen.jpg) guided the dark frame, folded roof profile and glazing in preference to the earlier [city rendering](https://kruunusillat.fi/rakentaminen/korkeasaari/).

The model estimates the bay dimensions, lighting, glass markings and furniture layout. Both stops use the existing packed platform coordinates and HSL service data. These are visual references only. The game contains no copies of the images.

## Metro expansion terrain

With the [HSL feed](hsl.md) at `.local/sources/hsl/hsl.zip`, run
`.venv/bin/python -m sources.metro_ground` to fetch missing sheets and check
both platforms at each of the 14 stations beyond Tapiola and Itäkeskus.
Use `--offline` to check cached files only. Use `--cache PATH` to select
another source directory. The default build skips this step.

The command checks SHA-256 before sampling the [National Land Survey 2 m model](https://www.nic.funet.fi/index/geodata/mml/dem2m/2008_latest/L4/L41/)
(CC BY 4.0). [Base pins](../sources/extent/base.sha256) cover L4133F.
[Extent pins](../sources/extent/sheets.sha256) cover L4134E, L4131H and L4131G.
[Metro acquisition](../sources/metro_ground.py) pins `metro/L4131E.tif` to
`4082e4803efcaa200a1ef31e754d3727c930ad4311de21c2ee9e2bd519c8fab9`.

Each output row gives the station, GTFS stop ID, sheet and N2000 ground
height in metres at the projected EPSG:3067 position. The command exits
with an error for missing sheets, incomplete platform pairs or invalid
samples. Ground coverage at these points establishes neither rail heights
nor coverage between stations.

## Kivenlahti rail levels

The [offline supplement](metro-kivenlahti-track.md) reuses the pinned Metro OSM and HSL inputs. The 2012 Länsimetro project plan linked there has SHA-256 `165aca1235e52059b71fe97a0862236622147336e0038bcee6647d89b6d134e4`. Only the five platform design levels enter the compiler. Keep the report, diagrams and photographs outside the game. No redistribution rights assumed.
