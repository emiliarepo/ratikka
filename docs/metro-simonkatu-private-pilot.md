# Simonkatu D: two real leaves, one Metro approach

The [HSL station map](https://staticfiles.hsl.fi/globalassets/matkustaminen/tulostettavat-aikataulut-ja-kartat/metroasemat/rautatientori_1730x1180_7.11.2026.pdf)
identifies Simonkatu/Forum as D. Under that same public label the
mapped canopy has two actual perpendicular sliding-door leaves.
North is OSM `n4642650077`; West is `n296044102`. The street openings
are distinct but lead into one vestibule, one six-metre stair and one
lower corridor. That real corridor is physically joined to F's western
passage before the already tested Sokos/Kompassitaso route. It isn't a
duplicate of F's approach. The referenced approximate stair and hall
heights are a fit; the two sills use the packed pavement.

The renderer checks the exact `b784838` 10-face canopy in tile `-3_0`
before substitution. Its neighboring `b831677` building and both original
city-wall records remain. The only pavement override follows the
documented supported vestibule approach. North's original wall
clearance stops ordinary movement near +0.58 m in front of the actual
door; the scoped North override extends to +0.75 m, not the rest of the
canopy or street. The West uses its own narrower extent. Both door IDs
share the same fitted room geometry.

D is separately enabled only on the exact non-publishable private pack,
behind the existing F/Sokos and Central QA options. The mapped lift
(OSM `w470014072`) is visually closed pending a real accessible journey;
this is not a claim about the lift's current real-life status. No
additional Forum doorway or retail opening is implied. Final exterior
photo fidelity needs its own review.

Both desktop leaves separately passed street → actual lower stair foot →
same street. This checks ordinary foot movement, with 13 North and 11
West milestones, not the platform by itself. A separate strict-GL
cross-door check at 390 px entered North, descended to the same stair's
−6 m relative level, came back up, and left through West. It kept the
same surface separation object and had no camera jump, shader error or
default depth clear. Reproduce with:

D West also completed the full 57-waypoint desktop keyboard trip through
the actual Forum/F, Sokos and Kompassitaso links to the −22 m platform
and out at West. The same surface separation object survived; 500
near-door surface draws had no suppression. The live doorstep steps
were 3.667 cm in and 1.611 cm out, without a camera jump, main-frame depth
clear or console shader error. This full platform proof is for West;
North's evidence is its separate street/stairs walk and the narrow
cross-door walk above.
