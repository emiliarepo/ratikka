# Hetki

Seven local encounters are visible from the platforms, passing trams and nearby streets. The preschool group near the zoo responds to the tram bell.

At Rautatientori, three people point the way for a traveller laden with suitcases. At Korkeasaari, a preschool group waves on one side and autumn evening visitors wear blinking cat ears on the other. At Yliskylä a child shows off a miniature tram alongside a grandparent. These are platform performances. They do not board vehicles, play dialogue or alter the timetable.

## Line 13 towards Pasila

Look to the right before the shelter. During the shared 07:00–21:00 window a single journey can catch all three. No bell or input is needed.

| Stop | Hours | Offset from stop centre | What to look for |
| --- | --- | --- | --- |
| Nylanderinpuisto H0853 | 07–21 | −26 m | A Vallilanlaakso gardener carries a swaying crate. Pink spring flowers give way to sunflowers, orange autumn blooms and winter fir sprigs with red berries. |
| Velodromi H0618 | 06–22 | −33 m | Two helmeted riders spin three-spoke track wheels in opposite phases. Watch the coloured patches on the rims. |
| Pasilan asema H0664 | 05–23 | −24 m | A traveller has both hands full of luggage. A pigeon balances on their head and flaps to stay aboard, with Tripla behind. |

The new choreography and geometry live in `src/hetki/sattuma.ts`. Build with `npm run build`. Platform samples are resolved at stage construction using the loaded city, including deck height and source ID. A missing, blocked or mismatched surface suppresses the scene. The same 96 m radius, 22 m height limit and pedestrian checks apply. The bags get extra clearance. The cast stands on the Pasila-bound platforms only. Crowds can briefly hide individual actors.

Run `.venv/bin/python qa/sattuma.py` with the compiled two-line city. It captures the actual cab, a track approach and a close inspection camera at noon, plus winter at H0853, in `.local/captures/sattuma/`. Each view advances eight 15 Hz ticks and checks for movement and WebGL errors. The local Apple M1 Max ANGLE Metal run showed 15, 24 and 15 instances in 9, 8 and 9 visible batches respectively in summer. Winter at H0853 used 16 in 10. These are visible Hetki batches before extra passes, not GPU timings.

The pigeon is easiest to see up close. The wheel spin is stylised and the free hand does not simulate each push. Recheck after the valley and Pasila terrain changes are baked together. The local renders used the phone branch city.

## Stage integration

- Import `createHetki` from `web/hetki/index.js`. Construct once with `{paths,routes,ground:city.ground}` and add its `group` to the scene.
- After updating street life call `hetki.update({...ctx,people:life.people},camera.position,game)`. The eye argument is a world-space vector. Actor poses use simulation seconds from `ctx.time`, while the schedule uses `ctx.hour` and `ctx.season`.
- In the existing driver bell action set `game.lastBellTime = stage.ctx.time` alongside the sound call. Leave it unset until the first ring. Only the preschool group uses it, for a staggered four-second response.
- Call `hetki.dispose()` at teardown. Geometry and colours use the shared street-life instancing kit and original primitives. No downloads or media licences are needed.

## Acceptance checks

Run `node --test tests/hetki.test.mjs` for platform height, blocked surfaces, player and pedestrian clearance, culling, disposal, seasonal scheduling, scoped bell response and pose agreement at 15 and 60 Hz. In the city, check both route directions from track and platform height. Confirm the boarding strip stays clear and avoid placing a nearby walker inside a figure.

Run `python qa/moments.py` against the compiled game. The test visits the same locations on both directions, compares the positions of the waving arms with and without a bell action at a fixed clock time, checks the autumn visitors and observes ferry movement across three light conditions. The pre-integration harness also matched final transforms at 15 and 60 simulation updates per second.
