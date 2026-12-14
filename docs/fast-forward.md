# Accelerated passenger journeys

The 30-direction city exposed an expensive feedback loop. While riding at 8×, each real second needs 80 road steps. Every step used to solve junctions and rebuild tram envelopes across the city. Longer frames required even more steps on the next frame.

The tram service retains all active duties, with a five-minute candidate index followed by exact arrival and departure tests. For ordinary forward movement, a route segment indexes the lines sharing track, crossings or a connecting turn within braking range. Larger braking distances and custom projection functions use the full scan. This index never removes the final check against the actual track geometry.

Street traffic is local to the journey. The renderer shows cars within 215 m. Incoming road users join at 335 m after checking the lane and tram envelopes. Full steering, collision and crossing decisions run at 10 Hz out to 390 m. Between the active area and 1,050 m, offscreen vehicles follow their existing routes in staggered one-second steps. Farther away they sleep. Identity, path and random state survive. Moving the spectator camera cannot advance the journey. The first frame of a map jump reselects nearby traffic. Smaller fixtures and callers without a journey position retain whole-network simulation.

Distant road congestion therefore depends on the player's journey. An offscreen tram still observes other trams, schedules, platform holds and doors, but can get a different delay when road traffic nearby is asleep. Walking characters already use a local search.

## Reproduce

Build the game with the central city available. Start with `node --test tests/fast-forward.test.mjs tests/road-clearance.test.mjs`. For the browser, run `.venv/bin/python qa/fast_forward.py --route 10-0 --frames 320 --rates 8 --realtime`. Repeat with `10-1` or `--engine chromium`. Omitting `--realtime` advances the same 1/30 s steps independently of display refresh. Timing pairs are median and 95th percentile in milliseconds. Presentation includes the browser's animation scheduling. Simulation time measures only the journey step.

On the M1 Max test machine, the 17:32 passenger launch on 10-0 had 99 active tram entries. The original graphics-free 450-frame run at 8× took 149.3 seconds to simulate 120 seconds of service. The revised run took 3.6 seconds. All 15 one-second chainage samples agreed to five decimal places, ending at 481.885 m. On a short real-time 1,240 × 720 WebKit run, 6.161 seconds of elapsed time advanced the chart 49.288 seconds with median and 95th-percentile presentation intervals of 17 and 23 ms. Hardware, load, the active street and display size affect these measurements.
