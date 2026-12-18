# Herttoniemi original-world pedestrian role (private candidate)

This donor uses the existing Herttoniemi archive and the existing Stage atlas.
It does not replace a tile, alter the 16-station roster/timetable, add a route to
a selector, or change the previously verified formation/rail artwork. No public
activation. It needs a fresh local-only composition statement with the exact
new app hash and the extra `herttoniemi-original-a-b-c-pedestrian` role; the
old formation-only statement is deliberately insufficient.

Use four existing public leaves: A `n418089230`, B `n418089231`, and the two
distinct physical C leaves `n11665735058` / `n11665735059`. The actual doorway
plane admits inward movement (not a nearby map pin); the private checked strip
is ±0.31 m either side of each leaf center. On return use the plane exactly
0.67 m onto the *same* original apron, where raw Ground and the modeled foot
agree within 2.5 cm. The cosmetic sill is not used to transfer Ground ownership.
Only the existing island route for the active leaf and the same physical
return are enabled. A/B share the original hall but peer-exit switching, lifts,
board/alight, waiting shortcuts, and cold Continue are not covered.

The old detached Herttoniemi renderer is not allocated in this walking role.
The normal surface dispatcher and walk loop keep their input/view and carry
the actual person/velocity back into the original Session via `shareWalk`;
the narrow role cannot call a legacy exit, load, or spawn. The tests exercise
that CPU lifecycle, real archived tiles, the Stage atlas meshes/contact, the
named portal, and the original Stage renderer **request**. They do not start
WebGL, prove production packaging, or establish surveyed art fidelity.

Use the exact original archive directory and run the CPU fixture:

```sh
npm run build
RATIKKA_METRO_PRIVATE_PACK=/path/to/exact/original/archive \
  node --test tests/metro-hertsi-local-walk.test.mjs
```
