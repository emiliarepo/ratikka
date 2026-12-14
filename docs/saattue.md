# Following through shared rail

Local integration work for lines 12, 13 and 11. The acceptance check is a queue behind a stopped tram, including a follower from another service, a clean release with the same vehicle identities, and uninterrupted traffic on the opposing rail.

## Host integration

Assign `table.sharing=createSharing(paths.sharing)` before constructing Separation. Pass its bound `.project` to `drive`. Supply the manual car as `{key,s,speed}` to `.at`, including speed so a moving cab can claim the approach before its nose reaches the contact. Zero or missing speed means stationary. Keep the parked car as the single own obstacle when on foot. For a fresh manual start, also check `table.sharing.map(entry.key,key,entry.s)` for a tram already occupying that berth. Only take over an actual occupied berth. The approach stop line is unsuitable for takeover.

The queue compares every scheduled car with the previous frame, including before the first delay. The nearer moving approach takes priority, with a route-key tie break. A stationary car over 22 m short of contact leaves the other approach open. The yielding centre waits 39 m before contact. On shared rail we map the leader's station into the follower's path. We retain its distance past the split for up to 39 m, then release the follower. Backing a manual car exchanges entry and exit. Linked berth protection still covers the line 12 crossover separately. Delay can be absorbed at a closed-door chart layover only until the next movement starts.

## Checks and boundaries

Run `node --test tests/saattue.test.mjs tests/separation.test.mjs tests/sharing.test.mjs`. With six paths and matching service.rc the extra test parks across the four long directed overlaps, checks release and sweeps the first service day's 07:30–08:30 every half second. Override paths.rc with `SAATTUE_PATHS`. The simultaneous merge fixture reverses insertion order between 15 and 60 Hz. It includes a third line parked on the common rail and an independent opposing car.

An initial run passed 21 tests with a temporary six-path fixture based on the ajot routes, compiler sharing with flat heights, and the 14 December service week. A separate half-second sweep from service second 16,000 to 89,000 found no mapped centre gap below 38.95 m. These are CPU checks on approximate geometry. Repeat with the finished city. The older streets Session still hardcodes the opposite line 12 key, so two separate ajot tests require the host's multi-line Session.

## Crossings and restored services

The compiler emits pairs of stations where two operating paths cross at grade. A train yields before the crossing when the other is closer. A stationary train short of the conflict zone leaves the line open. The rear stays protected until the centre has cleared the diamond by 29 m. A driver or parked train prevents another first-of-day service from entering its berth until there is space. A time jump reconstructs the preceding three minutes of traffic before displaying the new position. Saves also keep the list of waiting services.

Run `node qa/kolari.mjs replay` to exercise the two Nihti crossings, the morning admission and the Sunday start at 10 and 60 Hz. The line 11 manual movement is added automatically when its paths are installed. Run `node qa/kolari.mjs manual` for the six manual journeys. The harness sweeps the five actual articulated car sections between samples, rejecting body contacts, unexpected disappearance, duplicate identities and discontinuous motion.

A driver can still cause long delays. The three-minute reconstruction cannot recover arbitrary earlier disruption and there is no depot approach. The selected starting platform is the admission point. Crossing decisions use approach distance and speed. They approximate dispatch, with no claim to signalling accuracy.
