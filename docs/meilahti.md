# Kuusitie to the turn at Nordenskiöldinkatu

## Request · 14 December 2026

The start of line 3 at Kuusitie (H0132) showed large patches of bare grey and green ground. Review the terminal, the first kilometre of Mannerheimintie towards the centre and the return to Meilahti via the Kuusitie loop. Keep the two track alignments, boarding surfaces and service data intact. Check the game’s default driver and passenger views in daylight in both directions. Inspect the stops at Jalavatie and Töölöntulli, the crossings and the approach to the turn.

This is local work in progress. The integration record and public release are separate.

## Sources and interpretation

The local axes are the shared EPSG:3879 metre offsets and the heights use the existing N2000 terrain. The pass reads the same City of Helsinki YLRE and OpenStreetMap features as the rest of the city. Both source editions have the same records here. The following SHA-256 values come from the respective source audits.

| Extract | Helsinki | OSM |
| --- | --- | --- |
| Etelä | `b974530564078c1c37663a6507cf3fb62bc4da6d8d15c0cda9e0c607265fc3fe` | `0d792124ce10fb39310bf9cabc50020f40197356e04c95e5ae17eac3169afad7` |
| Kaari | `c4a2c85d8f8f463d4489d309029fa7ae4a6d0f2e42d5f2c92077bce53d06fef0` | `04840b1a2fcb5fb51fc8e0ac83cf72695e5f8d46d0766dce0bf611d97d9e57b4` |

- YLRE records `s48812` and `s48811` are long grass-paver reservations. The previous classification discarded both when a crossing intersected the route. Use their actual edges, retain paved access at the boarding islands and cut out the two crossings individually. OSM `w35354657` has a paved cycle crossing and `w58577111` specifies paving stones. The intervening `s512414` uses concrete pavers.
- The Kuusitie triangle and loop retain the outlines of lawns `s90802–s90804`. Blend the metre lattice at the connecting paths, outside the tram and platform buffers. Keep the loop’s stone paving and the asphalt on departure. YLRE specifies coloured asphalt at `s444465` and `s48791` without a colour value. These retain the shared asphalt finish.
- Draw the kerbs where municipal polygons meet the road, leaving room for crossings, driveways, platforms and trams. Use flush lines on the narrow side of the reservation. The kerb profile, track channels, railings, lane offsets and dash rhythm are estimates. The tree grates follow the actual tree pits. Mapped guards use the backs of the compiled platforms wherever their source lines run through boarding space. Wall collisions include the adjacent cells.
- Extend the footway at building thresholds and infer lawn in residential setbacks where no stronger classification exists. Use mapped hedges on the private side of the walk and the scrub patches within the municipal lawn. The width of each planting and the number of bushes are inferred.

## Verification

Run `meilahti.prepare(city)` after the district passes and before ground rasterisation. Call `meilahti.detail(space.city, raw)` with the other tile passes. Register `createMeilahti()` in the decoration list. The optional tile field holds one copy of each detail across overlapping routes. The nine decorated cells total 46,360 triangles at the nearest level and 8,646 at the middle level. Distant cells omit the extra mesh.

The local partial bake rebuilt 14 cells with the ten-direction lattice, existing buildings and tracks. In the Kuusitie cell 93 height samples changed by at most 9 cm. The count of paved metre squares at or above 16% grade fell from 240 to 234 with no new steep squares. A separate Kaari preparation used the wider grid origin, the revised network crossing pass and the additional 4, 7 and 10 axes. It retained the unrelated grass bed and matched all 569 detail records and their guard wall polygons. The expanded check covered the local geometry only.

Run `python -m pytest -q tests/test_meilahti.py tests/test_railcross.py` and, after `npm run build`, `node --test tests/meilahti.test.mjs`. With updated city files the latter probes both directions, walks the crossings and the terminal paths, traverses all six boarding islands and checks railings against the walking collision layer. Run `python qa/meilahti.py` for the summer 17:32 drive, passenger, following and footpath cameras.

The single Chromium run on Metal rendered all 16 views at 1080 × 640 without a page, tile or WebGL error. The opening cab showed the asphalt reservation, railings and the line of street trees. The two grass-paver stretches read continuously on approach to Jalavatie in both directions. The window and transfer-path views still show some stepping in narrow stone strips at the ground raster resolution. The exposed rock face opposite the terminal and the distant façades remain simple.
