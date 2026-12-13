# Streets, landings and rail clearance

The old survey was giving a car lane several metres of crossfall at the former
Hakaniemi ramp. At the zoo, ground intended to support the new entrance cut
through the track. At Pitkäsilta, fixing the ground exposed a second object
conflict, the cap of the stone quay visible through the road. These need
checks on the final geometry of **each layer**.

## Ownership and precedence

1. Reconcile coastlines before the height solve. The two local corrections
   in [landings.py](../compiler/landings.py) use OSM coast outlines constrained
   by the municipal street faces, one at the Finkensilta junction and one north
   of the Palosaari skerry. Both stop on changes to the surveyed input that
   would invalidate the selection.
2. Remove displaced construction ground. Fit longitudinal grades to mapped
   roads over the full carriageway. The [street solver](../compiler/streets.py)
   combines overlapping sections on a common lattice and eases back into the
   measured terrain. It leaves out passages, tunnels, private ramps and most
   unclassified tracks. Retain the GTFS and OSM route grades and the surveyed
   platform edge as higher priority constraints.
3. Build the elevated road and its two paths on Hakaniemensilta as separate
   surfaces. The lower terrace continues beneath the road. Walkers and
   renderers query the same indexed triangles. A vertical hint selects the
   correct level on a walk. [Other crossings](secondary.md) include roof decks.
4. Fit both rail directions to all six primary bridge decks. The compiler
   calls pure JavaScript functions via Node without a graphics context.
   `paths.rc` stores the resulting sampled cross sections in
   `surface.rows` as longitudinal distance followed by four numbers per band,
   left and right horizontal positions and the two vertical offsets in metres.
   `surface.bands` names the uses and finishes. `heights` captures the two
   track corrections. The terrain cut covers the 1, 2 and 4 m meshes.
5. Constrain quay stonework independently, including coping on the landward
   side. Protect railheads last. Construct branch rail contacts from the actual
   occupied graph intervals, repositioning three masts away from the turnouts.
   Keep the [pointwork](pointwork.md) check separate from the [moving ride
   check](headways.md). A broken rail head need not cause a movement jump.
6. Apply YLRE ground materials above inferred bridge aprons, keeping
   pedestrian asphalt (23), uncoloured cycle asphalt (24), coloured cycle
   surfacing (8) and cast roadway concrete (25) distinct. Compile the
   [pier](piers.md) extension after the ground bake.

## Source decisions

The Helsinki [Hakaniemensilta decision and approved drawings](https://paatokset.hel.fi/fi/asia/hel-2021-009898/7cf8a41c-b854-4490-b53b-52341e0ee309)
include the [street drawing](https://ahjojulkaisu.hel.fi/8674EFC7-BACB-CD77-9787-7D32DEF00000.pdf)
and [section](https://ahjojulkaisu.hel.fi/C7E2ADE5-2298-C5B4-95BB-7D32E0E00000.pdf).
Use the [Hakaniemenranta and Merihaansilta plans](https://paatokset.hel.fi/en/node/23275)
for the tram crossing and its transition to the shore. In N2000 metres the
controls are approximately +4.7 at the tram crossing, +2.8 at the lower path
abutments, +6.9 at the deck above the terrace and +8.2 at the road crest.
Interpolation, structural thicknesses, ramps and support spacing are estimates.
These are planning documents. They do not establish the as-built elevations
at every point. Download them for local inspection with
`python sources/hakaniemi/fetch.py` or verify the pinned archive with
`--offline`. No PDFs or aerial pixels are included in a game package.

## Reproduction and limits

Run these checks after a complete local build. The last two also require the
[local aerial cache](aerial.md) and hardware Chromium respectively.

```sh
node qa/decks.mjs web --strict
node qa/headways.mjs web --strict
RATIKKA_POINTWORK_CITY=web/city .venv/bin/python -m pytest -q tests
.venv/bin/python qa/crossfall.py --out .local/grade.json
node sources/coastcheck/joins.mjs web --walk
.venv/bin/python sources/coastcheck/audit.py web
.venv/bin/python qa/approaches.py --width 1280 --out .local/approaches
```

On the December cache, 56/1,328 failing primary walking tests became 0/1,328.
The packed model passes the 70 bonded rail contact checks, both directions
at 15 and 60 Hz and the three detail levels for terrain at all 12 deck ends.
The most useful inspection views are `kaivokatu`, `korkea`,
`abut-0-0-1`, `abut-1-2-1`, `under` and `hakaniemenranta`.

| Ground road subset | Samples | Over 8% crossfall before | After | 99th percentile before → after |
|---|---:|---:|---:|---:|
| Regional bake | 94,850 | 2,573 | 170 | 17.30% → 2.42% |
| Within 110 m of line 12 | 7,809 | 493 | 23 | 30.50% → 2.74% |
| Hakaniemi test area | 690 | 41 | 0 | 42.84% → 1.39% |

Outliers include vertically separated places on Fabianinkatu and Pengerkatu.
A ground sample alone cannot resolve those levels. The crossfall test excludes
decks. Close pavement seams, side grades and the shape of the reclaimed shore
still warrant visual inspection on each rebake.
