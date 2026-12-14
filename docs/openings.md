# Whole windows on ordinary buildings

Local work on the 14 December city. The owner asked for complete openings on sloping, stepped and notched walls, and more architectural variety. The first reproduction was Mikonkatu 10, building `b739940` in tile `-1_-1`. The old shader drew a row across the bounding rectangle. One fourth-storey opening had masonry under only 17% of its central rectangle.

## How a bay earns a window

The renderer groups faces by bearing and distance to the plane. It checks all three vertices. A survey triangle can lean slightly, but a parallel wall even one centimetre behind the first wall stays separate. Each plane keeps the complete bay grid. A rejected bay still owns its ordinal, so a hole does not move the windows, shop masks or lamps on either side.

Project the faces onto the wall and split the horizontal axis at vertices and edge crossings. Between adjacent cuts, every edge is linear and their order is fixed. Merge the overlapping vertical spans at the midpoint. The sill and lintel must fit the same connected span at both ends of each strip crossed by the jambs. This catches internal holes, overlapping faces and narrow cuts between the corners. The opening envelope includes trim, balcony rails and shop fascias. A door can meet the ground.

A tile stores four bytes per candidate in a nearest-sampled texture. They hold half-width, sill, head and sash pattern. Zero width leaves masonry. The near mesh retains its existing vertex stride. The signed sash flags occupy the low two bits of the magnitude of houseInfo.w. The high bits address the texture. Measured close trim reads the same decisions. The shader groups paired casements and narrow stairs by bay phase, changes the upper course and preserves the existing glass lighting. Fitted street frames keep their surveyed dimensions.

The distant measured shell uses the same planner with the heights recovered from its centimetre mesh. Skyline records omit address metadata and shop fixtures, so they use the ordinary sash pattern within the common tested envelope. Simple footprint proxies have no measured triangles and use integer rows on each rectangular side. They can still change rhythm on approach. One material and lookup texture follow each building batch and retire with its geometry. Drawing shells before trim keeps material creation order from changing depth ties.

## Reproduce

Run from the repository root with the local packed city and Python QA environment.

```sh
npm run typecheck
npm run build
node --test tests/{openings,roof,skyline-residency,skyline-geometry}.test.mjs
python qa/openings.py audit routes
node qa/openings.mjs cost
python qa/openings.py after
python qa/facades.py casino nihti
```

The independent GEOS audit visits packed tiles crossed by lines 12 and 13 in both directions. Of 92 crossed cells, 87 occur in the manifest and 74 produced building meshes. The five outside the manifest were 14_-4, 15_-4, 16_-2, 17_-2 and 6_-5. The audit evaluates shell candidates before optional replacement and fitted-shop suppression. A fixed reference rectangle from 27% to 73% across and 25% to 74% up each cell touched a wall boundary in 19,983 cases. Of 112,119 wholly supported reference rectangles, 105,675 retained a window. Some narrow variants also fit. GEOS checked all 105,692 admitted pane rectangles with another 2.5% of a cell at each jamb and above the head. Zero crossed the union boundary. Counts of reference rectangles are a diagnostic, not counts of the original shader's exact visible windows.

The near lookup textures totalled 831,488 bytes across those 74 tiles. The streamed Light skyline at x −50, z −169 with a 1,450 m horizon used 166 building batches. Its added 16-bit vertex attributes used 4,485,744 bytes and the lookup textures used 3,956,736 bytes. These are payload sizes before driver overhead and additional copies. No shell triangles or draw calls were added. Physical phone memory and GPU time remain unmeasured.

The WebGL 2 captures use Chromium on Apple M1 Max Metal, a 960 × 600 viewport and frozen summer daylight. Run the same camera script against the original build and the new build with different output names. It saves both travel directions at 15 and 60 simulation samples per second and compares endpoint PNGs. The eleven views include the outbound and inbound alignments at Kaisaniemenpuisto and Reiherintie, Mikonkatu, Hopealaakso, Nihti and line 13 at Sompasaari. These are three-metre camera traverses, not frame-rate benchmarks or whole trips.

The office corner now has a solid upper return. Hopealaakso has paired panes between balcony bays. The Mikonkatu shops retain their entrances. Conservative admission can leave plain masonry on irregular upper walls. The grass slope still intersects the Hopealaakso shop level. Windows can still be obscured by separate geometry absent from the source triangle union. The compiler owns those cuts.

All 22 matched endpoint pairs per build agreed across the two cadences. In the separate 0.1 mm camera perturbation check, Casino peaked at 40 changed pixels against 39 before, and Nihti at one on both builds. Switching from inclusive to strict depth comparison changed up to 72 pixels at Casino against 70 before. Nihti stayed at zero. These thresholded pixel counts include existing contacts between the shells and street detail. The Casino result still warrants inspection.
