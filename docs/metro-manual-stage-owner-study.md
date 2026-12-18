# Manual Metro and the original city Stage: private integration boundary

**No manual native route is enabled by this source study.** The exact
16-stop Cab Practice game continues to use its existing renderer. It is
incorrect to claim that this change fixes the complete manual trip, adds a
service, grants public access or qualifies any clearance.

## Actual reproducible behavior

Using the exact archived service, the normal map supplies M1 and M2 with all
16 ordered stops each way. The real Drive planner calls the existing
separate Cab Practice service; it does not lack an in-range terminal,
next stop or manual controls. The normal scheduled service separately keeps
the 876 Tapiola pocket moves. Cab Practice intentionally doesn't let manual
or delayed public-facing service take over those turns.

The first real cab render at either endpoint goes to the old Metro scene
and camera. The CPU audit captured actual render dispatch with qualified
packed source and real staged H art: Tapiola temporarily reparents that
already-owned hall for the separate render; Itäkeskus uses a legacy surface
plus Metro pass. Neither chooses the original camera, shared clock or its
native frames. The surface pass can hide the old city actors by design. This
is not an absent package or a throttle bug. Independent pure simulation of
all eight M1/M2, both-way, normal and delayed 16-stop runs had all 15 next
stop codes, physical manual berth/door results, original fleet protection and
32 exact restore comparisons. Headroom, rail construction, route artwork and
the browser are different proofs.

## What this change adds

- One private, identity-bound clock lease for a manual Metro surface view.
  It can start only from an unowned title session and a finite real time/eye
  location. It creates no walking character, owned Tram or second city. The
  original timetable supplies the ambient tram fleet; roads receive its
  real train approaches and cab eye focus, never a fabricated own tram.
- Stage offers `beginSharedMetroCab`, `frameSharedMetroCab` and
  `endSharedMetroCab`. The valid frame copies the authored cab eye into
  the original camera, using the normal Stage/optics path. An ordinary
  frame cannot steal its eye or advance the same scheduler a second time.
  Manual traction, brake, doors and stop index remain wholly in
  `MetroJourney`. A stale/copied lease, invalid time/eye or discontinuous
  clock cannot transfer ownership. Pause is idempotent; init and frame
  failure release the lease, restoring the previous title state's clock,
  arrays and separation manager. Title/ordinary starts revoke it. Existing
  interactive street and shared passenger logic are unchanged.
- It is not called by the default router. There is no change to release
  pins, menu, cab checkpoint shape, station inventory, original actor data
  or package authority; no new geometry joins the render.

## Next practical integration

1. Build an explicit rail-span and adjoining station ownership inventory
   for tested sections. A section uses the existing Stage-visible room,
   near-city art, rail and tunnel profile. Only separately proven original
   roof/sky/formation cuts can apply. A cast, package hash or mere platform
   mapping is not rail clearance. Keep the crew working on Herttoniemi,
   Kulosaari and actual other-side approaches independently.
2. For a **qualified exact span only**, stage the actual rolling Metro
   actors with that existing owner during one HDR draw. Do not borrow
   both a local room and its existing Stage copy, use the whole legacy
   underground group, or transplant a different turnback/route. Mount no
   new street layer and do not route an already-admitted native cab
   through a silent legacy fallback when a genuine owner is missing.
3. Use normal loading to acquire once at the actual Cab Practice instant.
   On cold Continue validate that exact cab/service checkpoint separately,
   re-enter through the same verified span, and reconstruct unchanged low
   roads at its recorded time. Remove the draw group and release even on
   renderer/geometry preparation failure, explicitly handing exit ownership
   back to a real supported deck, not a pretend street avatar.
4. Cold Main Menu validation in an exact loopback-only pair: on a fresh
   normal page select Drive, M1 at Tapiola heading east or M2 at Itäkeskus
   heading west, and Start cab practice. Check the first perspective draw
   (not just after a camera transition). Drive with actual Space/W/F; open
   doors inhibit traction, closed doors permit it, and emergency stops
   between stations must not open a door. Check identity of original Scene,
   camera, optics target, clocks/actors and the precise E0003/H0032 next
   codes. Record both failing current fallback and exact successful candidate
   only after validated span ownership; subsequently test extended controls,
   rendered clearance, alternate views, pause and cold resume separately.
   The ordinary package must remain unpublishable until independent actual
   public acceptance. This CPU work does not claim any new browser pass.
