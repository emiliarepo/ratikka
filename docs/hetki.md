# Hetki

The original ten encounters are visible from the platforms, passing trams and nearby streets in this build. The preschool group near the zoo responds to the tram bell.

At Rautatientori, three people point the way for a traveller laden with suitcases. At Korkeasaari, a preschool group waves on one side and autumn evening visitors wear blinking cat ears on the other. At Yliskylä a child shows off a miniature tram alongside a grandparent. These are platform performances. They do not board vehicles, play dialogue or alter the timetable.

## Kamppi at Simonkatu

This local build adds three performances at the back of H0232, eight metres before the stop centre. Look right on 5, 5T, 7 or 9 in direction 0, or left across the other track in direction 1. No input or bell is needed. The opposite island is too narrow for this cast.

The route key and half-hour of arrival select one scene or a quiet visit between 08:00 and 22:00 in all four seasons. The choice holds inside the 96 m viewing radius, including across a half-hour boundary. Changing route or jumping the clock by more than three minutes resets it. Leave the area before trying a new arrival. The actors yield to walkers and nearby passengers.

| Arrival on 9-0 | What to watch |
| --- | --- |
| 09:00 | Three dancers in turquoise headphones swing their arms together. A shopper with a pink bag joins two beats late. |
| 12:00 | A silver balloon breaks loose. The bystander reaches for the ribbon and inherits the other balloons too. |
| 15:00 | The platform has its usual passengers. |
| 17:00 | Two friends disagree on the direction. The one wearing a clock turns the middle friend around. |

Run `npm run build` and `node --test --test-concurrency=1 tests/hetki*.test.mjs` with the compiled city. Run `python qa/hetki_kamppi.py` for the moving Valmet cab, window and walking views at 15 and 60 Hz with Light and High scenery. The script compares each frame with the same view minus Hetki. Use `--quality 0 --hz 15 escape-return escape-catch escape-bunch` for a short repeatable sequence under `.local/captures/kamppi/q0-15/`.

Passing trams can completely hide the return view. Seat backs, window pillars and the roof can mask part of the cast or a high balloon. The clock turn is a timed gesture without hand contact. The balloons follow a scripted arc. There is no wind simulation.

## Lines 2 and 3

The three new scenes are local to this branch. Look out of a side window on the way in or as the tram leaves. All three are visible between 09:00 and 20:00 in any season. There is no prompt or bell action.

| Stop | Hours | Offset from stop centre | What to look for |
| --- | --- | --- | --- |
| Olympiaterminaali H0435 | 07–22 | −9.4 m | Three travellers roll their bright cases along the pavement behind the platform. Each puts the case upright, turns and follows the new leader. Look right on the 3 arriving or the 2 departing, left from the other berth. |
| Karhupuisto H0255 | 09–21 | −18.5 m | A buyer tries to keep an orange fringed floor lamp upright. Look towards the park on the right going to Kuusitie or left going to Olympia. |
| Messukeskus H0614 | 08–20 | +7.32 m | Two visitors with exhibitor badges tip matching oversized poster tubes by the end of the shelter, on the right on both legs of line 2. |

[The choreography](../src/hetki/etela.ts) reuses the people, luggage and instancing kit. Each stop owns one cast, even when two routes use the berth. At Olympia the procession waits for the pavement tile. The feet and suitcase wheels sample the slope separately. A blocked or missing surface suppresses the traveller. Elsewhere the figures stay on their registered platforms. Passing players and nearby pedestrians take priority.

Run `npm run build`, then `node --test --test-concurrency=1 tests/hetki*.test.mjs`. With the ten-direction city the tests sample a ten-second rush-hour cycle at 15 Hz, checking the intact cast and the clearance of the rendered geometry from the boarding edge. The camera check is `.venv/bin/python qa/hetki.py`. It uses the touch preset at 844 × 390, takes eight 15 Hz steps per view and saves 19 images under `.local/captures/hetki/mobile/`. The comparison frame hides just the encounter to detect obscured views. Add `--desktop` for the desktop preset. Pass shot names to repeat individual views.

The local mobile run used Chromium and ANGLE Metal on an M1 Max. Olympia, Karhupuisto and Messukeskus used 52, 11 and 24 instances in 10, 7 and 8 visible batches respectively. The cab wiper and corner pillars briefly mask parts of the scenes. The clearest moving views were `port-in3`, `lamp-seat0` and `show-out`. The higher platform edge hides the bottoms of some wheels from a seated passenger. Check `port-walk` for the pavement. The mobile captures preceded a centimetre-scale caster height correction verified numerically. Physical phone performance is unverified.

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
