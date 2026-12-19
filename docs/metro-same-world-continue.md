# One normal Continue for the open world

This is a design and acceptance plan, not a save migration or a release
selection. Going through a Metro entrance must not switch to a different
game, and reopening the game must not make a different station trip just to
restore a checkpoint.

## Keep one real trip

Use the regular journey checkpoint people already resume. Retain the
existing independent Cab Practice save. “Walking inside Metro” becomes
one location of the ordinary street/Metro trip, not its own user-facing
slot. Separate Kala and Lauttis experimental slots exist only in the exact
local QA builds; the safe outcome for conflicting test flags is no private
or normal save reads or writes from that test, not disabling Continue in
the finished game or closing any entrances.

A normal same-world foot checkpoint needs four pieces:

1. **The real person pose:** world X/Y/Z, facing and pitch, actual step
   velocity, and the one active simulation clock. Save the native floor
   and room identity, and the side/level if that room has multiple
   relevant layers.
2. **One source-owned exit association:** stable station and actual
   physical entrance IDs plus the current connected component ID,
   not a nearest map marker, display letter, route/index order, or a
   fake door shared across the station. Exact world/room matching uses
   the semantic city and known fit/geometry version. A new app build
   alone must not invalidate a save when those are demonstrably
   compatible. Distinct future revisions may migrate only through an
   explicit validated version map.
3. **The one surface snapshot:** reuse the real street Session state, with
   vehicles/roads, parked tram, held traffic/services and timetable time;
   do not reconstruct a nearest street or start a parallel empty road
   simulation. Keep the relevant Metro service/hold record on that same
   clock rather than creating a competing time base.
4. **Recovery point:** retain the last genuine supported outside point of
   that trip, including the physical outlet identity. Keep the original
   saved bytes. If the indoor checkpoint cannot safely resume, show what
   could not be restored and make a return to that specific street
   checkpoint an explicit choice, not an automatic move or overwrite.

Only add a normal persistent checkpoint for shapes that can be validated
against actual floor/body contact after streaming the exact room and its
surrounding city. A moving lift/carrier, open door gap or unsupported
floor is not regular stable pavement; finish verifying that motion state
before persisting it, and keep the last good checkpoint while walking
remains possible.

## Restore in one prepared swap, not two scene starts

1. Check the bytes and bounded coordinates. Read the current exact
   city/Metro pairing, find the stable room and door in the trusted
   existing runtime, and reject a missing, shifted or differently owned
   room before touching the saved source session.
2. Load and fit the necessary original city tiles, thresholds and contact
   scene under the common game loading shell. Check the restored foot
   supports the correct layer and clears the player body. Verify the
   street anchor and road/tram/timetable state separately against the
   same world. Validate both time values before advancing the clocks.
3. Restore the real surface Session/traffic/timetable and to it attach the
   same-world foot state and original pedestrian camera. Render the
   first playable frame at the exact native foot while the loaded room
   owns it, with no independent room renderer or reset. On exit, normal
   movement across the real appropriate threshold returns native floor
   ownership to the same Session. No hidden guided path or nearest-stop
   spawn.
4. If anything fails, leave the checkpoint and all unrelated saves alone.
   Offer the last genuine street checkpoint if it still validates. A
   successful later checkpoint writes atomically as one ordinary record;
   loading a bad/missing/unsupported one never triggers a write.

## Gates before migration or release

- For both a shared west hall and an elevated/separated east platform,
  walk and save via ordinary UI, restart the entire browser context,
  Continue via ordinary UI, then use real keys to walk from the
  restored exact native floor back through its real outlet. Compare the
  first playable pose/camera/clock and real arrival pavement separately.
- Seed a genuinely occupied street (nonempty parked tram and held
  vehicles/services), and confirm the first playable clock and
  identifiers, not just that the replay eventually locates an empty
  baseline. Compare active yard/rail vehicles after coming back outside.
- Save on both sides of distinct mouths sharing one hall; reject a
  cross-station room, an old City companion under a new app, incorrect
  floor and lane, a moved/lost entrance, younger overlapping surface
  snapshot, stale parked/held content and corrupted record. Do not write
  the user’s previous checkpoint or a different journey slot on refusal.
- Use two previous ordinary 8/10-station archives and the exact current
  map to prove unchanged regular walk, drive, ride and Cab Practice
  behavior. Replay one archive-compatible cosmetic build and one
  deliberately incompatible route fit. Show explicitly supported
  migrations rather than accepting “same station name.”
- Verify no mode flags, test observer authority or temporary per-door
  keys appear in ordinary play. Separate local pilot evidence is useful,
  but cannot substitute for a real replay of the combined version.
