# Irregular floors and high wall feet

Local replay of public 1.1.0, 15 December 2026. The owner wants ordinary streets checked away from tracks too. Keep uncertain openings visible in the audit and preserve walking collision, terrain, roofs and surveyed elevations.

## What qualifies

After the existing single-floor check fails, require one valid hole-free horizontal bottom polygon with no overlapping triangles. Each boundary segment must pair exactly with a single correctly wound side. Only upright sides with two upright neighbours can receive panels. Reject edges within 65 cm of the projection of a downward soffit or ramp. Apply the [partial registry checks](stock-foundations.md) even with full perimeter agreement, including the inward probe, protected ways, tracks, platforms and entrances. A gap above 1.65 m anywhere around this slab vetoes the whole fit. No window datum changes.

## Local measurements

The replay added 910 panels on 486 of 21,746 buildings in 324 tiles. On 66 buildings an added panel reached outside the owner tile. All 1,067 available neighbouring border pairs checked around changed tiles agreed. Repeated fits from the original were identical. Original triangles, metadata and collision outlines were unchanged. The new feet were buried at least 7.99 cm at every sampled terrain break.

Of the 2,430 original candidates above 5 cm, 386 received panels. Of these, 329 had their reported point over 80 m from the nearest route. The maximum measured gap fell to at most 5 cm on 140 buildings and improved on another 69. The other 177 retained the same maximum elsewhere. No maximum increased. Another 100 buildings received panels outside that candidate set. This uses the isolated replay and omissions described in the partial registry report. Generated crossings and platforms can veto more repairs in production.

## Large exceptions

Of 119 candidates above 1.65 m, only Insinöörinkatu 4 (b874380) had exact horizontal roof contact with a neighbouring mesh in the nine-tile search. At 19 m N2000, b874379 supports 582.51 of 582.72 m². Its 13.31 m terrain difference is consistent with a tower on a podium. Keep the residual mismatch for review. Fourteen searches lacked neighbouring tiles and 24 had no horizontal floor at the tested level. Zero contact cannot exclude sloped roofs, decks or passages.

Koskelantie 66 and Kunnalliskodintie 13 (b878044–49) show 5.30–6.76 m gaps over uneven ground. At b878046 even the highest sampled wall terrain is 3.38 m below the floor. Pasilankatu 11 (b878031) crosses terrain from 15.23 to 23.18 m at a floor of 21.14 m. No matching roof explains either group. Both require source review before changing grade or closing space.

## Reproduction

Use the untouched packed city, matching sources and built client. The roof probe reads the original wall-foot findings with id, tile, status, baseCm and gapCm.

```sh
python qa/roof_support.py .local/feet110.json
python qa/slab_rim.py .local/rim.json
python qa/slab_views.py .local/rim.json
```

## Matched walking views

The six cameras in qa/slab_views.py ran before and after the tile overlay on M1 Max Metal, with 15 and 60 simulation steps per second and both line 12 directions as loading contexts. These stationary views do not measure performance.

- Mäntytie 4 and Rantapolku 2 now show masonry reaching the lawn. The Mäntytie pavement still undulates. A 24 cm maximum remains elsewhere on Rantapolku 2.
- Melkonkatu 1 and Gyldénintie 2 are 1.45 and 1.75 km from the nearest routes. At Melkonkatu the 1.63 m hollow now has a continuous wall but the verge still dips sharply. At Gyldénintie the generated doors remain high above the lawn without steps. The panels stop below the original floor. The maximum elsewhere remains 1.03 m.
- The unchanged Kunnalliskodintie view shows multiple unsupported undersides over a deep grassy cut, a visible defect. The unchanged Pasilankatu view looks through a large opening into a landscaped yard with paths. The view alone cannot establish the intended supports or whether the opening should be walkable.
