# Development log

## 2026-12-13

- Isolated the previous game locally. Ran Node, track, scenery and Metal-backed browser baselines. Captured a long city frame and a non-finite live mesh.
- Acquired the HSL service week, municipal ground model, streets, trees, water and building data. Matched 5,669 building meshes. Catalogued bridge plans and unresolved dimensions.
- Chose a renderer-independent city pipeline. Next priority is matching the track graph and reconciling levels, land, transport, buildings and trees in one spatial model.
- Verified 53 continuous physical routes against OSM topology. Cached the 2 m and 10 m national models and two more island engineering sheets. Decoded three individually identifiable textured landmarks. The terminal reference point at H0342 needs the inbound tail to cover its full platform.
- Compiled the full 8,064 × 3,648 m line 12 area. The first complete RC v1 bake yielded 689 cells (40.25 MB), 8,460 buildings, 24 distinct islands, 1,691 runs and 1,262 matching cell boundaries. Serving both directions includes 25 platform visits. A physical clearance check shortened a ramp at Hopealaakso.
- Imported the same gzip files into Godot 4.8 on Metal. Repeatable stationary frames proved the data contract. The native viewer has provisional materials and synchronous updates.
- Acquired 103 aerial check tiles, kept outside the simulator pending rights review, and sampled Espoo, HSY and Väylä layers for future corridors.
- Verified both X54 door sides, saloon, signage, stops, procedural forest kit, Paanu and synthesized audio in a WebGL 2 test scene. Tested the AppKit wrapper independently with a local WebKit fixture. The app still needs end-to-end testing against the live game.
- Made an independently playable simulation core with timetable interpolation and fixed-timestep traction, and staged it in the city. The first combined 1440 × 900 Metal WebGL captures show real decks, line-specific X54 liveries, traffic, stop displays and waiting passengers. Reproduce isolated city views with `python qa/stage.py` and vehicle views with `python qa/stock.py`. The latter exercised stations, curves, both cab and passenger positions and the bridge wires. These are inspection views. Full-session tests are still needed.
- The art review caught visible stairs between surface classes, over-saturated brick, blank distant façades and hard-edged tree crowns. Revised the foliage and added street furniture. Contact lighting, distant silhouettes, ground continuity and traffic paths remain priorities.
- Restored the Vuorikatu entrance, paired walkable stairs and Kaisa House from the station address, mapped stairs, height samples and photographs. Added a water-crossing pass outside the driven rails, including Hiekkasilta. The new pass uses both bank approaches, passable deck surfaces and the real lane partition where available.
- Baked sub-metre edges, exterior occlusion, distant surveyed roof meshes and crowns. Added measured façade colour estimates, geolocated central shops, Ympyrätalo, balcony and granite detail, weather-driven cab wipers and live instruments. Remaining seams and inferred geometries need inspection across more camera angles.
