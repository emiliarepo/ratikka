# Bedrock and steep banks

`src/rock/` decides where bare rock shows and draws it. It works on the published city and needs no new tile data.

## Where rock shows

`bedrock()` runs once per tile in the decoding worker and returns two bytes per metre: how likely rock shows and how close it is to roads, rails or paving.

- Compiled rock (material 4) is always rock. It spreads up to 8 m along slopes over 33°, so a face the map stops short of is finished.
- Forest and scrub steeper than 39° show patches of rock between moss.
- Any other steep ground is a bank of turf, with earth showing where it is too steep to root. Slope never makes rock by itself.
- Paving steeper than 50° is drawn as a retaining wall.
- Rock within 22 m of roads, rails or paving counts as blasted. Elsewhere it is rounded.

These limits come from comparing 1,200 random tiles of the published city with HSY’s 2024 open rock layer, counting ground within 3 m of a mapped outcrop. The older shader drew every meadow and unclassified slope over 44° as granite.

| Published material | 35–45° | 45–54° | 54–66° | Over 66° |
| --- | ---: | ---: | ---: | ---: |
| Unclassified | 4% | 5% | 6% | 4% |
| Meadow | 10% | 11% | 5% | 1% |
| Trees | 22% | 22% | 11% | 2% |

`src/rock/surveyed.ts` holds one HSY outline, Kruunuvuorenranta’s west face beside line 12, which the published tiles call forest. Delete it after a bake that puts mapped open rock above forest.

## How it is drawn

- `shader.ts` samples the shared noise on three axes in world metres, so a cliff has the same grain as a flat outcrop. Joints come from one tilted lattice of blocks. Natural rock keeps few of them open. Cuttings keep most, tilt each block and carry drill marks.
- `facets.ts` adds one instanced mesh per nearby tile. Each steep metre of rock is subdivided and pushed out by up to 0.45 m in the vertex shader. The ground stays underneath and sets the collision. The push fades to nothing on ground you can walk on, and by 85 m from the camera, or 150 m on Ultra.
- Boulders use the same mesh. They block walking and stay 2 m clear of paving and buildings.

| Scenery | Shader | Relief per metre |
| --- | --- | --- |
| Light and phones | Joints, moss, lichen | Boulders only |
| Balanced | Adds small broken blocks | 4 × 4 |
| High | Adds crystals and drill marks | 7 × 7 |
| Ultra | As High, relief to 150 m | 10 × 10 |

## Check it

`PYTHONPATH=.:qa .venv/bin/python -m qa.rock STAGE --out .local/rock` captures every test place at eye height. Add `--measure` for GPU times, `--quality 0` for Light, or `--web FOLDER` for another build. `node --test tests/rock.test.mjs` covers the placement rules, boulder collision and disposal.
