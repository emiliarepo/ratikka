# Kurvi: Hämeentie 52

On Line 6 towards Eiranranta, the coarse city mesh for Hämeentie 52
(b743745, RATU 2386, VTJ 103170969S) folds the curved wall and leaves the
underside of a roof triangle visible. The same bad faces are in the source
LoD2 mesh, not a camera or shader distortion. Tall triangles project
103.72 m² horizontally and the whole mesh covers only 88.27% of the
registered footprint. This was just above the old 85% coverage threshold.

The finer municipal leaf has 415 faces and 99.77% registry coverage.
It passes the compiler's existing identity and footprint checks, preserves
the curved façade and tower, and replaces the known legacy mesh in both
the close and skyline render paths. The current public tile's legacy mesh
SHA-256 is `0929c099736e4e227bdb1bf222f80a534f9ec77d9d3cd2bbbd4a042bb46a9e92`.
The adapter leaves unmatched meshes, packed terrain and existing walk
collision data unchanged. A future complete bake can use the normal
[detail recovery workflow](leikkaus.md) instead of the legacy adapter.

The compiler now also checks meshes below 90% footprint coverage when
tall diagonal triangles project more than 100 m². Its offline regression
distinguishes a folded strip from merely incomplete survey coverage.
To verify in the renderer, follow Line 6-1 past chainage 2,946 m and look
from cab height at the right side of the curve. The façade should reach
the pavement without an oblique dark triangle or slanted windows.

## Attribution and provenance

[Helsinki 3D](helsinki-sources.md), City of Helsinki, Urban Environment
Division, City Survey Services and registers via Helsinki Region
Infoshare, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
[Level 18 leaf, 149248/75852](https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/18/149248/75852.glb),
retrieved 16 December 2026 UTC, SHA-256
`f1e528bc2f440c588234de4b3025630e45b1801f5123d57c1f34193e0b51cbe5`.
The selected feature BID_308c3fc5-1140-49ac-a6c2-78a17dc063f9 was
transformed to local game coordinates and quantised to centimetres.
No other feature or raw source asset is bundled.
