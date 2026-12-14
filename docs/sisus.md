# Driving and passenger movement

The simulation advances in 1/120 s ticks. FixedClock keeps fractional time between calls and accepts at most half a second per frame. DriveInput and WalkInput can share one input object. Walking updates a mutable position and horizontal velocity. A WalkGround can require extra position fields such as outdoor height, while the aisle only needs horizontal coordinates and bearing.

CabSave describes the persisted fields. CabState adds the transient controls. A new Cab accepts partial state, including an optional flip for the physical orientation after a turn. A fresh cab leaves flip absent. The driver direction and that orientation together select the active desk.

The layout module supplies the seat and door coordinates used by interaction and body construction. Rider coordinates are local to the tram. A Portal projects a world position into distances out from and along the door. Its point method returns horizontal world coordinates. A landing also needs the height and occupancy from PlatformGround. Session can use these interfaces for both manual cabs and scheduled samples.

Run the strict check including types/sisus.test.ts, build the browser modules and run the Node tests. For a city containing lines 12 and 13, run `node qa/ajot.mjs --13-only` to exercise boarding, driving and riding in both directions at 15 and 60 Hz.
