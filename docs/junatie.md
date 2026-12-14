# Junatie and Kulosaarensilta

Local integration candidate, 14 December 2026. Street and passenger views on lines 13 and 11 need continuous roads at both ends of [REDI](redi.md), public paths that can be walked in both directions and a clear street beneath the metro. The follow-up at Sörnäisten rantatie requires the old road bridge and the two cycleways beneath it to be at different levels. The separate metro geometry is an independent change.

## Evidence

Use the [north snapshot](north.md). No further downloads, photographs, imagery or third-party models were needed.

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, [BBBike Helsinki](ground.md). The PBF cached 13 December 2026 UTC has SHA-256 `46686832838e0abf876d372330a4d1f7749d6ccb5930363a22b33e2009f67b09`. Normalized features.jsonl has SHA-256 `4c73bfb8dee37650ed2b30a6abda07d8c868b70f7970e26864666b60c85b7639`.
- City of Helsinki, Urban Environment Division, [YLRE and municipal survey](helsinki-sources.md), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The north streets.geojson SHA-256 is `4026571b8ddf6caef40017bc1582edc804f44b084ba8873552a608122b3347b1`. Terrain SHA-256 is `435f803bf361a3e695fa83e7e7de3982ee1618fc194f1d1083b541ac44bfacca` and water SHA-256 is `fa6a9eb4675478941101d7983a80a04f8ef2219eee51e1e2e911111539edc7b9`.

The compiler transforms EPSG:3879 metres into the [Sörnäinen](sornainen.md) frame and preserves N2000. Shape-preserving interpolation samples the road outline and riding levels. Elevations, beams, supports outside the five registered Junatie piers, parapet profiles, lane markings and lights are visual estimates. The changes do not assert surveyed structural clearances.

- The west bank uses w32788212, w343853423, w349747645, w442600527, s64918 and s64919. The cut behind the abutment meets +4.00 at u = −53 through v = −23, fading to the north pavement by v = −26. The south wing returns into s595586. Keep both cycle tracks and Leonkatu clear.
- The w1069670013 slab stays in REDI. Both joints at u = −38 and +222 have v = −2 to +35 and y = +11.42 to +12.80. Separated foot and cycle strips sit 60 mm above the asphalt and run through the fixed span. Inside the mall w516560261 bends north of the fixed road fascia near u = 138 to 192. The playable path continues straight just inside that fascia to avoid the station. The mapped centreline there is unsuitable as an automatic walking trace.
- Replaced the generic w442578579 road crossing and its ground queries. The path from w792635991 to w265932306 starts at +3.83, rises on separate piers and joins the north path at +12.26. Keep Capellan puistotie and its footways on the lower street. The east plaza matches +3.15 − 0.002v at u = 221 for v = −24 to +38. Only dry lattice vertices change.
- The separate Junatie bridge follows the w1095468390 outline, w17436865 and s64680. Five supports use the centroids of s64664, s615221, s615219, s615217 and s615215. The w17366406 approach splits into w17366344 and w37624660 beside the west abutment. Each flight uses an estimated 44 risers with a continuous walking grade. The road bridge itself has no sidewalk. Ground probes without a traveller height stay on w23229101, w30690522 and cycleways w367515250 and w35159445.

## Repeat the review

Run the Python and Node Junatie tests after the TypeScript build and northern tile generation. The Node tests require the local city for actual ray intersections and swept walking. They cover both directions of twelve paths and two stair transfers at 15 and 60 Hz. Check that the tram sees the lower level, the ramp merges without snagging, and no pier or retaining face cuts a public path.

Use the WebGL QA view at 960 × 600, summer clouds, 13.5 hours. Check the cab and passenger seat on 13-0 at 1225, 1275 and 1290 m and on 13-1 at 4570, 4695 and 4740 m. Additional world camera positions and targets are in metres.

| View | Eye | Target | Vertical field |
| --- | --- | --- | --- |
| West soffit | 1695, 8, −1909 | 1700, 9, −1927 | 57° |
| East top | 1978, 17, −1886 | 1956, 12, −1885 | 57° |
| Rantatie | 1363, 5.3, −2111 | 1375, 8, −2075 | 61° |
| Rantatie reverse | 1351, 5.1, −2042 | 1364, 7, −2081 | 64° |

The partial line 13 review includes the separate metro approaches. The former vertical ridge behind the west metro has been removed. The undercroft and east bank still have sparse paving and furniture. The local city only runs 12 and 13. Repeat the shared corridor on line 11 when that service is integrated, and rerun traffic and pedestrian generation in the combined bake.

## Traffic and eastern approaches

The lower path and planting pass restores s468081, the paired cycle connections and the footway at the eastern return using the same municipal street inventory. The undeveloped parcel beyond the return retains its gravel surface. A terrain rebuild is required for these edits.

The [Itäväylä renderer](../src/itavayla/index.ts) puts 81 cars on six continuous lanes, tapering to the two western lanes at the separate bridge. It uses the service clock, including pause and camera changes. The path controls are based on w11102857, w516552945, w442600527, w343853423, w131271090 and w17436269. Low-speed turnarounds at local east −475 and +680 are approximations.

Run `node --test tests/itavayla.test.mjs` after the TypeScript build. The integrated canopy check measured at least 4.89 m above the test vehicle roof and 0.37 m of lateral clearance beyond the 1.09 m half-width on the existing city. Repeat on the rebuilt terrain.
