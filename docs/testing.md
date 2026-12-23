# Testing a city

Use this when you compare two built cities or look into a geometry finding. The commands for the code itself are in [AGENTS.md](../AGENTS.md), and the full-city run on GitHub is in [city checks](city-checks.md).

## Comparing two packed cities

Run these checks when changing the importer or refreshing a source. The directory can be a different checkout’s packed city. Install the [Python dependencies](rebuilding.md) first. Set `prior` and `candidate` to complete city directories. Build the client once before the comparison. The landmark probes load the **current** compiled client in both cases. To test a renderer change itself, produce the two reports in the two built checkouts instead.

```sh
npm ci
mkdir -p .local/review
.venv/bin/python -m qa.city_quality "$prior" --json .local/review/before.json
.venv/bin/python -m qa.city_quality "$candidate" --baseline .local/review/before.json \
  --strict --json .local/review/after.json
```

Write each report to a separate `.json` file outside the city under test. Keep reports and renders out of Git. Each report includes a digest over the manifest, paths, skyline and every named tile. The command stops if the digest changes between the initial read and the end of the geometry checks. Keep the city idle through the final surface scan. Comparing a city with a different extent can legitimately add candidates. Review them as a separate group.

### What fails the check

- A broken border, an invalid [shell or skyline](buildings.md), or a failed [custom support or clearance](landmark-evidence.md) sample fails even without a baseline. The first client probe checks Tripla’s street side, passage and tracks. It does not cover every custom structure.
- A comparison also stops on a lost tile, building, model, anchor or previously measurable ground. A deliberate removal or a move out of the selected extent needs review.
- Strict comparison also reports new or worse wall candidates, new ambiguous or candidate path sections and a larger same-facing cross-draw area. These are review requests. A bridge, an open gallery and a second building can all explain a gap over the raw terrain.
- The previous report stays readable even when its own city has defects. The new build must pass the geometry check on its own.

The [surface scan](../qa/surface_sanity.py) adds a `sanity` section for steep surfaces, prop placement, buildings, plants, seams and narrow strips of bare ground. Review it separately. Its findings do not affect `failed` or the exit status, even with `--strict`.

### How to investigate

1. Inspect `delta` in the candidate report. For a building, look up the ID in `foundations.findings`. For a path, match its feature, direction and bounds in `pavements.findings`. A small elevation correction alone does not create a new path ID.
2. The support scan follows the [rendered wall](../qa/support_audit.py) through metre-grid and triangle crossings, including fractional pieces left by a cut. It uses near-vertical walls with a horizontal foot longer than 10 cm at or below the recorded base. Flag the largest measured clearance above 5 cm. Ignore changes of at most 1 cm between two already flagged maxima, matching the packed terrain’s centimetre precision. Retain the tile, point, surface, nearest line and distance even far from a route.
3. `newlySupported` means a previously flagged building now has a complete set of measured wall samples within tolerance. `noLongerExposed` records a different case. A visual cut removed the entire measurable edge. Check the [mesh audit](../qa/mesh_audit.py) for lost area or overlapping ownership before accepting that change. A missing foot, an out-of-bounds sample or a replacement landmark is never counted as a new support.
4. Check [neighbouring roofs](terrain.md), transport layers, entry paths, arcades and access on foot before extending a wall. Pair the [pavement review](terrain.md) with the separate [bridge landing checks](bridges.md). Confirm the [cross-draw findings](terrain.md) with a moving camera. Occluded faces and intentional layers can produce pairs.
5. Keep the physical and visual tests. A clean comparison is not proof that every sidewalk or roof in the city is correct. The path scan looks for specific short breaks, and the wall scan omits sloping feet. The landmark probe covers registered bearings. The opaque audit covers the listed models, independent of how often the player sees them.

### Judge a general bake rule

Start with [`qa.world`](world-check.md). It runs these checks together, walks the paths and ranks what players would see.

Run `PYTHONPATH=. .venv/bin/python -m qa.bake_faults STAGE/city --json .local/faults.json` before and after a full bake. It counts leaning walls, steep soft ground, kerb teeth, broken bands of paving, scraps in lawns and empty tree grates over the whole city, and lists the worst places near tram lines. `--before OLD.json` prints the old counts beside the new ones. A lower count is not proof: look at a few of the places.

### Inspect station neighbourhoods

Use the same city directory for all checks. The readers support raw compiler heights and compact web heights. For a web release, verify the [city inventory](web-edition.md) first.

- Run `.venv/bin/python -m qa.metro_neighbourhoods CITY > .local/metro-neighbours.json`. The report covers platform and entrance tiles plus each surrounding ring. Exit 1 flags candidates. Exit 2 means incomplete coverage, including neighbours beyond the city boundary. Check the findings even when coverage is incomplete. A building above terrain can rest on another structure.
- Run `.venv/bin/python -m qa.foundation_grades --city CITY` with the Helsinki and NLS surveys installed. The default probe compares one-metre edges within five metres of Helsinki Central. Inspect disputed rises against steps and other intentional changes of level.
- Run `.venv/bin/python -m qa.footprint_trace CITY b739779 -394 -159 4` with the matching Helsinki registry and LoD2 data. Compare Postitalo with Sokos using `b739911 -443 -94 11`. Check the source triangles before deciding whether a bend comes from the survey or a render cut.
