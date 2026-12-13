# Kivitalo • central street elevations

## Wiring

In `web/view/decoration.js`, import the kit and add one instance to the existing array.

```js
import {createKivitalo} from '../kivitalo/index.js'
const kits=[createFronts(fronts),createResidential(),createGranite(),createQuays(),
  createKivitalo(fronts,city.buildings.plaster)]
```

The public methods are `makeTile(tile,level)`, `update(ctx)` and `dispose()`. The returned group owns its instance buffers and optional bay geometry through `userData.dispose`. Dispose groups before disposing the kit. The borrowed plaster stays with CityView. Calling `createKivitalo()` alone leaves shop levels and projecting glazed bays out. Pass the manifest and material for the full treatment.

### Optional sash alignment

The original shader places the painted crossbars behind the wall plane. At oblique angles a second rail appears beside the projecting rail. The following small changes in `web/view/buildings.js` pin the crossbars to the opening within 65 m and blend back out to 125 m. The window reveal and room still have parallax. This affects all elevations of a selected address, including plain courtyard windows. The helper depends on the current GLSL spelling. Recheck it when editing `windows()`.

```js
import {alignSashes,sashFlag} from '../kivitalo/survey.js'

// In fillBuilding, once per building
const sash=sashFlag(b)
// In the existing if(p) branch, replacing the signed bay width flag
dst.type[it+3]=sash*(width/(p.spans||1)<2.06?-1:1)

// In material's onBeforeCompile, replacing the fragment assignment
shader.fragmentShader=alignSashes(head)+shader.fragmentShader.replace('#include <color_fragment>',finish)
```

## Evidence and limits

The allowlist in `survey.js` uses City of Helsinki building register RATU IDs, construction year, façade class, building type and local outward bearings. It is intentionally confined to the line 12 corridor. The compiler supplies local LoD2 triangles, elevation, stable ID, photo-informed swatches where available and streetfront anchors. No new download or asset is required. Existing Helsinki 3D colour samples were inspected locally, including 291, 362, 377, 2112 and 2128. The broad continuous divisions on Mikonkatu 15, stone piers on Kaisaniemenkatu 6, pale vertical grid on Siltasaarenkatu 8–10 and quieter window bands at John Stenbergin ranta 2 informed the treatments. Some samples contain roof or shadow only. No independent street photography was acquired. The shop displays, glazing, mouldings, oriels and small gables are original interpretations. Exact ornament and tenants are unverified.

- The kit requests CPU-only geometry from the existing building builder for eligible records and reads fieldInfo, houseInfo, colour and normals. Its normal replacement filter also excludes skyline, Vuorikatu, Paanu and Ympyrätalo. Station survey buildings and residential districts are outside the allowlist. No compiled feature is moved.
- Three vertical slices per bay check support and follow the centre at each placement height. Glass on the canted projections reuses the actual city shader. The red texel sequence for offset sashes mirrors weather.js. If the grain generator changes, update offset() too.
- Ground openings touching mapped shops, doors or street plates are reserved. On the curved frontage at Kaisaniemenkatu 7 two nominal levels sit below pavement. Short or split facets still leave gaps there. On Unioninkatu 45 the underlying mass has triangular breaks across several storeys. The kit omits uncertain cornices. The compiler should supply uninterrupted wall runs, supported eaves, grade at each end and shared field transforms to eliminate redundant geometry work and distinguish true setbacks from triangulation cuts.
- LOD 0 adds frames, returns, shop cases and arch segments. LOD 1 retains the larger silhouette, pilasters, bands and sills. LOD 2 returns null. A visible change in shop glass can occur at a tile transition. Geometry receives shadows. Fine trim relies on shaded undersides and relief instead of another shadow pass.

## Local validation

Headless Chromium 160, ANGLE Metal on M1 Max, 1280 × 800, quality 1, qa/stock.py setup and qa/stage.py cameras. Playwright intercepted the decoration module and optionally the shader module in memory. Fresh baseline, decoration-only and aligned renders were compared. No shared source edits or published builds.

Use the stock cab, kaisa and market presets. Additional fixed summer clear cameras are listed below. Coordinates are local X, Y, Z in metres.

| View | Eye | Aim | Vertical FOV | Hour |
| --- | --- | --- | --- | --- |
| Vuorikatu | 95, 7.8, −198 | 71, 16, −216 | 65 | 15.2 |
| Kaisaniemenkatu | 140, 7.2, −292 | 116, 15, −316 | 58 | 15.6 / 22.56 |
| Oriel | 148, 7.5, −322 | 126, 21, −310 | 65 | 15.2 / 22.17 |
| Shop cases | 129, 7, −288 | 118, 9, −302 | 55 | 16.3 |
| Siltasaarenkatu | 239, 6, −883 | 206, 15, −916 | 54 | 15.4 |
| Pitkäsilta | 231, 7, −770 | 249, 14, −810 | 56 | 14.4 |
| Unioninkatu | 230, 7, −627 | 254, 17, −641 | 60 | 14.3 |

The exterior tram closeup uses stock arguments `[300,24,4,2,2,-4,4,60,15.2]`.

The aligned run took 10.2 ms summed across the first five populated kit tiles, 3.9 ms maximum on one tile. Cold results vary. A decoration-only run peaked at 6.4 ms. This can exceed the city's 2.7 ms streaming slice. The weak cache reuses the layout while the source tile remains resident.

The motion smoke test drove the stock cab at 8 m/s from s=286 on 12-0 and s=7333.33 on 12-1. Each direction used one second of poses at both 15 and 60 fixed simulation steps per second. It rendered with detail visible, hidden twice and visible again, synchronising by pixel readback per batch. These are batch wall times, not display rates or GPU timer queries. Both states included the optional sash hook. The two visible and two hidden passes were averaged separately.

| Route | Steps/s | Visible ms/frame | Hidden ms/frame | Added calls | Added triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| 12-0 | 15 | 2.82 | 2.80 | 4 | 47,259 |
| 12-0 | 60 | 2.40 | 2.20 | 4 | 47,259 |
| 12-1 | 15 | 2.45 | 2.58 | 7 | 141,070 |
| 12-1 | 60 | 1.94 | 2.05 | 7 | 141,070 |

Short timings are noisy. Negative differences give no evidence of a speedup. No failed tiles, browser exceptions, nonfinite camera coordinates or WebGL errors were observed. Eviction and kit shutdown fired all 14 expected disposal events for active instance buffers, projected geometry and shared draw resources. This was a short corridor smoke test, not a full service simulation.
