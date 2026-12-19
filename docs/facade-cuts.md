# Fractional façade cuts

The near and distant renderers consume the same visual cuts. Collision continues to use the surveyed floors. The measurements here cover a packed-city replay before publication.

## Format and ownership

After the existing centimetre consolidation, `compiler.facades.supplement(tiles, skyline)` finds positive-area intersections on exact integer planes across tile boundaries. It nodes the projected triangle boundaries together, polygonizes the cells, and gives each covered cell one source. A raw skyline mesh takes precedence over a shell absent at distance. Further ties use upward roof orientation, survey status, stable ID, orientation and source index. Empty cells stay open. Each source's cells are triangulated with their original winding. The compiler rejects changes in union coverage or remaining excess above 0.00001 cm² per component.

The optional RC v1 building field `cuts` is an ordered list of rows. A row is a zero-based triangle index in `tri`, followed by zero or more groups of nine tile-local centimetre coordinates. An index alone removes a face from drawing. Raw skyline entries carry the same rows at index 11 after the wide flag. Ring-only distant approximations keep their existing format. The integer `tri`, rings, entrances, collision and foundation inputs stay unchanged by this pass. Old readers ignore the extension. Records without it allocate no additional mesh.

Hydration exposes `renderTri` in double precision and `renderSource` mapping each output face to its original triangle. The near renderer derives its planes, openings, storeys and normals from the original mesh, then emit the mapped positions. Computing the storeys from the visible remainder changed the top-floor windows in the wall camera below. Both batches write world-space Float32 positions. The decoder exchanges two vertices if that conversion would reverse a new triangle. It never offsets vertices or changes depth settings.

## Checks

Run `npm run build`, `npm run typecheck`, `python -m pytest -q tests/test_facades.py` and `python qa/facades.py --audit` in sequence. For a private replay, load each packed tile's buildings under its integer (i,k) key and the horizon's skyline object. Call `supplement` directly and repack changed copies with `compiler.geo.pack`. The audit checks replacement containment, winding, plane distance, symmetric difference, excess area and mirrored raw meshes. It uses the original plane IDs because fractional cuts cannot be regrouped by integer GCD.

Across 2,171 existing local tiles, the historical audit included 879,676 faces and 32,309.71 m² excess. Matching the runtime replacement registry and independent proxies excluded 2,781 more faces, including Tripla. The remaining 876,895 faces had 30,965.54 m² excess before cutting, including 6,349.58 m² on wall-dominant planes. There were 891,759 effective faces afterward. Both tiled and raw skyline excess and coverage changes were below 0.000001 m² in double precision. The pass changed 10,535 indices on 1,970 buildings with 1,845 raw mirrors. Compressed cost was 523,130 bytes across 886 tiles and 524,869 bytes in the horizon.

A separate Node replay checked all 25,399 replacement triangles against their original normals after world-space Float32 conversion. The reader corrected 83 reversals, leaving zero reversed cuts. At that precision 379 slivers collapsed, with combined input area 0.04674 m². This is a precision limit, not a measured visible hole area. Eight untouched triangles on patched buildings already reversed at Float32 precision. Nearly coincident planes, simplified outlines and authored models remain outside this check.

Two matched 960 × 600 Chromium WebGL 2 Metal captures used the city stage at 16 h, summer, clear, with the near hook applied privately to the served browser output. Both comparisons had zero pixels with a channel difference above 32.

| View | Eye | Aim | Vertical field |
| --- | --- | --- | --- |
| Party wall | 1039, 35, 233 | 1040, 24, 195 | 45° |
| Roof | -558, 62, -3820 | -568, 25, -3872 | 42° |

The party wall is mostly enclosed by the two buildings. The roof view still shows steep ground cutting into the façade and abrupt pavement ends. These captures check appearance at two viewpoints only.

## Integrated replay

Run `python -m qa.mesh_audit web/city` to check the cells named by the manifest. The program fails on missing tiles, changed coverage, competing surface area, mismatched raw skyline mirrors, invalid source indices or reversed replacement fragments. It prints one JSON record for automation. On earlier cities it reports unresolved overlap and exits with an error so a missing supplement cannot silently pass.

Herttoniemi’s [A/B entrances](metro-herttoniemi-station.md) open two faces of the detailed station wall. The distant shell stays closed. The audit checks the owner tile, surveyed shell and exact doorway cuts produced by `qa.metro_hertsi_portals.delta`. It counts these faces in `doorwayFaces` and includes their replacements in `effectiveFaces`. They must fall outside shared façade groups. The coverage totals measure those groups and exclude the intentional openings. Set `RATIKKA_MESH_CITY` to the packed city directory when running `python -m pytest -q tests/test_facades.py -k hertsi`.

After adding the museum replacement and applying the [wall strip repair](wall-faces.md), 876,423 source triangles yielded 891,265 visible triangles. 1,969 buildings carried replacements, of which 1,844 have raw skyline mirrors. The overlapping area on those source planes was 30,952.313 m². The effective meshes overlapped by less than 10⁻⁶ m² at both distances. The 379 Float32 slivers and 83 winding corrections remain a separate precision limit. This check covers exact coincident planes on measured stock geometry. It cannot certify distant depth precision or visibility of fine detail on moving cameras.
