# Private 16-stop Metro cab practice

This is a nondeployable play-test of the reviewed Tapiola–Itäkeskus build.
The standard east preview defaults to **scheduled Ride and Walk**. Use
`?metro-preview=east&metro-cab=practice` on the approved HTTP loopback
build to try the same passenger corridor with manual controls. Choose
**Drive**, then M1 or M2 and the departure platform. This does not let a
candidate archive or a public URL grant itself authority: the existing
mixed city/rail/portal/deck/opaque-lining hash gate must pass first.
Exact Metro archive and lining hashes did not change. The new Continue
slot does not read or write ordinary, scheduled east, or 13-stop
Tapiola-practice progress.

The requested railway is the real passenger corridor, not an operator
training simulation. Cab practice assumes a separate traffic session.
Nearby trains follow the same published passenger calls where their
movement permits, with game collision following and dispatch holds.
M2 depot returns are active in the standard scheduled preview, not
in this practice session; there is no assumption that a player-delayed
cab can still fulfil its scheduled return. Both M1 and M2 are manually
drivable in either direction across all 16 stations. The driver brakes
for intermediate calls and can miss them. Automatic protection limits
the terminal and the gap to the same-direction train ahead. There is
no manual reversing or authority to enter a fitted branch/pocket.
A different return trip is available from the correct public platform
or route picker after stepping off. The desk retains the true service
destination, which may lie farther than the playable section.

Inside practice, a scheduled Tapiola terminating call is a service end.
For a through call (all current Itäkeskus duties and some Tapiola
duties), the signed place to step off is the end of the playable line,
not a real reversal. A scheduled autonomous through service may go
on in its fitted tunnel after control has been given up, behind the
verified sightline limits. The driver never sits in a moving fitted
branch or a staged depot train.

The fitted eastern decks do not all allow the old plus/minus 12-metre
door window. In matched Light/High art, sampling the actual articulated
M300 jambs at 0.1 m steps finds the first (more than 20 cm) sill gap at +5.4 m
(Siilitie east), -5.6 m (Siilitie west), and -5.4 m (Itäkeskus west).
Use a conservative plus/minus 5 m only for those sides, and require the
same limit when restoring a stationary open cab save. The station,
platform, position and door side are all kept across cold Continue.
No city-data or gameplay geometry is widened to accept a marker.

Verification: `tooling/tests/metro-east-cab.test.mts` checks the exact
archive, separate modes, hostile saved branch poses, full early/delayed
manual itineraries, hot traffic following, cold/moving checkpoint
semantics, markers and aggressive skipped stops. `qa/metro_east_cab.py`
opens the actual planner, captures the actual renders, and resumes from
both Home and a fresh page before stepping onto the correct terminal
platform. Moving the simulation clock is accelerated in the browser
harness; its desktop/touch runs are not physical-phone or live latency
tests. `python -m qa.metro_east_cab_dock` replays the separate witness
against real model doors and the exact art in both quality levels.
These tests do not certify every visual/structure detail in the city
or permit a release.
