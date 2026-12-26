import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMetroTrain, M300_DOOR_WIDTH } from '../web/vehicles/m300/index.js';
import { createCarriage } from '../web/life/metro-passengers/index.js';
import type { StreetPerson } from '../web/life/people/index.js';

const route = { pose: (s: number) => ({ x: s, y: 0.03 * s, z: 0, tx: 1, tz: 0 }) };
function collect() {
  const people: StreetPerson[] = [];
  return { people, draw: (p: StreetPerson) => { people.push({ ...p }); } };
}

for (const stock of ['M100','M200','M300'] as const) for (const quality of ['light', 'high'] as const) {
  test(`${stock} ${quality} riders stay with the car, clear of the doors and both seat cameras`, () => {
    const train = createMetroTrain({stock});
    const riders = createCarriage(quality, 12, stock);
    const draw = () => {
      const bodies = collect();
      riders.update(train, 123, bodies, { x: 0, y: 0, z: 0 });
      return bodies.people;
    };
    train.update(route, 0, 1);
    const eyes = [train.seat('left'), train.seat('right')];
    const door = train.door(1, 'right'), floor = door.y - 0.03 * door.x;
    const before = draw();
    assert.equal(before.length, riders.people.length);
    assert.equal(new Set(before.map((p) => p.id)).size, before.length);
    for (const [i, p] of before.entries()) {
      const { x, z } = riders.people[i];
      // The train runs along x here, with its rear at the smaller end.
      assert.ok(Math.abs(p.z - x) < 1e-6 && Math.abs(p.x + z) < 0.05, `${p.x} ${p.z} for ${x} ${z}`);
      assert.ok(Math.abs(p.y - 0.03 * p.x - floor) < 0.05, 'on the floor of a sloping car');
      assert.ok(Math.abs(p.z) < 1.2);
      assert.ok(Math.abs(p.z) > 0.7, 'the aisle remains open through the full car');
      for (const eye of eyes) assert.ok(Math.hypot(eye.x - p.x, eye.z - p.z) > 0.6);
      for (const door of train.geometry.doors) assert.ok(Math.abs(p.x - door) > M300_DOOR_WIDTH / 2 + 0.2);
      if (p.pose === 'sit') {
        assert.ok(Math.abs(Math.sin(p.yaw)) > 0.99, 'seats face along the car');
        assert.equal(p.windowSide, Math.sign(-p.z * Math.sin(p.yaw)), 'the window is on the outside of either row');
      }
    }
    train.update(route, 20);
    for (const [i, p] of draw().entries()) {
      const a = before[i];
      assert.ok(Math.hypot(p.x - a.x - 20, p.y - a.y - 0.6, p.z - a.z) < 1e-6);
    }
    train.dispose();
  });
}

test('trains that leave close to each other have different passengers', () => {
  const train = createMetroTrain(), bodies = collect();
  train.update(route, 0);
  for (const seed of [18000, 18001, 18064, 18130]) createCarriage('high', seed).update(train, 0, bodies, { x: 0, y: 0, z: 0 });
  assert.equal(new Set(bodies.people.map((p) => p.id)).size, bodies.people.length);
  train.dispose();
});

test('Metro loads follow departure time and everyone has their own place at the peak',()=>{
  for(const stock of ['M100','M200','M300'] as const)for(const quality of ['light','high'] as const){
    const cast=(hour:number)=>createCarriage(quality,12,stock,hour*3600).people
    const peak=cast(8),noon=cast(12)
    assert(cast(23).length<noon.length&&noon.length<peak.length)
    assert.deepEqual(peak,cast(16))
    const train=createMetroTrain({stock})
    train.update(route,0)
    for(const [i,p] of peak.entries()){
      for(const q of peak.slice(i+1))assert(Math.hypot(p.x-q.x,p.z-q.z)>.33)
      for(const side of ['left','right'] as const){
        const eye=train.seat(side)
        assert(Math.hypot(eye.x+p.z,eye.z-p.x)>.6,stock+' '+JSON.stringify(p))
      }
    }
    train.dispose()
  }
})
