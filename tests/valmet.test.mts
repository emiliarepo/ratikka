import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from 'three';
import { createValmet, valmetSpec as spec, valmetSections, floorHeight } from '../web/vehicles/valmet/index.js';
import { routesFrom, Route } from '../web/core/route.js';
import { valmet } from '../web/vehicles/valmet/interior.js';
import { POLES, READER, room } from '../web/vehicles/valmet/room.js';
import { batch } from '../web/vehicles/artic/geometry.js';

// Geometry and state checks need only a canvas drawing sink. Browser QA exercises the actual atlas.
const noop = () => {};
const context = new Proxy({}, { get: (target, key) => Reflect.get(target,key) ?? (/Gradient$/.test(String(key)) ? () => ({ addColorStop: noop }) : noop) });
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}});
const close = (a:number, b:number, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
const world = (s:ReturnType<typeof createValmet>['sections'][number], z:number) => s.group.localToWorld(new T.Vector3(0, 0, z));

test('MLNRV II dimensions, deck and capacity', () => {
  close(
    spec.lengths.reduce((a, b) => a + b),
    spec.length,
  );
  assert.throws(() => createValmet({ number: 113 }), RangeError);
  assert.throws(() => Reflect.apply(createValmet,null,[{detail:'medium'}]), RangeError);
  const car = createValmet({ number: 77 });
  assert.equal(car.fleetNumber, 77);
  assert.equal(car.seats.length, 49);
  assert.equal(car.seats.filter((s) => s.fold).length, 3);
  assert.equal(car.seats.filter((s) => s.section === 1).length, 13);
  for (const seat of car.seats) {
    close(seat.eyeY, seat.floor + 1.18);
    assert.ok(
      seat.x < 0.39 ||
        spec.doors.every((d) => d.section !== seat.section || Math.abs(d.z - seat.z) > d.width / 2 + 0.19),
    );
  }
  for (const d of spec.doors) {
    assert.equal(d.side, 1);
    close(floorHeight(d.section, 1, d.z), d.sill);
  }
  assert.deepEqual(
    [0, 1.6, 1.8, 2.1].map((z) => floorHeight(1, 0, z)),
    [0.39, 0.56, 0.735, 0.91],
  );
  const trucks = car.group.getObjectsByProperty('name', 'Bogie');
  assert.equal(trucks.length, 4);
  trucks.forEach((g, i) => close(g.getWorldPosition(new T.Vector3()).z, spec.bogies[i]));
  car.dispose();
});

test('the cab floor beside the mat stays dark all the way to the desk', () => {
  const car = createValmet();
  const cab = car.sections[0].group;
  cab.updateWorldMatrix(true, true);
  for (const x of [-.49, .49]) {
    const origin = cab.localToWorld(new T.Vector3(x, 1.05, -4.29));
    const ray = new T.Raycaster(origin, new T.Vector3(0, -1, 0), 0, .15);
    const [floor] = ray.intersectObject(cab);
    assert.ok(floor?.face && floor.object instanceof T.Mesh);
    const colour = new T.Color().fromBufferAttribute(floor.object.geometry.attributes.color, floor.face.a);
    assert.ok(Math.max(colour.r, colour.g, colour.b) < .1);
  }
  car.dispose();
});

test('the first stair rail stays on the passenger side of the cab', () => {
  const car = createValmet();
  const front = spec.doors[0];
  const rails = new Set<number>();
  for (const mesh of car.sections[0].group.children) {
    if (!(mesh instanceof T.Mesh) || mesh.name !== 'paint') continue;
    const {position, surfaceId} = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const dz = position.getZ(i) - front.z;
      if (surfaceId.getX(i) === 4 && Math.abs(position.getX(i) - .51) < .03 &&
          Math.abs(position.getY(i) - 1.85) < .03 && Math.abs(dz) < .9) rails.add(Math.sign(dz));
    }
  }
  assert.deepEqual([...rails], [1]);
  car.dispose();
});

test('the grab handle above the textile seat is moulded and its posts are steel', () => {
  const car = createValmet();
  const seat = car.seats.find(s => s.section === 0 && s.x < -.8)!;
  const ids = (lo: number, hi: number, near: number, far: number) => {
    const found = new Set<number>();
    for (const mesh of car.sections[0].group.children) {
      if (!(mesh instanceof T.Mesh) || mesh.name !== 'paint') continue;
      const {position, surfaceId} = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const x = Math.abs(position.getX(i) - seat.x), h = position.getY(i) - seat.floor;
        const d = (position.getZ(i) - seat.z) * seat.facing;
        if (x < .216 && h > lo && h < hi && d > near && d < far) found.add(surfaceId.getX(i));
      }
    }
    return [...found];
  };
  assert.deepEqual(ids(1.08, 1.16, .15, .26), [3]);
  assert.deepEqual(ids(.92, .99, .07, .16), [2]);
  assert.deepEqual(ids(.73, .861, .22, .25), [4]);
  car.dispose();
});

test('each reader for travel cards hangs on a pole, clear of every face', () => {
  for (const i of [0, 1, 2] as const) {
    const readers: number[][] = [];
    const parts = batch(new T.Group(), {}), { box } = parts;
    parts.box = (color, x, y, z, w, h, d, ...rest) => {
      if (color === READER) readers.push([x, y, z, w, h, d]);
      box(color, x, y, z, w, h, d, ...rest);
    };
    room(parts, i, -3.4, 3.4, [], false);
    assert.equal(readers.length, 1, `section ${i}`);
    const [x, y, z, wide, high, deep] = readers[0];
    assert.ok(POLES[i].some((pole) => Math.abs(pole - z) < deep / 2) && Math.abs(0.59 - x) < wide / 2, `section ${i}: the reader floats at ${z}`);
    for (const seat of valmet.seats.filter((s) => s.section === i)) {
      const level = Math.abs(seat.floor + 1.18 - y) < high / 2 + 0.15;
      assert.ok(!level || Math.hypot(seat.x - x, seat.localZ - z) > 0.3, `section ${i}: the reader is in a face`);
    }
  }
});

test('the guard bar hangs from the nose near and far', () => {
  for (const detail of ['high', 'low'] as const) {
    const car = createValmet({ detail });
    car.group.updateMatrixWorld(true);
    for (const end of [-1, 1])
      for (const x of [-0.686, 0.686]) {
        const [hit] = new T.Raycaster(new T.Vector3(x, 0.4, end * 20), new T.Vector3(0, 0, -end)).intersectObject(car.group, true);
        assert.ok(hit && Math.abs(Math.abs(hit.point.z) - 13.11) < 0.05, `${detail}: no holder at ${x} m`);
      }
    car.dispose();
  }
});

test('a passenger pushed to the side of a doorway still walks in', () => {
  const points = Array.from({ length: 41 }, (_, i): [number, number, number] => [0, 0, -i * 5]);
  const route = new Route('1-0', { points, speed: points.map(() => 12), length: 200, first: 0, last: 200, line: '1', destination: 'Eira', stops: [] });
  const train = { s: 100, speed: 0, doors: 1, doorSide: 1, stop: 0 };
  for (const door of valmet.portals(route, train)) {
    const from = door.point(3), to = door.point(1.3), towards = { x: to.x - from.x, z: to.z - from.z };
    const at = (along: number) => valmet.entrance(route, train, { ...door.point(1.38, along), y: door.y });
    for (const along of [-0.74, -0.41, 0, 0.41, 0.74]) {
      const entry = at(along);
      assert.ok(entry && valmet.walkingIn(entry, towards), `${along} m from the middle of the door`);
      const rider = valmet.board(route, train, { ...door.point(1.38, along), y: door.y });
      assert.ok(rider && Math.abs(rider.z - door.z) < door.width / 2, 'inside the opening');
    }
    // Outside the opening stands the wall.
    const wall = at(door.width / 2 + 0.05);
    assert.ok(wall && !valmet.walkingIn(wall, towards));
  }
});

test('folding steps, plug door, wire, service and disposal', () => {
  const car = createValmet();
  const leaves=car.sections.map(s=>{
    const leaf=s.group.children.find(o=>o.userData.door&&o.name==='paint');
    assert.ok(leaf instanceof T.Mesh);
    const position=leaf.geometry.attributes.position;
    assert.ok(position instanceof T.BufferAttribute);
    return position;
  });
  const closed = leaves.map((p) => p.array.slice());
  car.update({ doors: 1, doorSide: -1 });
  leaves.forEach((p, i) => assert.deepEqual(p.array, closed[i]));
  const print=car.group.getObjectByName('print');
  assert.ok(print instanceof T.Mesh&&print.material instanceof T.MeshBasicMaterial&&print.material.map);
  const map=print.material.map,version=map.version;
  car.update({
    doors: 1,
    doorSide: 1,
    wireHeight: 5.82,
    line: '7',
    destination: 'Pasila',
    speed: 9,
    clock: 47100,
    weather: 'rain',
    time: 1,
  });
  assert.ok(map.version > version);
  for (const [i, p] of leaves.entries()) {
    const x = Array.from(p.array).filter((_, j) => j % 3 === 0);
    if (i === 1) assert.ok(Math.min(...x) > 1.18);
    else assert.ok(Math.min(...x) < 0.81);
  }
  close(new T.Box3().setFromObject(car.group, true).max.y, 5.82, 0.002);
  car.update({ doors: 0 });
  leaves.forEach((p, i) => assert.deepEqual(p.array, closed[i]));
  const parent = new T.Group();
  parent.add(car.group);
  let disposed = 0;
  map.addEventListener('dispose', () => disposed++);
  car.dispose();
  assert.equal(disposed, 1);
  assert.equal(parent.children.length, 0);
});

const path = new URL('../web/city/paths.rc', import.meta.url);
const fixture = new Route('arc', {
  length: 160,first:0,last:160,stops: [],
  points: Array.from({ length: 321 }, (_, i) => [19 * Math.cos(i / 38), i * 0.008, 19 * Math.sin(i / 38)]),
  speed: Array(321).fill(30),
});
const routes = existsSync(path) ? routesFrom(JSON.parse(gunzipSync(readFileSync(path)).toString())) : null;
for (const detail of ['high', 'low'] as const)
  test(detail + ' LOD through a graded arc and available Helsinki paths at 15 and 60 Hz', () => {
    const car = createValmet({ detail });
    let draws = 0,
      triangles = 0;
    car.group.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      assert.ok(o.geometry.index);
      draws++;
      triangles += o.geometry.index.count / 3;
      assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
      assert.ok(o.geometry.attributes.normal.array.every(Number.isFinite));
    });
    console.log({ detail, draws, triangles, city: !!routes });
    assert.ok(draws <= (detail === 'low' ? 20 : 38));
    if (detail === 'low') assert.equal(car.seats.length, 0);
    const cases:[Route,number][]=[[fixture,42]];
    if(routes)cases.push([routes['13-0'],84],[routes['13-1'],routes['13-1'].length-140]);
    for (const [route,start] of cases) {
      const traces:number[][][] = [];
      for (const hz of [15, 60]) {
        const trace = [];
        for (let i = 0; i <= hz * 5; i++) {
          const s = start + (i * 8) / hz;
          const poses = car.place(route, s);
          if (i === 0) assert.deepEqual(poses, valmetSections(route, s));
          if (route === fixture && i === 0) {
            const trucks = car.group.getObjectsByProperty('name', 'Bogie');
            for (const truck of [trucks[0], trucks[3]]) {
              assert.ok(truck.quaternion.angleTo(new T.Quaternion()) > 0.1);
            }
          }
          car.update({ time: i / hz, weather: 'rain', speed: 8 });
          for (let j = 0; j < 2; j++) {
            const a = car.sections[j],
              b = car.sections[j + 1];
            assert.ok(world(a, a.length / 2).distanceTo(world(b, -b.length / 2)) < 0.003);
            const bellows=a.group.getObjectByName('Bellows');
            assert.ok(bellows instanceof T.Mesh);
            assert.ok(bellows.geometry.attributes.position.array.every(Number.isFinite));
          }
          if (i % (hz / 15) === 0) trace.push(world(car.sections[0], -5.03).toArray());
        }
        traces.push(trace);
      }
      assert.deepEqual(traces[0],traces[1]);
    }
    car.dispose();
  });

test('each gangway meets both decks without overlapping or leaving a step', () => {
  const car = createValmet();
  car.group.updateMatrixWorld(true);
  for (const section of car.sections) {
    for (const sign of [-1, 1]) {
      if (section === car.sections[0] && sign < 0 || section === car.sections[2] && sign > 0) continue;
      for (const offset of [-0.002, 0.002]) {
        const eye = section.group.localToWorld(new T.Vector3(0.13, 1, sign * (section.length / 2 - 0.304 + offset)));
        const hits = new T.Raycaster(eye, new T.Vector3(0, -1, 0), 0, 0.1).intersectObject(car.group);
        assert.equal(hits.length, 1);
        close(hits[0].point.y, 0.91);
      }
    }
  }
  car.dispose();
});
