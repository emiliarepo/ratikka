# Vaihto · Pasilansilta station flow

The station simulation adds walkers between Tripla, the station and the boarding ramps, plus light road traffic on the bridge. Acceptance covers visible continuity, lane and height agreement, tram and pedestrian priority, and suspension beyond 500 m. No city bake changes or new assets.

## Stage integration

Keep the existing Stage call to `life.update(game,ctx,camera,forward)`. The camera world matrix must be current, as it is after Stage calls `camera.getWorldDirection`. In [Neighbours](../web/view/street.js) import the [factory](../web/vaihto/index.js) and initialize once in its constructor after CityView has attached Pasilansilta and Tripla to Ground.

```js
import {createVaihto} from '../vaihto/index.js'
// in constructor
this.vaihto=createVaihto(paths,city.ground)
```

Keep Neighbours' live tram list including held services from game.traffic and the controlled vehicle when driving. Carry door fractions through the existing projection. Keep the existing traffic and walker updates. Append after their draw limits and immediately before the single this.life.update call.

```js
const corridors=trams.map(t=>({...this.routes[t.key].pose(t.s),speed:t.speed,doors:t.doors}))
// ... existing updates ...
this.vaihto?.update({dt:elapsed,camera:eye,trams:corridors,
  walker:game.mode==='walk'?game.walker:null,people:this.people,cars:this.cars})
```

Use simulation seconds. A clock jump over one second or backwards holds positions. An absent bridge returns null. No scene nodes or disposal hooks are added. Keep the existing compiler exclusion for upper ways inside the deck outline. The north bake has no generic car lane running across this slab. Leave the railway and Veturitie below it alone.

## Behaviour and checks

Five closed walks use 32 persistent people. They turn in front of the closed doors at local u≈1, 45 and −70. The two ramp walks approach from opposite pavements along w1024814762 and stop short of the track strips. Ground supplies the ramp height over the deck. Six cars use the two carriageway profiles, with a single through stream each way and a smooth transition at the narrow lane drops. The crossing area slows for a nearby tram, including one held at zero speed. Open doors hold approaching cars. Cars also yield to crossing walkers and the player on their level. A walker waits for a committed car to clear. These are local movement rules, independent of the service timetable.

The camera frustum culls submissions to the shared Life pools. Cars leave and re-enter only when the corresponding end is out of view and the entry has room. A prolonged view down the whole bridge eventually shows stopped cars at the visible exit. No traffic continues onto the adjoining city streets. Walkers can pass close together where routes meet and do not enter buildings or board. No sustained GPU timing measured.

Run `node --test tests/vaihto.test.mjs` with the north paths.rc. All four checks passed locally. The two 185-second sweeps at 15 and 60 Hz check actor continuity, slab versus platform heights, upper road and track materials, Tripla occupancy, entrance visits, spacing and suspension. A 240-second narrow view checks held-tram release and offscreen circulation. The regional checks skip without the bake.

For the local Chromium WebGL 2 check, inject the Neighbours edits above and use the [routebook](../qa/routebook.py) pasila and tripla cameras at width 960, summer clouds. The 13-0 frame at 5046 m submitted nine added walkers and two cars. The 13-1 frame at 937 m submitted 29 and six. Both rendered without GL or tile errors. The approach now has a walker on the ramp and a moving car alongside the tram. The opposite view shows people under the station lettering, still small at this distance. These counts are submissions before occlusion. Line 11 shares the deck and was not separately rendered.
