# Herttoniemi: detached formation fitting recipe

Herttoniemi's overhead building data gives closed solids where the real
railway has through openings. The game uses a **modelled retaining
lining**, not surveyed underground structure. Its geometric basis is the
original rail and three named city shell owners, published surface and
roof measurements, and the narrowly bounded supported surfaces below.
There is no new track, grade, doorway, collision surface or room.

The historical assay produced detached, non-publishable local builds.
The current production path is separate: it uses the checked current
app/city companion and immutable source tiles, then mounts the modelled
surfaces in the ordinary Stage only while the matching fitted tile
owners are present. It neither reuses a local fixture as authority nor
synthesizes an older release inventory. The experimental input files
remain pinned so the fitted art and prior reference can be compared.

## Ownership and checked inputs

`prepareHertsiFormationDraft(read)` takes a caller-supplied reader for the
stable archive. It checks the known outer inventory and actual role bytes,
then the two decoded original tiles. It independently checks exactly
the named source owners in each tile together with their original Int16
triangles, effective render fragments, and original render indices. It
rejects missing, reordered raw inputs, duplicate/different owners, a
previously altered effective shell or any resulting byte drift. Reading
or approving the archive digest does **not** make a release or portal.

| Tile | Retained original owner | New bounded fragments | Original faces wholly above the cut, unchanged |
| --- | --- | ---: | ---: |
| 23_-15 | b740114 | 319 | 104 |
| 24_-15 | b743328 | 52 | 10 |
| 24_-15 | b743764 | 124 | 45 |

`fitTile` only substitutes those owners' effective draw triangles and
their source IDs. It returns the other objects, original triangles, rings,
all occupancy and other tile data unchanged; no neighboring fit is
registered. `makeLining` returns a detached Group; placement in the world,
floor or passenger/driver logic is not part of this interface. The three
existing owner surfaces (924 triangles), 87 m dry lining (8,802 triangles),
inward join (616 triangles), and independently held one-node lid (eight
soffit triangles) each retain their measured bounds, materials, global
coordinates and renderer orientation. No terrain/sea mask or far visibility
override is made. In particular, it does not alter the separate accepted
Herttoniemi A/B hall ground-material fix.

Production preparation verifies the current released inventory without
reading the archived companion. The old archive entry point remains
available for offline reproduction. A prefetched but unmounted tile,
a failed fit, or a retained tile after eviction cannot leave a detached
lining floating in the original world. The committed release still needs
an ordinary exact app-and-city gameplay check through Herttoniemi. The
offline fit and previous separate browser witness do not certify a new
release, the entire corridor, or a structural underside.

## Offline regeneration

The four TypeScript payloads under `src/metro/hertsi/formation-data` were
copied byte-for-byte from the independently tested geometry. The readable
plan in `tooling/qa/fixtures/hertsi-formation-v1.json` records the six actual
bounded channel polygons and eight source face-lip records. The replay
uses original face IDs and a Float32 degeneracy check without discarding
unrelated upper source faces. It regenerates all 495 clipped shell
fragments byte-for-byte against the detached recipe. No screenshots or
browser observers are used to generate them.

```sh
npm run build
node qa/hertsi-formation-reproduce.mjs "$ORIGINAL_ARCHIVE"
HERTSI_FORMATION_ARCHIVE="$ORIGINAL_ARCHIVE" node --test tests/metro-hertsi-formation-draft.test.mjs
python -B tooling/qa/hertsi-formation-lining-reproduce.py \
  "$ORIGINAL_ARCHIVE" "$RAIL_TRANSECTS" "$MUNICIPAL_TRANSECTS" \
  "$APRON_SURVEY" "$SINGLE_PANEL_RECEIPT"
```

The last command independently recomputes the exact three lining sets
without modifying any archive or generated assets. Supply these reviewed
input exports by their names (the script pins each SHA and refuses a
different input): `native-paired-transects.json` (617b1baf…),
`municipal-roof-transects.json` (3bacc429…), `connector-survey.json`
(784be6c8…), and `one-node-source-bounds.json` (6592a84b…). It places the
short dry span's floor below the existing rail and only places soffit
where four original neighboring source columns support it. The inward
connector goes to the existing apron with a 12 mm recess at the inner
join and independently positive rail/ground reserve. The pinned one-node
allowance only affects the one tested panel; the difference must be eight
inward-facing soffit triangles, not a filled or widened roof. Reviewed
raw measurement exports remain outside app source; their hashes, exact
parameters, shapes and executable reconstruction are all preserved.

See [the separate witness record](metro-herttoniemi-formation-witness.md).
