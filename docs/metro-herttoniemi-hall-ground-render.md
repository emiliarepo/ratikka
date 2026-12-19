# Herttoniemi A/B: terrain showing through the existing ticket hall

This is a **render-only** fix to the A/B ticket hall floor, not a new
entrance, geometry fit, train clearance result, or whole-station art pass.
The private before witness `81094e29` observed a dark green ground sheet
inside the named A doorway while the player remained on the original
+11.85 m pavement. The existing tile/slab, truss, columns, glass and
downward banks were visibly present but much of the floor was hidden.

The exact `94502ad0` archive's `24_-15` terrain spans +11.70 m to
+11.94 m at 20 cm sampling inside the upper hall. The authored slab is
+11.78 m. In 20,586 exact near-terrain samples, 13,832 grass samples are
more than 1 cm above the slab. That explains both the broad green field at
A and the false upper lid over walkable banks. The bank centerline treads
are still present underneath it. Raising the room or the street deck
would move previously verified contacts and is not the right fix.

The fragment applies to near terrain for **only** the original tile
`24_-15` while the existing Herttoniemi atlas room is visible. It follows
the unchanged A/B local hall rectangle, 2.3 cm in from its four faces,
and only discards that shallow +11.65/+11.98 m upper sheet. It does not
draw replacement terrain or hide water, scenery, vehicles, the bank model,
or any nearby tile. No new LOD, path setting, save, renderer state, door,
rail, catenary, C pavilion or terrain height/occupancy bytes are changed.
Published exact eastern atlas admission owns whether the art exists; no
new permission, new mode, or global host flag is added.

CPU tests preserve actual authored hall and stair hits in both quality
tiers; they check A/B and C exterior pavement, source Ground queries,
all 1/2/4 m terrain mesh/index byte hashes, neighboring shaders, far
terrain and art culling. They were run against the unmodified audited
byte archive, not a terrain fixture with the grass already removed.

## Matched visual gate (not completed by CPU)

Reuse the verified private ordinary `--exterior-only` trace with the new
app sealed to the same raw original tile pair, 1320 × 770 High / Metal,
fixed UTC 2026-12-15T10:00:00Z (local 12:00), no QA query. From the normal
Explore planner choose Hiihtomäentie A `n418089230` and Start walking.
The saved before eye's floor pose is
(4725.938118076294, 11.85, −2783.159885475313), looking through the real A
face. Reproduce the initial frame and short W/D/S/A loop. Verify contact
stays on original pavement with no replacement scene or errors. In the
paired still(s) the green sheet should disappear behind the exact same
pillars, the tiled floor and bank mouths should read, and exterior paving
and adjacent grass must not acquire a hole. Do not call a scope fix
visually accepted without those matched frames; refinement of the upper
hall's masses is a separate art decision.
