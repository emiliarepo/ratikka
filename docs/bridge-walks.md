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
