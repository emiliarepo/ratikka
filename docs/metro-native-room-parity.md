# Same-world Metro: room parity, not a release selection

RATIKKA can test each common hall, platform, depth renderer and city owner
once as a group. Each actual opening still needs its own pavement, jamb,
floor height, collision and direction check. Different street positions do
not imply different game scenes. Conversely, the same platform station ID
does not prove that a player walked to it in the original world.

The room composition tool runs only under tooling. It never changes
`selectedNativeStreetRelease`, issues a production companion, mounts new
doors in the app, or treats a QA URL as release authority. The numeric
thresholds are generated from the real factories in both graphics tiers,
compared exactly, and bound back to the checked station/route archive.
Packed ownership, unchanged 12-0 or other real surface route, and each
explicit scenery replacement remain distinct from the platform itinerary.

## What joins what

| Shared source mechanism | Physical witness so far | Things that witness cannot grant |
| --- | --- | --- |
| Central Compass: A `n189437356`, B `n2261292458`, O `n1003278927`; separate upper contacts with a common existing island | In normal Explore at the unflagged local game URL, use ordinary arrows/WASD to go from A pavement past both real hall turns onto the existing y=−22 boarding island, then back through the physical Kaivotalo B and both arcade corners to real pavement. Explicitly preserve the same clock, session, camera, city, signals, roads, fleet, timetable and original draw throughout. | A does not confer its depth role on B inward, O, the K/L pavilions, or another hall. The A/K1 upper bridge variant requires a joint ordinary replay; the existing A→B proof does not exercise it. |
| Central railway frontage: K and L pavilions plus distinct J west/east leaves `n315279614` and `n315279616` share the K1 contact; mounts together | Both J leaves fit their own physical planes in the geometry check. An exact private selected J origin, the real lower hall and original boarding island were walked and returned in High with the same original Stage objects. | A second J leaf, K or L cannot borrow that complete browser itinerary simply because it shares K1. The K1 renderer requires both genuine J leaves and the real mounted group, not a matching label or clone. |
| Kalasatama A: distinct physical north `n1110673069`, south `n1721173720` and separate H0026/H0027 boarding edges | South exterior → actual A hall → south car rising 9.559 m → route to H0027 (1100601) → same car down → exact south exterior. Separate earlier north lift proof used its own car/H0026. | Neither proves other entrances, access to the closed gallery, or a change to pedestrian/vehicle service. Cold Continue is a separate warm/cold positive plus malformed-save negative and must keep its own slot. |
| Lauttasaari B mall: West `n4418310984` and East `n3407718427` plus B Otavantie `n4709018766` share one distinct hall/contact | West true pavement → retail corridor → shared B hall → existing y=−25 island → same paving. East true sill reached the upper corridor and back, not the full platform browser walk. The matched High shaft screenshots verify removal of the exact sky/terrain/paving artifacts. | The independent standalone B incline has the same B ID and cannot be added to this profile as a second factory. A separate real configuration may be tested. Neither gives a new inward renderer to Otavantie B in the mall profile, or verifies East full platform and actual-device or cold saves. |
| Keilaniemi G `n4107581091`: original Stage-owned G aperture, side stair, and shared B island | Exact Line 15-side sidewalk → real G aperture and side stair → existing platform → same sidewalk. Original pavement remains authoritative outside the single fitted wall entry. | Do not create a generic StreetPortal with unrelated capsule collision just to fit a group API. Do not infer an opposite bank, other Keilaniemi entrances, or a future G save slot. Normal user-mode admission requires explicit Stage and Ground bindings, including the bounded render cut. |
| Itäkeskus B `n663817610` and C `n664811218`: different public mouths and boarding-strip direction, one actual Itis artwork/contact atlas | B real exterior through west hall to original eastbound strip, C true plaza and off-centre hall through its own fixed bank to original westbound. Each returned through the same doorway. The exact two render-only B views remove a narrow false ballast/foliage shape and one separately proven protruding plant. | The other direction is not inferred per door. B cannot change to the C or D mouth if a nearby hint is clicked. Neither A/B roof ownership nor one test of C grants D, lifts, the full station visual, or other doors. |

Some witness cases used a private opt-in harness at the time. The Central
A-in/B-out test did not use that mechanism: the game opened normally,
the three authored doors were selected only by the sealed local app,
and the production verifier rejected its distinct local-only companion
syntax. Its separate permanent receipt is a useful normal-controls sample,
not release authorization or evidence about every configured entrance.

## Repeatable qualification

```sh
npm run build && npm run typecheck
RATIKKA_METRO_PRIVATE_PACK=/path/to/verified/pack \
  node --test tests/metro-native-room-parity.test.mjs
```

Use the exact immutable reviewed 16-station archive, not a short Metro
prototype or an older retained public pack. The tests separately require:

- the exact city manifest/inventory/Metro/fit identity and real packed
  owners in the source-selected groups; absence of a shipping selection;
- both graphics tiers' leaf sets, rooms, real path keys, finite thresholds
  in both directions, false approach/wrong-height/oversized-step controls,
  no renderer transfer from clones or another door;
- the real Itis atlas, shared contact, distinct labels and actual correct
  boarding strips; the real Keila packed G sill, fitting only the old
  pavilion aperture and keeping the same terrain/buildings and original
  island.

A browser replay is a separate gate. Use the shipped menu mode and actual
input, start outside the true street threshold, include the genuine turns
and landings, use the existing boarding strip, and walk back to exterior
street. For cross-exit paths, verify both named real openings; for reversible
same-door trials, run both sides of each threshold. Keep exact app/dataset
identity and capture a renderer/scene/actor/time/pose trace, not just an
arrival screenshot. Record the failed gates as well as successful ones;
never treat fixture or CRC coverage as owner approval to publish.

Check the separate unflagged Central hardware witness with the offline auditor:

```sh
python3 qa/metro_ordinary_room_receipt.py /path/to/ordinary-actual-high-v2.log /path/to/private-preflight-v2.json
PYTHONPATH=.:qa RATIKKA_ORDINARY_CENTRAL=/path/to/receipt-folder \
  python3 -m unittest qa.test_metro_ordinary_room_receipt
```

The auditor also checks interim phases for hidden original actors, foreign
rendering, depth/scene/clock resets, and the exact artifact paired with separate
relay verification. A separate browser driver must actually observe those
values, and the auditor deliberately provides no production receipt.
