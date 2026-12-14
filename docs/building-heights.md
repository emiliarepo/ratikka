# Missing heights on ordinary buildings

The local compiler estimates 226 of the 8,718 unmeasured extrusions in the Kaari sample. The packed city contains all 116 homes and 110 garages, including two homes assigned to edge tiles. This check uses existing tiles to confirm membership. It does not rebuild or publish the city.

## Selection

The loader keeps the original height for façade selection. Only an untrimmed extrusion with no mesh, height, base or roof measurement can receive an `extrusion_height`. The prism and skyline use the same top. The terrain sample, footprint and entrance records stay in place. The compiler excludes custom models, replacements and the special and fitted sets used for ground contact.

Peers must have a mesh and a municipal `height_m`, the same use and storey count, and a centroid within 1,536 m. Era boundaries are 1920, 1945, 1970 and 2000. Inference requires a known year and 1 to 12 storeys. A peer with n storeys must be taller than 2.4n m and shorter than 5n + 4 m. These limits reject implausible donors without editing their surveys.

Use the median of at least five peers if the median absolute deviation is at most 1.5 m. Limit the correction to 3 m either way. These are conservative design limits. A sparse or inconsistent group keeps the storey rule. The area rule still covers missing storey counts.

## Evidence

Run the following command with the central city and the matching Kaari sources. Set `RATIKKA_GEODATA` to the Kaari directory if necessary.

```sh
python3 qa/building_heights.py --city web/city --verify-kaari
```

The check excludes trimmed, suppressed and excluded records and applies the loader's extent and area filters. It withholds the entire 768 m square containing each target centroid, using the local city origin. Each error is the absolute difference in metres between the prediction and the vertical span of the original LoD2 triangles. Target mesh heights never enter the peer median. The overall row includes the old prediction wherever production declines to infer. This sample differs from the wider registry in draft #86.

| Sample | Buildings | Median before | Median after | P90 before | P90 after |
|---|---:|---:|---:|---:|---:|
| All retained meshes with storeys | 12,864 | 2.203 | 1.389 | 6.215 | 5.506 |
| Homes with peers | 8,056 | 2.011 | 1.073 | 4.888 | 3.068 |
| Homes over 250 m from route samples | 5,008 | 1.703 | 0.960 | 4.341 | 2.652 |
| Garages with peers | 110 | 1.050 | 0.582 | 2.049 | 1.853 |
| Garages over 250 m from route samples | 105 | 1.058 | 0.583 | 2.043 | 1.819 |

Only homes and single-storey garages had at least 100 predictions and lower errors at both percentiles. Utility buildings and warehouses had worse P90 errors. The [fixture](../qa/building_heights.json) lists every type with predictions in the same column order and hashes sorted pairs of packed IDs and proposed heights. The holdout informed type selection. It cannot establish the true heights of the missing buildings.

## Local visual check

The Three.js stage used 760 × 460, clear summer weather and 14:00. Two recompiled prisms used their packed bases in temporary tile responses. The rest of the city stayed fixed.

| View | Eye | Aim | Vertical field of view |
|---|---|---|---:|
| Line 12 outbound | 3868.1613, 7.867, 81.9604 | 3926, 15, 125 | 54° |
| Line 12 return | 3974.7852, 8.258, 73.0547 | 3926, 15, 125 | 54° |
| Garage | 5610, 39, -576 | 5612, 15, -544 | 44° |

Saaristolaivastonkatu 2 rises 1.53 m in both views. The corner stays on the same pavement. The bare mound beside the junction remains visible. The Svanströmintie 3 garage drops 1.23 m and still has plain walls. The unchanged Ateneum stage preset produced byte-identical images. These are static near views. They do not test distant transitions or movement.
