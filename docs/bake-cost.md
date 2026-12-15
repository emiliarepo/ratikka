# Stock tile planting cost

On six Helsinki fixtures, planting and packing took **0.190 s** at the median,
down from **1.081 s** at `f9f231a`. The two versions emitted identical gzip
bytes for each fixture across five alternating runs. Each run produced 3,049
plants and 675,280 bytes. This measures part of tile import. Full city time
and full city byte equality remain unmeasured.

| Wall time for six fixtures | Baseline median (range) | Prepared water median (range) |
| --- | --- | --- |
| Planting | 0.986 s (0.932 to 1.247) | 0.094 s (0.073 to 0.101) |
| Planting and RC packing | 1.081 s (1.031 to 1.368) | 0.190 s (0.160 to 0.228) |

## Why the shoreline matters

A separate cProfile run spent 1.069 s in spatial queries during 1.149 s of
planting. The six water features include long coastlines whose bounding boxes
overlap inland tiles. The old point queries repeatedly tested those outlines.
Shapely now prepares each polygon once and reuses its segment index. Only
points within 2 m need the original point-first 1.15 m clearance test.
The wider first pass preserves the original decision near floating-point ties.
The new profile spent 0.026 s in water checks during 0.083 s of planting.

The compiler uses the current corrected water layer, including holes and
separate ponds. It keeps every geometry, random draw and planting order.
Preparation lasts only as long as the geometry in memory. A source change
still requires the usual rebuild. A future source with thousands of small
water polygons would need a new measurement because each batch visits them all.

## Repeat the comparison

Use matching line 15 extent sources and a prepared city. Run the same
[fixture script](../qa/bake_cost.py) against both compiler versions. For
example, save the baseline compiler under an ignored directory in this checkout.

```sh
export RATIKKA_LINES=12,13,11,2,3,5,7,9,1,1T,5T,4,10,6,8,15
base=$(mktemp -d "$PWD/.local/baseline.XXXXXX")
git archive f9f231a compiler | tar -x -C "$base"
mkdir "$base/.local"
ln -s "$PWD/.local/sources" "$base/.local/sources"
ln -s "$PWD/web" "$base/web"
for run in 1 2 3 4 5; do
    PYTHONPATH="$base:$PWD" nice .venv/bin/python -B qa/bake_cost.py > "$base/before.$run"
    PYTHONPATH="$PWD" nice .venv/bin/python -B qa/bake_cost.py > "$base/after.$run"
    diff <(cut -d' ' -f1-4 "$base/before.$run") <(cut -d' ' -f1-4 "$base/after.$run")
done
```

Use Bash or Zsh. Sum the six `total` values per run, then take the median.
The local runs used Python 3.14.7, Shapely 2.2.0 and GEOS 3.14.1 on a busy
ten-core Mac. The timer includes plant generation, JSON, compression and a
temporary file write. Setup, readback and hash checks run outside the timer.

The fixtures use real packed terrain, blocked cells and sampled ground
textures with the corrected vector shoreline. Packed cells omit the original
vertex materials, planting exclusions and distance to track. The replay uses
the texture factor to choose near or far prescriptions and leaves tree,
track, platform and building indices empty. It isolates water queries and
does not reconstruct the original planting inventory. Use fresh compiler
outputs for a whole-city comparison.
