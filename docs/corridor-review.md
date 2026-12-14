# Review a packed tram corridor

Build the client with `npm ci`. Use the project Python environment with Pillow,
Playwright and Chromium installed. Use a fresh output directory for each run.
The browser serves the checked-out client and the exact city selected by
`--city` on loopback. It does not modify the city.

## Release run for line 15

Run from the repository root with the same local sources used for the bake.
The inventory comes from the fitted survey profile and provides an independent
list of expected spans.

```sh
mkdir -p .local/captures/15
python -m qa.jokeri_grade > .local/captures/15/profile.json
python qa/corridor_review.py --city web/city --keys 15-0 15-1 \
  --inventory .local/captures/15/profile.json --out .local/captures/15
```

With a different packed directory, change only `--city`. For another service
pass both route keys and omit `--inventory` unless a matching crossing list
exists. The command exits nonzero for failed geometry, missing expected
structures, a camera mismatch or client errors. Geometry failures still get
pictures. Review all overview sheets and open the individual JPEGs for clipping,
blocked paths, overhead clearance, alignment and gaps at the ends of spans.

## Development runs

```sh
python qa/test_corridor_review.py
node qa/corridor_review.mjs web/city 12-0 12-1 > .local/line12.json
python qa/corridor_review.py --keys 12-0 12-1 --headless-only
python qa/corridor_review.py --keys 12-0 12-1 --codes H0342 H0872 H0873 H0888 H0889 \
  --sections 0 --out .local/captures/island
python qa/corridor_review.py --keys 12-0 12-1 --feature deck-w1119395118 \
  --out .local/captures/bridge
```

`--sections N` takes the first N difficult sections per key. `--codes` filters
stops, while `--feature` selects just one section ID. `--limit N` caps camera
sites per key after selection, with stops first. `--hz 15` or `--hz 60` selects
one render rate. These options leave the geometry and both walking rates intact.
The direct Node command needs only the built client and packed data.

## Read the evidence

- `geometry.json` contains per-direction peaks, failure intervals in metres,
  distant terrain warnings under `lod`, stop results and camera sections.
  `published` is the input stop code, `code` the duty call and `berth` the
  physical boarding face. A reversing terminal uses the next departure's
  platform and the opposite door side. For example, line 12 arrives at H0888
  via the crossover onto H0889. A platform on another track counts only when
  its actual surface has the required code and level.
- The scan follows the playable duty alignment from 17 m before the first
  centre to 17 m beyond the last, at intervals of at most 0.19 m. It reuses
  the network audit's 19 lateral rail probes, 13 mm minimum vertical clearance,
  150 mm maximum support gap and 3.6 m overhead envelope. Raw tile triangles
  and fitted decks are checked separately. Water or absent terrain needs a
  deck. An overhead crossing contributes its underside after slab depth.
  Line 15 also checks the 7.1 m design clearance at track centre with 5 mm
  packing tolerance. This does not measure tunnel walls or individual wires.
- The optional inventory matches overlapping route intervals by deck or roof
  because rail ways and deck outlines have different IDs. Missing bridge,
  tunnel or underpass matches fail. Unmatched lower ways get cameras for
  inspection because the compiler leaves deep concourses under intact streets.
  An overlap proves presence only. Check partial cover visually.
- Each door uses the stock's portal and landing offsets. The walker follows
  straight segments between ordered landings and the platform sample line
  toward each ramp, then steps one metre beyond the toe. At least one end
  must connect at both 15 and 60 Hz. A failure records the last position and
  attempted step. This tests a direct boarding path, not connectivity through
  the surrounding street network or every alternative around an obstacle.
- The client captures each stop, bends of radius at most 45 m, grades of at
  least 4%, clearance findings and structure entries, centres, exits and
  approaches 20 m either side. Each stationary drive starts at noon and runs
  0.2 simulated seconds at the chosen step. Cab and window use client lenses.
  Walking and street views use eye-height fixed cameras on nearby surfaces.
  An unavailable surface is labelled `unverified` in `frames.jsonl`. Check
  these views manually. The log also records seat, eye, aim, FOV and filenames.
  The paired runs require identical camera poses. They do not measure GPU
  throughput or replace a moving duty replay.
