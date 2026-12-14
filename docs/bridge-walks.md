# Fitted bridge landing walk check

Run `node --test tests/bridge-walks.test.mjs`, then build and use
`node qa/bridge-walks.mjs web` with that build's packed city. The output is
an advisory JSON report, not release sign-off. Start at the centre of each
fitted walk or cycle strip near each end, follow the deck tangent a short
distance onto its approach, then walk back. The city's runtime surface
selection and exact movement gate check available levels, height changes and
walls. Reports retain the bridge ID, side, lateral offset, surface kinds,
tiles and coordinates for the first failed probe. Granite and kerbs are
recorded as potentially intentional hard-material transitions, not as breaks.

The initial replay loaded the complete 2,171-cell public city manifest, with
tiles around the six fitted spans as needed. All 42 centreline traces walked
both ways; 36 ended on broadly paved walking surfaces, six on granite or
kerbs (Merihaansilta and Finkensilta). This is not a continuous width check,
a bicycle rehearsal, or coverage of independently modelled Pasila/crossing
approaches. It does not assert that a clear walk physically matches every
surface seen in a moving cab. Compare suspicious cases with the rendered deck
in both directions before changing surface ownership or height.

## Wider landing sampling

Add `--width` to sample parallel tracks at most 0.65 m apart across the
strip, while retaining the centreline and leaving a player's radius plus
3 cm at either edge. A `profile-exclusion` is a start point that the fitted
bridge profile itself marks blocked (for example a parapet/bench setback).
It is distinct from a new obstruction or a step found during traversal.
The report still covers only short fitted-bridge joins, not independent
crossing meshes or an entire bridge from one end to the other.

A width replay of the public packed reference produced 202 traces. Of these,
160 connected to paved ground, 28 made a walkable hard-material transition,
six remained walkable but ended on meadow/ground at Gunillankallio, and eight
hit existing profile setbacks at Pitkäsilta, Palosaari or Kruunuvuorensilta.
No hard movement failure was identified in the other anchors. Verify the
meadow/ground traces against both approach views before changing materials.
