---
name: check-changes
description: Review finished RATIKKA pull requests, test them together and merge them. Use when one or more pull requests are ready, or before merging anything that touches rendering, stations, traffic or the compiler.
---

# Test pull requests together, then merge

Changes that pass alone can break each other. Test the exact combination that `main` will hold.

**Work in batches.** Put small related fixes into one pull request. Run City checks once for a batch, not for each change, and do not repeat locally what GitHub runs. A visible change still needs its picture, and a change to stations, traffic or the compiler still needs its focused tests with the city.

## Land pull requests

Several open pull requests are fine. An open one that nobody lands is not: it goes stale, conflicts and gets checked again. Aim to merge each one.

- **Merge small and early.** When one is good, it lands. It does not wait for the next idea or for the rest of a stack.
- **Land a stack from the bottom.** Each step works by itself. Run City checks once on the top, which holds the others, then merge them one by one in order.
- **Do not swallow other pull requests.** If your branch needs open work, stack on it or ask for it to land first. Close one only when its idea lost, such as a speed-up without a measured gain, and say why.
- **Look first.** `gh pr list --search "WORDS"` shows whether somebody already works on the same fault. Add to theirs or ask.
- **A draft says why.** One line `Waiting for: ...` names the picture, run, decision or pull request. When that is done, mark it ready and tell the lead the head and the evidence.
- **Your conflict is yours.** Merge `main` as soon as yours conflicts, before you ask for a review or start City checks. In a stack, start from the bottom.
- **Land before you open more.** With several ready or nearly ready, finish those first.

`python3 qa/open_prs.py` lists the open ones that need somebody. The lead runs it each day and before a release, and merges what is ready.

`python3 qa/open_issues.py` does the same for issues. It names those whose steps were merged without a word on what is left. The lead runs both, and closes or shortens what the second one lists.

## Review and merge

1. Read each diff and its report. Check that the pull request does what the owner asked, that player-visible work has a `docs/changes/` note, that nothing outside its scope moved, and that it ends with `Fixes #N` for each issue it solves completely.
2. Combine them on a throwaway checkout in your own worktree:

```sh
git fetch origin && git switch --detach origin/main
git merge --no-edit origin/BRANCH_A origin/BRANCH_B   # merge one at a time if this conflicts
npm run build && npm run typecheck
```

3. Run the combined check in the background. It takes one to two minutes and needs a stage folder, see [visual-check](../visual-check/SKILL.md).

```sh
nice -n 15 env PYTHONPATH=.:qa .venv/bin/python -m qa.regional_selector "$STAGE" --rooms --legacy
```

It must end with `failed []` and list all stations, gates, western rooms and `12-0`, `12-1`. It checks that routes and doors work. It does not check how anything looks.

4. Run the focused tests of every changed area at the same time. Compiler changes also need their pytest files, since this city does not contain them yet.
5. Look at the before and after pictures, and take your own if the views miss the risky part. Do not ask for frame times, except where [performance](../../../docs/performance.md#when-to-time) does.
6. Merge with `gh pr merge N --merge`, or add `--auto` while checks are pending. `--auto` fails with "clean status" once checks are green, so drop it then. For a stack, merge the base, run `gh pr edit N --base main`, then merge the next.
7. Confirm that each pull request reports `MERGED` and that `git diff HEAD origin/main` is empty. If it is not, `main` differs from what you tested. Then settle each issue the pull request names: close it, or tick the box and write what is left. Merging a step without that leaves finished work on the list.

Merging updates the [beta](https://beta.ratikka.pages.dev). Players get the change with the next [release](../release/SKILL.md). Changes to `compiler/` stay invisible until a [new city](../city-bake/SKILL.md) is published. Say so when you report.

Never merge with a failing check, force-push `main`, or change `deploy/` as part of ordinary work.

## Mistakes that cannot come back

When a mistake happens twice, stop it in the code or a type. If that cannot work, add a check whose error names the fix, and prove that it fails on the old mistake. Remove a row when nothing can break its rule any more.

| Rule | What enforces it |
| --- | --- |
| A street in the shade of a cloud is almost black, with white dashes along its wires, as something reads the city before the light pass has taken the sun away | `tests/bounce.test.mts` asks the eye for a street before and after that pass, and the wire on Ultra for its mark in every sample of a point. |
| All wheel tracks in the snow appear at once half a second after a ride starts or the camera changes, as their map is drawn a little in each picture | `tests/roads.test.mts` wants the whole map in the first picture after a cut, and more than a second for marks that come later. |
| Something bright makes the whole picture flicker, which can set off a seizure | `tests/frost.test.mts` counts how often the arcs of a pantograph light the street in one second. More than three flashes over a quarter of the picture are too many. |
| Curtains near the camera stayed dark in the sun. Three writes the shadow lookup once, for the first material, and all others get the same one | `tests/gpu-shadow-pass.test.mts` draws a wall and then a curtain. In `src/render/shadows.ts` read `shadowPositionWorld`, which each material sets for itself, and never a setting of `builder.material` |
| Windows near the camera lost their frames and curtains, as their shader handed on 17 values and a graphics card takes 16 | `tests/tile-shaders.test.mts` counts the values in the shaders of windows, walls and ground on Ultra. The `naga` check does not count them. Pack numbers into one `vec3` or `vec4`, or work them out for the points of the shape |
| Ultra leaves out its own light, as a constant at the head of a file asked for the graphics step before it was set | `tests/tile-shaders.test.mts` builds the shaders of a wall, the ground, a leaf and the film on Ultra and on High and looks for the uniform of the traced light. Ask `initialLevel` inside the function that builds the material |
| Lamps jump along wet stone a few times a second, as the view that holds them is seldom drawn anew | `tests/street-views.test.mts` counts the pictures until the view ahead has its turn again. Judge light that moves in a film at 60 Hz, never in a still |
| Every window along the aisle turns dark brown by day, as a car without a cab counts as one with a driver | `tests/cab-glass.test.mts` asks each body of each vehicle for its cab. The fourth number of a new Three `Vector4` is one, so write all four |
| Four wheels and two lamps drive down the street without a car, because the body waits for its turn on a phone's graphics card and the small wheels do not | `tests/moving-cars.test.mts` drives one of each kind through the first 240 pictures while a street arrives and shaders take ten pictures, and compares what should be drawn with what was. |
| A shape on the graphics card waits for a list that no shader reads, and blinks while a street arrives | `tests/gpu-sending.test.mts` draws a shape whose shader leaves out a list, then keeps the stream busy |
| Nearby copies are ready where they stand | `tests/hold.test.mts` checks a bridge railing beside the camera and again from the origin of its shared shape. |
| The last panel of a bridge railing ends in mid-air | `tests/railings.test.mts` checks both ends of a gap and a single upright where two panels join. |
| The city check finds a signal or a sign on tracks that are clear in the game | `tests/world-check.test.mts` checks posts at three points on line 13 using the packed routes and signal heads. |
| A station cut leaves a spike or a sheer step beside a lower street | `tests/test_retaining.py` keeps a surveyed ridge and the shore. `tests/test_retaining_stage.py` checks the bank at a station wall, a fitted door and a path below a railway deck. |
| A reused railway bridge keeps the street below it open | `tests/test_rail_passages.py` checks the lower street, the high bank and the track bed beyond the span. `tests/test_retaining_stage.py` checks the last step onto the bridge under a higher road. |
| Fitting a wall pulls the seabed across a paved walk | `tests/test_relief.py` checks the shifted triangles beside the path and keeps the water side of the wall submerged. |
| Quay paths stay dry across tile edges | `tests/test_retaining_stage.py` checks both packed edges and leaves steps and a raised path alone. `tests/test_relief.py` keeps natural shores unchanged. |
| An earlier crossing replaces the tram check but leaves its later turn granted | `tests/crossing-order-protocol.test.mts` delays a driver between two tram decisions, then checks the moving tram’s path and the other driver’s progress. |
| Cars float over a dip in a long junction | `tests/region-traffic.test.mts` checks both the road through the dip and a lower street that the turn must stay above. |
| A long vehicle asks for the lane it already occupies while a car waits to enter it | The roundabout in `tests/crossing-order-protocol.test.mts` checks 144 layouts and insertion orders. Two mutations forget the starting lane or the queue past the last short block. |
| A driver looks only on the turn and queues on the rails behind a car already in the next lane | `tests/crossing-order-protocol.test.mts` checks both approaches with the exit occupied and clear |
| A detour leaves the old exit reserved or a later permit takes it back | `tests/crossing-order-protocol.test.mts` changes the turn before and after the permit, then checks the target and each claim |
| A missing entry script and a missing app import have different retry limits | `qa.missing_part` keeps each file unavailable through its last automatic retry, then checks manual recovery in Chromium and WebKit. |
| A phone picture check waits forever on the title screen | Use `qa.regional_rooms.open_stage` for a live city before choosing a journey. Run `qa.webgpu_drive --phone` and `qa.rock --mobile` to cover both phone and touch-only contexts. |
| A station landing can hide a bridge railing from walking checks | `tests/ring-ways.test.mts` checks the visible railing at the Malmin asematie lift as well as walking both ways. |
| Walkers can cut through a handrail at the last stair | `tests/station-access.test.mts` crosses both sides of the stairs at Pohjois-Haaga, takes both flights up and down and turns on each landing. |
| The glass around a lift can cover an open doorway | `tests/station-access.test.mts` looks both ways through each railway lift doorway for fixed panes at chest height. |
| The Senate Square caption stays above the bikes | `media/film/next/final.py check` renders the caption and checks that it fits in the top third of the picture. |
| Windows and shop fronts change their frames, curtains, glass or lamps as a tram comes near | `tests/test_painted_windows.py` compares what the wall paints with the measures in `scripts/models`. `tests/house-fronts.test.mts` checks bars, leaves and curtains of the paint, and that a shop comes and goes as a whole. |
| One kerb goes dark on a phone | `tests/roads.test.mts` checks that the tops on both sides face the lamps. A two-sided material can hide a reversed normal by day. |
| Reducing lamp glare turns daylight snow blue | On steps 2 and 5 compare snow with the white tram end at overcast noon and in low sun, then check pale coats, cars and banks under lamps at 17:00. Keep tyre tracks, the bridge joints and the illumination of dark paving on summer nights. |
| What a tram window mirrors after dark covers the street, or shows people as blocks | Compare `saloon-winter` and `saloon-night` in `qa.immersion` on phone and High. The street is the first thing to see, also at blue hour over snow. |
| Metal looks like a lamp at night | Compare `qa.immersion --view alloy=435.27,1.49,-479.08,436.66,11.24,-477.40@17,clear,winter` on phone and High. The front rim should show separate spokes without a white halo. Check tram grab rails, sills and running rails. |
| Road and rail reflections disappear in a rain check | Start a fresh trip in rain at dusk on phone and High and compare the long lamp reflections. Changing weather on a dry trip takes two minutes to soak the street. |
| Utility cuts stop before kerbs and changes of paving | In `qa.immersion`, compare `repair-kerb` and `repair-baana` on desktop and compact graphics. Keep the cut in the street and the stone and paths clear. |
| Both eastern services keep the island that owns entrance A at Kulosaari | `tests/metro-kulosaari-walk.test.mts` checks station identity and rail heights after joining the regional services. `qa.regional_selector --rooms` walks through the door in both directions. |
| Retaining walls keep the approach to a tunnel open at its surveyed grade | `tests/test_retaining_stage.py` checks the gap at Siniviiva, the packed ground and the wall beside the way. |
| A city bike shows its yellow panel from the first view of the rear rack | `tests/people.test.mts` checks that the rack and yellow panel draw together even while other materials load. |
| A cyclist can finish passing the bonnet when the driver has stopped for that rider | `tests/one-network.test.mts` checks the gap and both departures at an angled crossing. |
| A driver cannot leave the rails without a loaded exit and the tram might stop short of that driver | `tests/one-network.test.mts` checks the extra loading distance and a rider holding a car ahead of the stop point. |
| A driver midway through a wide junction must see a cyclist about to turn across the exit | `tests/one-network.test.mts` checks both clearance and braking after admission. |
| The body meets each wheel opening without gaps | `tests/parked-cars.test.mts` casts out from the tread on every body and checks that one surface meets each ray across the rim and hub. |
| Car door gaps bend like cracks | `tests/parked-cars.test.mts` follows each gap from sill to window and measures the shoulder against a straightedge. Look back at the front door over the wheel. |
| Parked cars and pavement signs stay grounded on a slope | `tests/parked-cars.test.mts` checks both wheel tracks and the open underside. `tests/street-signs.test.mts` probes the feet below the centre of a sloping site. Compare the kerb beside the tyres on dry paving and snow. |
| A longer bend after the tiles load must not speed up the cars | `tests/region-traffic.test.mts` checks the distance travelled at every tick after the paving changes. |
| A tunnel hides a car only from the surface | `tests/one-network.test.mts` follows its identity and position under the roof, as does `qa/cars_in_view.mts`. |
| People waiting for a tram must leave room for the car ahead of it | `tests/one-network.test.mts` loads a shared road after the queue forms and drives past it. |
| People on a crossing can pass a stopped bonnet and drivers must give them priority | `tests/walkers.test.mts` checks the path around the bonnet. `tests/one-network.test.mts` compares a crossing with a standing player. |
| A lost phone session keeps its last known loading step | `tests/phone-check.test.mts` checks the last live poll, a matching saved trace and an unrelated new session. |
| A phone test leaves the game before ending the session | `tests/phone-check.test.mts` checks the blank page, a failed navigation and closing a mismatched session without navigating it. |
| The road meets the surveyed tram bed without a sawtooth edge | `tests/test_rail_verges.py` checks both directions and keeps planted strips. `tests/test_area_bake.py` moves a boundary between unchanged centres and preserves later edits. |
| Lane lines follow a bridge crest even on preserved station ground | `tests/test_roads.py` checks the rise between two slabs. `tests/test_stage_region.py` refreshes only elevated records twice. |
| A ground triangle spans the walk between facing walls | `tests/test_retaining_stage.py` checks the walking height and both face normals. It leaves a single wall and an elevated path alone. |
| A path alongside a mapped wall keeps its level without cutting the wall short | `tests/test_retaining_stage.py` checks the length of the face and the way beside it |
| A covered cycle bridge crosses a cutting | `tests/test_road_decks.py` leaves indoor links, private paths, tunnels and paths on level ground alone. |
| A bridge over rail keeps a measured approach when the ground follows the cutting | `tests/test_road_decks.py` requires returns on both sides of the joint and rejects a crossing path. |
| A diagonal paved drop has one face across the tile edge, clear of the street and doors | `tests/test_retaining.py` checks the walking mesh, tapered ends, path and door openings, shared edges, traffic islands and incomplete banks |
| Station paving ends at a steep bank even on a tile with a fitted floor | `tests/test_retaining_stage.py` compares every field except the ground paint and checks a path across a mapped wall |
| A ramp beside a street of the same name stays below it | `tests/test_graded_streets.py` requires a mapped crossover before joining more widely spaced lanes |
| The airport taxi lanes share a level and a guard follows the drop beside them | `tests/test_graded_streets.py` leaves separate terraces apart. `tests/test_roads.py` keeps the guard over a tunnel and opens it at a footway. |
| A peak inside a way can survive a comparison with an older map | Run `python -m qa.way_surface CITY STREET_SCAN.json` on both packs. Inspect heights above 25 cm against the local profile and check the excluded decks and stairs in the client. |
| Furniture cutouts surrounded by a sand court must not expose grass and paving | `tests/test_paving.py` checks a terrace in the court and one beside it |
| A closed tunnel keeps its bank off the approach | `tests/test_under_decks.py` checks the driveway, closed end and ground beside it |
| A crack between two materials on a raised street can stop a walker | `tests/test_under_decks.py` fills an enclosed centimetre crack and preserves a wider opening. Walk from Itäkeskus A to tram 15 and back with `qa/metro_transfers.mjs` |
| A cycle path on overlapping tunnel roofs keeps one height at their join | `tests/test_under_decks.py` checks the path, infill and rim and leaves a level join alone |
| Keeping a path open must leave the tip of a cut bank off its edge | `tests/test_retaining_stage.py` compares a level path, a supported ledge, a narrow ridge, stairs and a tunnel mouth |
| A driveway cannot push a mound into the through road | `tests/test_ramps.py` compares a shared node, a separate crossing and protected ground |
| Paving beside a stair must follow the flight without cutting its landings | `tests/test_retaining_stage.py` leaves both ends and the path across the steps unchanged |
| Cutting a ridge on a through road can leave a step on a side road | `tests/test_ramps.py` checks both a high driveway that must stay level and a narrow cone that must go |
| Restoring an older bank can bring back a cone at a junction or stair | `tests/test_restore_ground.py` checks that the surface is fitted after restoration and the edge check sees the fitted heights |
| The inner edge of a wide lid folds across the nose and the resting mouth stretches into a smile | `tests/test_people_sculpt.py` checks the projected triangles and resting lip corners against the irises. Inspect each head in plain grey and with eyes using the clay studies in the graphics guide. |
| One frame of the old blink and wrist pose appears on a new mesh | `tests/people-sculpt.test.mts` compares the bones on the first frame after a load or distance change with the next frame at the same time. |
| The pupil shows through a closed eyelid | `tests/people-sculpt.test.mts` traces rays from both irises to the lids at the bottom of a blink and again when the eyes open. |
| A sideways glance hides one iris, and seated hands float above the knees | `tests/people-sculpt.test.mts` checks both irises against the whites at three angles and measures the gaps at the palms, seat and floor. |
| Fingertips poke through a pocket or a pocket takes a hand intended for a prop | `tests/people-sculpt.test.mts` checks the same jacket from eight sides with the hand free and with a hand pose requested. |
| The fringe of a scarf disappears as a passenger turns | `tests/people-sculpt.test.mts` checks that the packed fringe has no open edges below the hem. |
| Jeans break through the side of a coat when the legs swing apart | `tests/people-sculpt.test.mts` checks the lining and waistband from eight angles across four phases of a stride. |
| Close eyes look round and startled, and wide jaws flare below the cheeks | `tests/people.test.mts` checks the lids against the irises. Compare all ages on High with `python -m qa.lineup --graphics 4 --only 56,17,234,13,5,30,1,59,83,6,82,19,8,11,87,14,88,28,24,96,365,47,308,85 --season summer --rows 1 --gap 4 --from 2 --side .12 --fov 12 --size 2100x1400`. |
| Finer people for computers make phones draw more as well, and an iPhone loses its graphics | `tests/people.test.mts` holds the near body of a phone to the triangles and points of 3.8.0 |
| A lone half-metre peak in paving goes while a kerb or a terrace stays | `tests/test_retaining.py` compares a single high point with a kerb, a ridge, grass and the corner of a terrace |
| People who walk together rush to a new place, sink into the splits and spin round, or walk through a post | `tests/company.test.mts` limits the speed to the side, the turn, the drop of the hips and the distance to posts, at 15 and 60 Hz |
| A stair joining two bridge walks has no rail across the treads | `tests/test_bridge_stairs.py` checks the lower landing, a split upper slab, a reversed incline and an unrelated path nearby |
| The stair at Malmi climbs from beneath the bridge to a landing clear of trains | `tests/test_bridge_stairs.py` checks the direction, the continuous footway and a railing on each exposed side. `tests/test_over_tracks.py` lifts the landing with the last tread and keeps the foot fixed. |
| A preserved station tile keeps the approaches of its new bridges | `tests/test_stage_region.py` joins two facing decks and leaves a lower crossing, a doorway and a tram bed alone |
| A missing game file during deployment must leave the chosen trip intact and never reload a running game | `tests/boot-shell.test.mts` serves 404s for 30 simulated seconds. `tests/missing-part.test.mts` checks the retry limit, refused storage and a game starting during the wait. |
| Changing the reach of clear air or adding a CityView layer must exercise both render paths and the constructor-free tile fixtures. | The daylight contrast samples in tests/lighting.test.mts and the camera and streaming tests in tests/tiles.test.mts and tests/streaming.test.mts cover both. |
| A finished map can recover a missing bridge without replacing checked parking or leaving stale lamp heights | `tests/test_restore_ground.py` restores a missing deck with its railing twice and checks the lamp index after a ground change. |
| Horizontal façade trim clears the uphill pavement | `tests/street-signs.test.mts` casts a ray at the wall below the first window at Kolmas linja 19. It must hit the building before any trim. |
| Drawing takes its budget from the graphics step, including on a desktop set to low | `tests/graphics-levels.test.mts` checks device reads and builds the road paint at both compact and full steps |
| Something meant for Ultra is never on, or a low step on a computer gets the larger shapes, as a file asks for the graphics step while it loads and gets the recommended one | `src/main.ts` chooses the step before it fetches the game. `tests/graphics-step.test.mts` follows all files that come before that and lets none of them ask. |
| A tram waiting for its departure leaves time to cross. A player may set off early | `tests/one-network.test.mts` checks both at the same terminal. The tracks mutations remove the scheduled wait |
| A bus stays off tracks on a roundabout until it has an exit | `tests/one-network.test.mts` loads a local exit after the main road and checks that the bus waits before the track, then crosses |
| A street cut and a ramp can leave a narrow ridge at the foot of a path | `tests/test_ramps.py` checks both directions of the path, a separate level, protected ground and a crossing that must stay open |
| A bus fully ahead of a tram can leave a merge | `tests/one-network.test.mts` checks the same turn with a following tram and one already in the junction |
| Traffic follows the bridge across a split above a yard and moves evenly on tight turns | `tests/parked-lanes.test.mts` checks deck height and `tests/region-traffic.test.mts` checks the distance a bus covers on a bent turn |
| A road tunnel stays below the tram even when both approaches use the same street name and speed | `tests/one-network.test.mts` checks the tunnel in reverse, a stationary tram above it, both portals and the unrelated road number. |
| Passing drivers leave a metre beside a moving bicycle and half a metre beside a stopped one | `tests/one-network.test.mts` checks both sides of each limit for cars and buses at 15 and 60 Hz. `tests/courtesy.test.mts` checks the rider clears a queue. |
| A bus must not plan a second lap of a roundabout over the rails | `tests/one-network.test.mts` checks a ring with four short arcs. The traffic suite rides 5-0 at noon past the queue at clock 44019. |
| A fork reports the driver still leaving the approach | `tests/crossing-order-protocol.test.mts` checks the driver and lane in both insertion orders and both directions through the fork. |
| Two drivers must agree who goes first even at different stop lines | `tests/crossing-order-protocol.test.mts` checks both orders and 144 pairs of gaps, including ties within a centimetre. |
| A full exit cannot send a driver back into the queue that needs their lane | The same test follows both cars off the crossing in 384 starting positions and speeds plus 24 approaches with a tram. |
| A follower reserves an ordinary turn after the leader loses the exit | `tests/crossing-order-protocol.test.mts` takes the exit away in 64 starts without rails. A follower still able to stop gives up the turn. |
| A follower cannot keep the turn the driver ahead needs after losing an exit | `tests/crossing-order-protocol.test.mts` unloads the first driver's exit after both get permission and checks both cars clear the tracks. |
| A stopped driver denied the exit cannot hold up its owner at the merge | `tests/crossing-order-protocol.test.mts` checks 1,440 starts near the ends of two or three lanes. Both cars must clear without touching or standing together for 20 s. |
| A driver who reserved a crossing has the same priority at the merge | `tests/one-network.test.mts` checks that the two drivers clear without contact at 15 and 60 Hz. The evening 6-0 reaches the queue at clock 60823. |
| Cars leave shared track by a loaded exit and take a gap offered to their queue | `tests/one-network.test.mts` checks both shared and crossing tracks. The evening rides cover 13-0 at clock 59732 and 3-1 near 3-0 at 61659. |
| The head of a queue clears the crossing for the tram trapped behind it | `tests/one-network.test.mts` checks a moving tram, a gap and an unrelated queue. The departures suite replays the fourth noon 9-1 at clock 45933 and third 9-0 at 46817. |
| A vehicle needs room to leave the rails when its exit has yet to load | `tests/one-network.test.mts` brings a road into range after the driver stops and checks both sides of the crossing. The departures suite traces every hold over a minute through the queue. |
| A platform junction must leave unrelated driver identities alone | `tests/one-network.test.mts` compares the original road indices with and without a short street beside a platform. |
| A queue only discourages drivers heading towards it | `tests/region-traffic.test.mts` blocks three parallel roads and compares every car passing on a fourth after the starting traffic is gone |
| Local traffic keeps moving between departure waves without filling the tracks | `tests/region-traffic.test.mts` counts ten-second gaps and `tests/one-network.test.mts` compares side streets with shared tracks and bus lanes |
| A traffic survey must find ground tiles by their numeric coordinates | `compiler/sources/traffic/city.mts` keeps both cell indices, and `tests/test_city_release_v3.py` rejects a package with missing or empty cycle circuits |
| Only the start button begins night work or an errand | `qa/menu.py` selects each job with the city held back, checks the start button and returns to the original direction. |
| A new phone scene waits for the GPU before warming sun shadows, one layer per picture | `tests/gpu-shadow-pass.test.mts` holds the queue open across a scene change, counts casters and checks the full map returns |
| The phone menu opens without the city and the trip planner waits for Start before building streets | `qa/menu.py` intercepts the app, timetable and facades at each boundary. |
| The phone title keeps What’s new, Controls, Credits and sound directly below the tram | `qa/menu.py` opens a saved journey in the title shell at 320 × 568 and in short landscape, checks logo clearance and requires 44 px targets. |
| A split client commit includes the exports its imports use | When other client edits remain, compile the committed source in isolation before pushing. Run `tsc --noEmit` on an archive of `HEAD` with the project dependencies available. |
| Each WebGPU stage leaves one of sixteen sampled textures free | `qa/page/graphics.ts` counts the bindings across every pipeline layout. `qa.browser` fails at 16. Include the live High title and detailed ground with shadows, lamps and station cuts. |
| Compact mirrors leave out trees and distant blocks | `tests/rainlight.test.mts` checks the objects submitted on a mirror refresh at both compact and Ultra settings. |
| Plaster keeps its scanned grain without black pits | The facade shader limits recess shading to brick and stone. Compare the blank wall in `street-noon` and the windows in `cab-corner-back` at phone width. |
| A city can bring a new file without a release of the route first | `functions/city/[[path]].js` lists no names under a revision. `tests/city-release.test.mts` asks for a made-up one |
| The files of a city are named only in `scripts/city_release_v3.py` | The client and `package_site.py` read the inventory. An unlisted file fails the packaging |
| Restoring ground keeps an identical wall in one piece with its original ID | `tests/test_restore_ground.py` crosses the circle with a matching wall |
| A new pinned city brings its reviewers and baselines in the same pull request | `python3 -m qa.check_city`, in CI |
| Every test file runs in CI | CI names no test files, and lists the skipped tests in its summary |
| A step that changes the triangles of a house also changes its `cuts`, which name them by number | `qa.street_scan` lists every house with a `wall not drawn`. The published city has none |
| No pass writes the ground without a name and a rank | `Ground.put` in `compiler/height_owners.py` is the only way to write, and it stops the bake outside `land.writing`. `tests/test_ground_book.py` finds code that changes a finished tile by itself |
| A picture tool cannot save an empty picture | `save` in `qa/pictures.py` refuses one and names the fix. New tools save with it |
| A test that needs a city runs in City checks | `qa/city_skips.mts` fails when a file skips more tests than `tests/city-skips.txt` allows. The list may only shrink |
| Screens and shared signs of a Metro station hang from what is drawn above them | `tests/metro-hangers.test.mts` measures the gap above every rod at all 30 stations. Screens find their ceiling themselves |
| Footways over buried structures keep their paving and real roofs keep their felt | `tests/roof.test.mts` checks both heights. Compare the paving in front of KATTOHAIKARA and the base of the Hobby Point wall, on phone and High. |
| A stone arcade can appear in shop reflections without reading the image being drawn | `tests/gpu-steady-bundles.test.mts` renders its panes and checks that they never sample the shop mirror |
| Windows reflect the street across them as the camera moves | `tests/openings.test.mts` checks the same wall planes on phones and High. `tests/street-sky.test.mts` checks that walls, trees and lamps stay put when the map recentres. |
| Windows and the rooms behind them take the size of a bay from the table, never from neighbouring pixels | `facade.ts` keeps the size from the pixels inside the branch for walls without windows. `tests/openings.test.mts` checks the table for every wall |
| Long and short trains on the same platform edge show one track number | `tests/train-berths.test.mts` checks two stopping points, a neighbouring track and the opposite face. `tests/live-trains.test.mts` keeps the live assignment. |
| The red and white strip of a Metro station and the name panels on it look like one band | Both take `bandRed` and `bandWhite` from `platforms/symbols.ts` at full light. `tests/sign-bands.test.mts` compares colour, light and height at every station that has both |
| What stops people at a commuter train station is what the station draws | Draw with `m.solid`, which also stops people. `python3 qa/check_collision.py`, in CI, rejects hand-written platform collision checks without exceptions |
| A rail ends short on a winding stair or narrows the walk from a lift | `tests/coast-stations.test.mts` checks both ends of all 14 flights at Kera and the usable width beyond Mäkkylä’s upper lift door. `tests/station-access.test.mts` checks the turns. |
| A vertical post registers as a slab in the paving | `tests/station-grass.test.mts` checks the top cap of an upright and the upper surface along a slab. |
| Walkers keep clear of the Kera lift posts and Pasila's stair and ramp walls, lockers and columns | `tests/station-access.test.mts` tries to walk through the fittings and checks the clear way beside them. |
| Glass railings stop walkers and leave the way onto a landing open | `tests/coast-stations.test.mts` checks both sides of a stair opening, the way through it and the path below. |
| The steel frames of covered coast line stairs stop walkers and leave room between the legs | `tests/station-access.test.mts` checks the uprights and the passages under the steps at Leppävaara and Pitäjänmäki. |
| Main line stair and ramp walls, shelter rails and posts stop walkers while the landings stay open | `tests/ring-ways.test.mts` walks across the sides and past their ends at Tikkurila, Puistola, Hiekkaharju and Tapanila. |
| A Metro room keeps its doors where the release list has them, or the game leaves the room out | `tests/metro-central-railway-frontage.test.mts` compares point, direction and width of every door of Asematunneli |
| The eight Compass sign rods meet the mesh or beam without piercing it | `tests/metro-hangers.test.mts` checks both qualities to within a millimetre |
| Shops under the Compass gallery leave the aisle open to the wall | `tests/metro-central-kompass-finish.test.mts` walks the former shop footprint and looks through the doors and windows on both sides |
| Stairs arrive on the level that the plan shows. A step on a plan is never left out as flat floor | `tests/metro-central-asematunneli-east.test.mts` walks J, K and L to the higher floor and over the steps |
| A measured average never makes a tower lower than both its top and its storeys | `whole_roof` in `compiler/building_heights.py` chooses. `tests/test_building_heights.py` holds towers above and below their storeys |
| Snow stays between the wheels and under elevated roads | `tests/roads.test.mts` checks both tyre paths, lane centres and a deck after its tile loads |
| Clear summer skies keep a pale lower half and a deeper blue above | `tests/lighting.test.mts` checks the balance of red and blue in both bands and the gradient towards the horizon |
| A portico keeps light stone on every face in the sun | `tests/landmark-depth.test.mts` checks the material at the shared corners of the cathedral walls. Only the indirect light falls off inside |
| Passengers leave the Metro seat camera clear even at rush hour | `tests/metro-passengers.test.mts` checks the occupied rows on both sides of each stock. |
| Rendering accepts the regional relief without importing the town loader, even for types | `python3 qa/check_layers.py` and `tests/test_layers.py` check imports before merging. |
| People looked cross and cyclists lost their close faces | The lip landmarks in `tests/people-sculpt.test.mts` check the resting corners against the centre. Children, cyclists and drivers must retain moving lids and fingers. |
| Vehicle models must not import people or silently lose their passengers | `python3 qa/check_layers.py` checks the import direction. `tests/tram-windows.test.mts` loads the scene and checks both poses in every profile column. |
| A cab check shows the same commuter train under four names | Use R for Sm2, Sm4 and Sm7 and I for Sm5. Assert the session stock before taking each picture. `tests/commuter-types.test.mts` checks the choices by line. |
| The cab seat hides the footrest or a raised floor covers the mat | `tests/tram.test.mts` checks the space for both boots in the two Artics, whose cab floors differ by ten centimetres. |
| Hidden end caps of stacked cab fittings coincide | Run `tests/overlaps.test.mts` as well as `tests/flush.test.mts` on Valmet geometry. |
| The cab floor shines white below the old tram desk | `tests/valmet.test.mts` checks the floor finish on both sides of the mat. Compare the footwell with the instruments at night. |
| Valmet desk, polished shelf and reflected light stay separated | `tests/flush.test.mts` checks the whole Valmet mesh for overlapping colours. Run it with the cab tests. |
| No clipped bracket at the desktop windscreen edge | `tests/tram.test.mts` checks the shift card disappears when cropped and returns in full view. `tests/flush.test.mts` checks print clearance. |
| The desk leaves room for the street in portrait | `tests/lens.test.mts` checks the cab framing and return to landscape. Compare noon, rain and midnight with the same tram and camera at phone width. |
| No seat backs in the windscreen of a passing tram | `tests/tram-windows.test.mts` checks separate glass codes for the cab and the saloon on all three light models. Look at a passing car from the front quarter |
| Door arrows and step edges do not fight the paint beneath them | Run the three modern trams in `tests/flush.test.mts` and check the Valmet jambs with `qa/overlaps.mts` after changing their profiles. |
| A left-hand platform goes dark under lamps or the warning strip turns yellow | `tests/contact-network.test.mts` checks the top normals and pale paving on both sides. Check the ribs close up and along the full platform on a phone. |
| Sun patches stop at the window frame of each tram | `tests/tram-windows.test.mts` checks the sill, lintel and posts. Look down the aisle as well as out of a window when comparing the floor |
| A recessed doorway needs support without a bare triangle across the pavement | `tests/metro-university-east.test.mts` checks the floor below the street across its width, the grille above it and the walk both ways. |
| A stone belt must leave the shop name visible | `tests/street-signs.test.mts` checks the trim against the lettering next to Kultamuru on Kaisaniemenkatu. Check line 12 at noon and in rain |
| At night the lamps outshine their reflections | `tests/tram-windows.test.mts` checks both directions and `tests/lamplight.test.mts` checks tail lights. In `square-night` the two headlights must stay brighter than the separate streaks on the stones |
| Tram cross-wires end on a wall or a support | `tests/test_wire_anchors.py` checks the first wall, traffic turns and bridge heights. `tests/contact-network.test.mts` checks the mesh ends. Look across Railway Square in `square-noon` and down a narrow street |
| A turning car can point across a straight cycle path | `tests/traffic-rejoin.test.mts` checks the rider stops until the car clears |
| A driver cannot enter a crossing before its exit loads | `tests/one-network.test.mts` checks that the car waits outside, then clears the tracks |
| Drivers must keep using the middle lane where a main road widens | `tests/region-traffic.test.mts` follows cars from both approach lanes into three lanes |
| Station paint must not cover the floor with unlit rectangles | `tests/station-lights.test.mts` checks the Pasila print material. Check the bicycle lane, maps and track numbers in daylight and rain on phone and High |
| A free camera leaving a commuter cab must see the outside of the train | `tests/commuter-types.test.mts` takes the eye through the side of the car and checks the shell becomes visible |
| Looking down through a bin or bollard shows the pavement | `tests/street.test.mts` checks the tops on steps 2 and 5 and the opening under the rain cap. `tests/pysakki.test.mts` checks the feet of both kinds of shelter. |
| Street detail arrives without screen dots | `tests/streaming.test.mts` checks both directions over a solid street and a late shader. Check the bins from line 12 and a bicycle on foot during the change |
| A missing poster leaves the other prints in place | `tests/adverts.test.mts` returns a 404 for the middle poster on a phone sheet and checks both neighbours and their disposal. |
| A spoken reply leaves time to read a driving instruction | `tests/metro-hud-owner.test.mts` shows a reply during a notice and checks that the two messages expire independently. |
| A station may close between two poster draws | `tests/adverts.test.mts` disposes a paused poster sheet and resumes the painter. No closed bitmap may reach the canvas |
| The red and white Metro strip continues through name boards without a brightness step | Compare the near end of the right-hand strip at Rautatientori and Espoonlahti on phone and High. Keep the fascia in the same full-light inks as the signs |
| A ceiling below the tracks blocks outdoor sunlight | Compare both walls of the Pasila cycle underpass at noon and in rain. Both sides must receive the ceiling lights |
| The glowing mast head and its pool must coincide at Helsinki Central | `tests/yard.test.mts` checks the lamp positions in the rotated yard. Look along platforms 1 and 3–4 after dark |
| Both hangers of a departure display meet a sloping roof | `tests/platform-fittings.test.mts` checks the drawn rods separately against the roof at each end |
| A traffic survey must find ground tiles by their numeric coordinates | `compiler/sources/traffic/city.mts` keeps both cell indices, and `tests/test_city_release_v3.py` rejects a package with missing or empty cycle circuits |
| A turn or lens change can leave streaks even if the camera stays put | `tests/lighting.test.mts` checks the first frame after each cut, a standstill and 40 km/h at 15 and 60 Hz |
| A later bank must not fill a Metro tunnel mouth | Run `tests/metro-branch-clearance.test.mts` on the finished stage with the city linked. It checks the full train width at all 28 mouths, including M1 near Vuosaari branch metre 2997 |
| A shop entrance sits in the windows under the canopy | `tests/metro-central-sokos.test.mts` checks the glazed leaves, canopy on both sides, stairs and lift. Look back at E from the Lasipalatsi pavement after dark |
| Keep the five stone seats in each airport platform group | `tests/aviapolis-shaft.test.mts` checks the solid sides, bevelled tops and walking clearance against the layout in [the Aviapolis photograph](https://commons.wikimedia.org/wiki/File:Aviapolis_railway_station_1.jpg) |
| A measured bridge still meets a side ramp and has a driveable approach | `tests/test_bridge_scan.py` joins three clipped decks at a bank. `tests/test_road_decks.py` measures each metre of both approaches as the deck rises and falls |
| A second cab accessory also uses a draw callback | `tests/driver-screens.test.mts` checks the two driver displays by name and verifies they upload only when seen |
| A surface walk has no train route index | Run the station clock walk in `tests/metro-central-street-runtime.test.mts`. Read the route list only when separating scheduled traffic. |
| Distant ground can reach a station before its furniture is ready | `tests/station-ground.test.mts` checks the same openings from a partial survey and a complete station, including the airport’s painted granite. |
| Timing a railway station must leave its builder arguments alone | Run the rail hook in `qa/station_hitch.py` on the compiled station. The timed call must still have the same arguments in the same order, including the sky. |
| A restored building changes shape at a distance | `tests/test_restore_ground.py` checks the same mesh and cuts in the tile and both skyline formats, and rejects mismatched sources. |
| A shelf fitted at the end of a wall can leave a new spike on the ramp | The wall-end test in `tests/test_retaining.py` keeps the slope, and the street scan checks the nearby ways for new spikes. |
| A bridge approach leaves a ridge on the street beside it | `tests/test_retaining_stage.py` checks that the bank carries its own street and the lower road stays clear. |
| Paving sticks through a wall below a bridge, or a wall fit breaks the landing | The bridge and railway cases in `tests/test_retaining_stage.py` keep both deck heights, the landing of a station bridge and the clearance at the shifted edge of the track. Compare the ways at both ends of the bridge. |
| A retaining wall can bend a stair across its own path even when every height is unchanged | The diagonal flight in `tests/test_retaining_stage.py` checks the sideways shifts between two mapped walls, including both landings. |
| Streets on rails cannot run from the area manifest alone | The first map job fetches `--ways`. `tests/test_map_checks.py` checks that this supplies the OSM file without downloading the survey. |
| Open water stays blue-grey and reflects the sky | Compare `sea-above` and `sea-evening` in `qa.immersion` against the previous build. Check the bridge for a repeating grid and the bay for cloud reflections. |
| A reflection must not appear at a district boundary | `tests/land.test.mts` checks water in front of and behind the camera, a newly loaded shore, distance, a hill and a camera cut. |
| Emptying a builder's list with `length=0` keeps its room in Safari | Give its owner a new list, or empty a shared one with `spend` from `src/render/panels.ts`. `tests/spend.test.mjs` runs it in Safari's script engine on a Mac. |
| A new three.js makes every list on the page slow in Safari | `scripts/vendor.mts` stops when it no longer finds the numbered getters it moves, and `tests/fast-lists.test.mjs` loads our copy in Safari's script engine on a Mac. |
| A footbridge sinks into the pavement at its lower end | `tests/coast-stations.test.mts` checks the street height beyond ramps as well as stairs. `qa.coast_walk` checks for ground across the width of the floor. |
| A closed service bridge ends in mid-air at a station | `tests/test_bridge_stairs.py` checks both ends against nearby tracks. `tests/railings.test.mts` checks the roof and foot, the locked deck and an ordinary open bridge. |
| A path grazing a tunnel wall opens a doorway into a bank | `tests/test_jokeri_exits.py` checks a path ending at the lining, a glancing crossing, a turn into a stair and a stair along the wall. |
| Paving covers the stairs although the walk succeeds | `tests/ring-ways.test.mts` checks the fitted ground across both Huopalahti flights and between them. The station ground test checks for gaps at the top and retaining edges inside the turn. |
| The tram stop wall stripe dips with the ceiling, and the platform covers the last steps | `tests/jokeri-sites.test.mts` checks the stripe under a change in roof height. `tests/ring-ways.test.mts` walks both central stairs and the two approaches to the street at Huopalahti in both directions. |
| A short climb at a station exit is too steep for a ramp | `tests/coast-stations.test.mts` checks the grade of each ramp. Walk the west stairs and cycle path both ways at 15 and 60 Hz with `tests/ring-ways.test.mts` and the client. |
| The Metro check puts a tunnel wall across the other branch at Itäkeskus | `tests/world-check.test.mts` checks the same train space on both branches against the cab at the fork. |
| A short return disappears at a corner or leaves a tooth in the pavement | `tests/test_retaining.py` checks both directions, missing survey data, an ordinary wall and new peaks and dips. Walk both sides and both approaches to any stair beside the wall. |
| A tram bed fills in a grass track, a lamp pierces a shelter or a quay shows through the walk | `tests/test_railcross.py` keeps the photographed grass clear of crossings. `tests/test_streetlamps.py` checks both platform sides and `tests/test_relief.py` follows a sloping cap over the last dry vertex. |
| A path buffer leaves paving sticking through a retaining wall | `qa.map_checks first` rejects new rises over 40 cm on the low face with `qa.wall_feet`. Compare the shifted triangles, even where no height changed. |
| A bridge leaves a spike of grass or cycle paving beside the lower path | `tests/test_retaining_stage.py` compares the packed wall ends, the last interior row, the ramp and a gentle bank. Check that the old wall records survive and the new face leaves both levels open. |
| A dotted strip of ballast survives along a grass bed | `test_measured_track_pair_stops_at_paving_platforms_and_bridge_decks` checks the half-texel margin and the actual edge of a platform polygon. Compare lawn scraps on the surrounding tiles. |
| Concrete sticks through the cycle path at a bridge end | `tests/mesh.test.mts` checks both ends of a rising bridge with a lower path. Look along the cycle path at Palosaari from both sides of the joint. |
| A bridge to a door misses the pavement or fences it off | `tests/test_road_decks.py` checks both directions, the opening across the pavement, stairs and the room under the slab. Walk the bridge, the pavement and the lower footway both ways. |
| A mapped road across a cliff raises the ground by several storeys | `tests/test_graded_streets.py` compares a cliff with an ordinary steep street and checks that every unsupported height is listed before any write. |
| A hillside buries windows or the only usable door | `tests/openings.test.mts` checks a rising street above a courtyard, an unchanged level wall and a landing wide enough for a single door. Compare usable thresholds by bay in the packed city. |
| A balcony test expects rails across doors buried in a hillside | `tests/balconies.test.mts` checks the same ground height for the doors and their rails, with a second case where the ground covers every opening. |
| A wall stretches paving across the drop or carries a rail above nearly level ground | `tests/test_retaining.py` checks the area on each side and the height held at the face. `tests/tiles.test.mts` compares the walk with the rendered cut at all three detail levels. The street scan draws the replacement faces too. |
| A tree on a sett separator vanishes because the cell centre is on a cycleway | `tests/test_city_quality_surfaces.py` checks the surveyed trunk before rounding, both texture resolutions, the 30 cm margin and a generated tree at the same verge. |
| Dark expansion joints cross stone tram beds like sleepers | `tests/roads.test.mts` compares the same rail section on stone, cast paving and grass. |
| A stop picture has windows without walls or loses the National Museum | `qa/line_sweep.py` prepares the chosen camera and waits for nearby tiles, landmarks and two complete frames before saving. Check Merihaka and Kansallismuseo from the side window. |
| A forest path falls from 101 m to 1 m | `tests/test_graded_streets.py` checks separate sums at adjacent points and stops the bake when neither survey supports a deep cut. |
| A cycle bridge crests over a stop because the ground survey picked up the deck | `tests/test_graded_streets.py` checks the floor between the paths, the scan fit over the whole bridge and the change of grade at every joint. |
| A street scan drops a blocked underpass where no camera fits | The street scan tests check lost headroom beside an existing step and an open path. |
| A path turns under a bridge and climbs onto the deck at a lower street | `tests/test_graded_streets.py` checks the turn and the lower road, and preserves a path without a shared junction. |
| A bridge crests over a bridleway and a narrow trail below it climbs the bank | `tests/test_graded_streets.py` checks the crossing and the corners of the cells along the trail. Walk and ride the trail in both directions after packing. |
| A straight slab cuts through its measured crest, a fork opens at rounding, or a ramp lifts the road beside it | `tests/test_bridge_scan.py` checks full and partial scans. `tests/test_road_decks.py` checks the surface, railings, shared vertex and lower street. Walk the packed fork in both directions. |
| A bridge railing stops halfway to the bank | `tests/test_road_decks.py` checks a side link on single and divided decks. Walk through the opening and check the rest of the edge in both directions. |
| A bridge approach blocks a cycleway or loses its own landing | `tests/test_graded_streets.py` and `tests/test_road_decks.py` keep the lower path open. `tests/test_over_tracks.py`, `tests/test_under_decks.py` and `tests/test_retaining_stage.py` check a ramp on a rising bank, the space below it and the road up to a bridge over a cutting |
| Bins return but all covers, gullies and cabinets disappear | `tests/test_kerbside.py` stops a bake with an incomplete register before terrain work and checks all three counts, including zero. |
| A mapped door leads into an uncut second wall or a closed garage | `tests/metro-espoonlahti-access.test.mts` walks E past the inner door and `tests/metro-urheilupuisto.test.mts` crosses C from the packed path in both directions. Check both rates with `qa/metro_west_regional.py`. |
| A new cab loses parts of a desk, gives several types the same desk, or takes street away from the picture | `tests/desks.test.mts` lists the parts of every desk. `tests/sight.test.mts` has the least share of street for a wide picture and a phone held either way. |
| The sun shines through the roof or the wall of the vehicle you sit in | `tests/tram-windows.test.mts` follows the sun through every window of each tram, train and Metro type, and checks the glass there and the walls above and below. A new vehicle calls `letIn` with its panes. |
| Test pictures lack bike stands, lane lines or a phone's sun shadows because they were taken while the street was still fading in | `qa/immersion.py` and `qa/people.py` draw until `city.changingStreets` is false, and on a phone until the sun casts its shadow. |
| The neck cut through the collar and winter boots appeared in summer | The close passenger tests check three head turns in three coats, then check the soles and bare feet of passengers in sandals and low shoes. |
| A change of season also changed the face or height of a nearby passenger | The passenger mesh test compares the head vertices, height and limb proportions of the same people in all four seasons, seated and standing. |
| Everyone pursed the same small mouth | The packed passenger test measures the width and height of the lip loops independently and compares the corners at rest. |
| A planted shoe sinks through the tram doorway or floats above the platform | The packed passenger tests board and leave over a 16 cm change of floor at 15 and 60 Hz. The attention tests let a phone reader look back down after the tram stops. |
| Hair poked through the vents when the helmet sat lower | The helmet test in `tests/people-sculpt.test.mts` checks the rim at the brow and looks down through the vents on three riders. |
| Whole rows of seated riders stared into their laps | The aisle tests count readers and sleepers among occupied seats. The pose tests check the head angle, the phone in the hand and the eyelids of a sleeper. |
| A passer-by looking up leaned back on bent knees | At 15 and 60 Hz, check the last swing of the foot before the chest tilts, both knee angles and the pelvis over the ankles in `tests/people-sculpt.test.mts`. |
| A passenger watching one point could stand frozen | Sample the head over two seconds in `tests/people-sculpt.test.mts`, including a wait between blinks. |
| A jump back to an earlier time opened umbrellas on a dry street | The rain test in `tests/people.test.mts` repeats the jump in both dry and wet weather. |
| Random spray counts made the wheel test fail intermittently | The spray test in `tests/wake.test.mts` uses a seeded sequence, restored at the end of the test. |
| A glove stopped short of the scarf | The scarf test in `tests/people-sculpt.test.mts` checks the distance from the posed fingertips to the folds at three points in the lift. |
| A passenger’s arm showed through the side of a full tram | The saloon clearance test in `tests/people-sculpt.test.mts` checks the posed mesh against each stock’s lining at the seats, doors and wheelchair bays. Look along the outside of an X34 at the first left window as a tall passenger leans into the turn. |
| The first loose locks looked like feathers on a pointed crown | Compare the two summer school cuts from two metres and from behind against the sky. The crown shares the scalp normals. The brow test in `tests/people-sculpt.test.mts` checks that the tips thin out at different heights and stay in the same places when rebuilt. |
| A light strip showed below winter coats, and cotton creases shone like wire | Compare the hems of winter passengers 25, 65, 144 and 291 and the summer waists of 52 and 57 on Ultra. Check the solid sweep under the loose hair ends and the underside of the school straps in `tests/people-sculpt.test.mts`. |
| Shirts and coats had the same stiff folds | Check seated and standing figures and a shoulder bag in both seasons. Measure the folds above the jeans in `tests/people-sculpt.test.mts` and keep the winter waistband covered through a stride. |
| The schoolchildren had the deep eye sockets of adults | See both schoolchildren in shade and in the sun, from the street and at two metres. Check their socket depth and cheek profile in `tests/test_people_sculpt.py` and trace both blinks in `tests/people-sculpt.test.mts`. |
| The close faces stared, and a deeper lid let the top of the iris through a blink | Compare one face from the front and both sides in sun and under a lamp. The blink tests in `tests/people-sculpt.test.mts` trace rays from the pupils and the edges of the irises at four ages. Check the cheeks of 144 in shade as well. |
| A tram left a bruise on a cheek in shade | Look at the same face beside a tram and between two trams, then at the road under a tyre. In `tests/bodies.test.mts` the painted sides return light without lifting the shade at ground level. |
| A headscarf or raised hood changed the whole face or showed the street through the opening | See the wearer from the front and both sides in clear weather and rain. In `tests/people-sculpt.test.mts`, rays must reach the nose, meet cloth over both ears and the crown, and hit the lining past the cheek with backface culling on. The rim must rise to the middle of the forehead. Check the nape for a collar showing through the scarf. |
| The final daylight pass drew the triangles back onto smooth faces | Turn the same head towards the sun and inspect it from both sides at two metres. Check the shade beneath shoes and tyres at the kerb. The sunlight tests in `tests/film.test.mts` cover curves, silhouettes and the turn into shade. |
| The ears passed a two-sided ray test but vanished in the game | Check signed volume in `tests/test_people_sculpt.py` and cast rays at both packed ears with back faces culled, just as the renderer does. |
| A child’s short hair left a sharp zigzag at the temple, with no ear visible, and the far strap hung in front of the jumper | Compare the profiles of 108 and 144 with a short-haired adult. The ear and strap tests in `tests/people-sculpt.test.mts` cast rays at both ears and the chest and check the nape and head height. |
| Young children had a dark line beneath the nose and put their hands through their coats | Check children 108 and 144 walking to school in summer at two metres. The school tests in `tests/people-sculpt.test.mts` cover hand clearance, nose projection, eye placement and eyelid closure. |
| Light skin went white in sun and beside the open doors | Compare the same faces in sun, shade and at night on High and Ultra, including the view down the aisle at an open door. |
| The neck above a collar shone like a frill and lamplight cut a dark wedge under the nose | The lamp and neck tests in `tests/people-shade.test.mts` cover the transition under a lamp and the surface and normals inside a collar. Compare the same twelve people at 23:48 on High and Ultra. |
| The skin beside the nose looked bruised in shade | The hand and cheek test in `tests/people-sculpt.test.mts` checks the same passenger at the cheek, nose fold and jaw. Compare 52 and 170 with bare hands at two metres on a winter afternoon. |
| A grey-haired passenger looked young when the painted shadows faded | The profile test in `tests/people-sculpt.test.mts` ages one head with the same hair and measures the lid, nose, lips, cheek and earlobe. Compare the same person in sun and in winter shade. |
| The blue sky left a grey sheen over dark skin | The hue and saturation test in `tests/people-shade.test.mts` takes all twelve tones through the film curve in sun, shade and lamplight. Compare the same people on High and Ultra. |
| The shoulder strap stopped above the bag and school straps curled up at the waist | The packed bag test casts rays from each fastening through the bag at three points in a stride. Check the strap from under the arm to the pack on Ultra. |
| Lips looked painted on dark skin and blush turned orange | Compare the lip and cheek pigment with the person’s own skin in the packed head test. |
| A cyclist’s bare elbow folded into a dark patch | The handlebar pose in `tests/people-sculpt.test.mts` checks the angle between neighbouring triangles on both elbows. |
| Skin showed through a sandal strap and the toes ran together | The sandals test in `tests/people-sculpt.test.mts` checks the top surface across both straps over the toes and counts five separate tips on each foot. |
| Loose hair stood away from the temple like a curtain and the fringe stuck out over the brow | The profile test in `tests/people-sculpt.test.mts` casts a ray through the hair to the forehead. Check the lining at 45 degrees on both light and dark hair. |
| Short hair ended in a wedge behind the ear and the smile stopped at the lips | In `tests/people-sculpt.test.mts`, check the depth of the cut from nape to crown and the width of the smile as both cheeks rise. Compare a neutral face and a smile from the front, at 45 degrees and in profile under the sky and in a carriage. |
| Fingers came through the screen of a phone | In `tests/people-sculpt.test.mts`, follow the grip through a scroll, seated and standing. Check the fingers against the case and the thumb against the glass in the phone’s frame. |
| Readers hunched over a phone under the chin, and a bare wrist split at the bag strap | In `tests/people-sculpt.test.mts`, keep the display centre 30–35 cm from the eyes with the torso upright. Check that the bare forearm shares all eight wrist edges with the palm. |
| Backpack straps looked cut off at chest height, young passengers had silver hair and shadows under older eyes looked purple | In `tests/people-sculpt.test.mts`, follow both ends through a stride and check the slope and taper below the chest. Compare the lower lids to the forehead and the share of grey hair across ages. Look at the same four backpacks in sun from the front and side and at the same passengers in the aisle. |
| An upper arm pokes through the sleeve when the hands go behind the back | `tests/people-sculpt.test.mts` checks that all 18 points on each short hem share positions and bone weights with the arm. |
| A short sleeve inflated at the hem and long hair stood out in front of the chest | In `tests/people-sculpt.test.mts`, measure the sleeve in the frame of the upper arm on five builds and check how far a long lock reaches below the collar. |
| Light from the sky erased the folds of a face | In `tests/people-shade.test.mts`, a darker plane of the same cheek must stay darker under bright sky. Check the same faces with the sun behind them, at noon and in low sun. |
| The sky correction darkened silver beards and brows, and short hair made a round shelf behind the ears | In `tests/people-sculpt.test.mts`, keep the base pigment constant across the beard edge, mark the brow and beard separately and measure the taper below the brow in 20 mm bands. Compare the same five passengers and the child in sunlight and open shade with identical clothes. In `tests/people-shade.test.mts`, light through thin skin must warm the upper lip without dimming a silver beard. |
| The beard ended in a painted line and the same expression held through a cold gust | The beard and smile tests in `tests/people-sculpt.test.mts` check the fall of the tufts, stubble at the edge and the motion of the lids and mouth relative to the chin. |
| A pale brow disappeared in sunlight and the cheeks were darker than the neck | The pale child test in `tests/people-sculpt.test.mts` checks continuous coverage on both sides. The bright sky test in `tests/people-shade.test.mts` compares the same light on differently tilted surfaces. |
| A stoop made even a level gaze point down, sunlight washed out pale cheeks and straight hair filled the space beside the neck | In `tests/people-sculpt.test.mts`, check gaze against the horizon and cast a ray through the hair to the neck. The full sun test in `tests/people-shade.test.mts` checks the light on cheeks and clothes. |
| A bun, a ponytail and short hair had the same outline, and close cuts ended in spikes at the neck | The crown and tied hair tests in `tests/people-sculpt.test.mts` check the temples, nape and silhouette. Compare a random group of 20 on Ultra from the front and inspect the tied and short cuts from behind. |
| White hair poked through the cuff and hung in sharp points | `test_swept_hair_has_no_free_points` checks that the hair closes under the ends and the temple locks stay against it. Check the nearest green pompom from the aisle on Ultra in winter. |
| Phones cut holes in the hems of long coats, because they read a number of hair on cloth too | `python -m qa.lineup --phone --only 103,104,107,110 --season winter --rows 1 --away 3 --fov 46` shows four people in long wool coats without a gap above the knees. Look at a phone picture whenever a number on the points of a person gets a new meaning. |
| A sound made of many small events crackles like a loose wire, though its level and spectrum look right | `tests/street-sound.test.mts` measures how spiky the rain on a car is. `python -m qa.flaws` finds clicks and crackle in any recording. Run it on every ride before you call a sound finished. |
| Grass grows through a platform, because the station is drawn lower than the map packs it | `tests/station-grass.test.mts` plants the lawn under every railway and Metro platform where it is drawn. Ask `platformOver` with the stations as they are now, never with a copy of the packed heights. |
| Test pictures of High and Ultra show the materials and signs of a lower step, because the step was raised after the page had opened | `keep_step` in `qa/regional_rooms.py` refuses another step on an open page. Give `open_game` the `level`, or call `start_on` before the page is opened |
| One rail of each track, or the back of an awning, turns black at noon, because a test that saves work asked the normal of the shape and not the one that takes the light | `tests/gpu-shadow-pass.test.mts` builds the shader of a wall and a sheet and checks both sides of each, wound outwards and inwards. |
| Times said to be for 2560 x 1440 belong to a larger picture, because the switch for the screen size only counted for pictures | `--screen` in `qa/immersion.py` sets the size for both. Read `width` in the output before you name a size: 2560 on Ultra |
| The lit railing of the bridge flashed 18 times a second past a seat by the window | Film a seat at the window at night on the bridge, at 45 km/h and 60 Hz, on Ultra: at most three flashes a second (WCAG 2.3.1). New light close to a tram needs this ride. In `tests/lighting.test.mts` near things streak from a seat, and the street ahead of the cab stays sharp. |
| Every clear winter night was a deep frost, with a light pillar over every lamp and an electric arc every three seconds | What is rare outside is drawn by lot and stays rare. `tests/frost.test.mts` holds one ride in four, no arc without a crossing, and no lit street in the evening. Count such a thing over a whole ride before you judge it in a film of 15 seconds. |
| A script with a common name in the shared `/tmp` was another agent's, and it changed files in the wrong checkout | Keep scripts for edits in `.local/` of your own worktree, never in `/tmp`, and give them the root to work in. An edit script should stop when the text it replaces is not there exactly once |
| A grey noon was dark and grey, with black clouds over streets that were lit from somewhere else | `tests/overcast.test.mts` holds the sky and the street to one light, and the dome to the mean of that light. Put a grey noon beside a photograph: the sky is the brightest thing in it, white walls are nearly white, and only what stands on the ground has a dark line below it. Look at the rails too: dry steel is no mirror under a cloud. |
| Overhead wires far down a wet street became white lines before the mist | The light pass takes the depth of what shows through a wire (`thin` in `gpu/marks.ts`), and looks far enough to find it where many wires run together. Look down a street of a kilometre in rain and in mist, on High and Ultra. |
