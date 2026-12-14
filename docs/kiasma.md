# Kiasma

This TypeScript exterior retains the surveyed curved, rising roof and interlocking aluminium volumes. The tinted Reglit frontage reads from Mannerheimintie; darker brass and glass mark the ends. Night material changes affect the two batched meshes, not the street network. The mobile tier widens the glazing modules but uses the same silhouette. The exterior does not model interiors, the water cascade or the full detail of the entrance.

## Survey

Helsinki Building Register id 740121, RATU 323, VTJ 103036757B, Mannerheiminaukio 2. Local origin x −520, z −240 (EPSG:3879 E 25496480, N 6673240). The [public Helsinki 3D tileset](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/tileset.json) model BID_4cdd8999-e30d-4275-9c73-72fede8fc174 measures 3.156–29.219 m N2000 at tile 18 / 149230 / 75875 (GLB SHA-256 `45b9bc2e636434ec99afc96c460a816266ebbf22d011e8191b73dad8d3e69a9f`). The replacement uses the 214 retained, centimetre-quantized municipal triangles of packed building b740121 in wall tile `-3_-2`, deduplicated to local indexed vertices. City of Helsinki, Urban Environment Division, City Survey Services / Helsinki 3D, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); adapted by selection, simplification through the city compiler, quantization and colouring. See [municipal ingestion](helsinki-sources.md).

[The museum's materials guide](https://kiasma.fi/en/architecture/) and [Steven Holl Architects' photographs](https://www.stevenholl.com/project/kiasma-museum/) informed the material palette and glazing placement; no photographic textures are used. Glass pane counts and surface subdivisions are approximations. All overlays stay within 2.4 cm of the surveyed wall; no extensions, new collision solids, changes to terrain or changes to walking or rail data.

## Repeatable checks

```sh
npm run build && npm run typecheck
RATIKKA_KIASMA_TILE=/path/to/tiles/-3_-2.rc node --test tests/kiasma.test.mjs
```

With the published manifest SHA-256 prefix `3ee20f59e2ee05b46` and wall tile `28d69f5b0d1f58645`, the packed footprint is 3,020.33 m². Its perimeter crosses terrain from 3.26 to 7.86 m N2000. The closest packed pedestrian and road centerlines in the 24 sampled nearby tiles are 1.44 and 31.68 m from the outline. The two line 4 track directions come within 37.96 and 43.76 m, respectively; line 10 shares these tracks. These are horizontal clearances to centerlines, not an accessibility or sightline certificate.

Repeat the matching camera from the actual train interior looking at (−525, 13, −241) from line 4-0 at 2510 m, cab, and toward (−521, 14, −241) from 4-1 at 5380 m, seat 23. Exterior comparison: look from (−567, 8.5, −338) toward (−525, 15, −250) and from (−540, 8.8, −153) toward (−515, 12, −220).
