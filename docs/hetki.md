# Hetki

Four local encounters are visible from the platforms, passing trams and nearby streets. The preschool group near the zoo responds to the tram bell.

At Rautatientori, three people point the way for a traveller laden with suitcases. At Korkeasaari, a preschool group waves on one side and autumn evening visitors wear blinking cat ears on the other. At Yliskylä a child shows off a miniature tram alongside a grandparent. These are platform performances. They do not board vehicles, play dialogue or alter the timetable.

## Stage integration

- Import `createHetki` from `web/hetki/index.js`. Construct once with `{paths,routes,ground:city.ground}` and add its `group` to the scene.
- After updating street life call `hetki.update({...ctx,people:life.people},camera.position,game)`. The eye argument is a world-space vector. Actor poses use simulation seconds from `ctx.time`, while the schedule uses `ctx.hour` and `ctx.season`.
- In the existing driver bell action set `game.lastBellTime = stage.ctx.time` alongside the sound call. Leave it unset until the first ring. Only the preschool group uses it, for a staggered four-second response.
- Call `hetki.dispose()` at teardown. Geometry and colours use the shared street-life instancing kit and original primitives. No downloads or media licences are needed.

## Acceptance checks

Run `node --test tests/hetki.test.mjs` for platform height, blocked surfaces, player and pedestrian clearance, culling, disposal, seasonal scheduling, scoped bell response and pose agreement at 15 and 60 Hz. In the city, check both route directions from track and platform height. Confirm the boarding strip stays clear and avoid placing a nearby walker inside a figure.

Run `python qa/moments.py` against the compiled game. The test visits the same locations on both directions, compares the positions of the waving arms with and without a bell action at a fixed clock time, checks the autumn visitors and observes ferry movement across three light conditions. The pre-integration harness also matched final transforms at 15 and 60 simulation updates per second.
