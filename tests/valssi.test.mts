import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { Route, routesFrom } from '../web/core/route.js';
import { createValmet } from '../web/vehicles/valmet/index.js';
import {saloonCamera} from '../web/vehicles/saloon/camera.js';
import {foldedUp,valmet as V} from '../web/vehicles/valmet/interior.js';

const context = new Proxy({}, { get: (o, k) => Reflect.get(o,k) ?? (() => {}) });
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}});
const close = (a:number, b:number) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b);
const car = createValmet(), eye = new PerspectiveCamera();
const t = { s: 40, stop: 1, doors: 1, speed: 0, doorSide: 1 };
const routes = [false, true].map(bend => new Route(bend ? 'curve' : 'straight', {
  length:100,first:0,last:100,speed: Array(201).fill(30), stops: [],
  points: Array.from({ length: 201 }, (_, i) => bend
    ? [19 * Math.cos(i / 38), i * .008, 19 * Math.sin(i / 38)] : [0, 0, -i / 2]),
}));
function eyeHeight(p:NonNullable<ReturnType<typeof V.stand>>){
  const pose=V.pose(p);assert.ok(pose);return pose.y;
}
const paths = new URL('../web/city/paths.rc', import.meta.url);
if (existsSync(paths)) {
  const city = routesFrom(JSON.parse(gunzipSync(readFileSync(paths)).toString()));
  routes.push(city['13-0'], city['13-1']);
}
test('every native seat, including sideways folding seats, is aimable and faces into free space', () => {
  assert.equal(V.seats.length, 49);
  assert.equal(V.seats.filter(s => s.fold).length, 3);
  assert.deepEqual(V.seats.map(({ localZ, ...s }) => ({ ...s, z: localZ })), car.seats);
  assert.equal(V.pose(null, 49), null);
  car.place(routes[1], 40);
  car.update();
  car.group.updateMatrixWorld(true);
  for (const [i, s] of V.seats.entries()) {
    const p = V.stand(i);
    assert.ok(p);
    const x = s.x - p.x;
    p.bearing = Math.sign(x) * Math.PI / 2;
    p.pitch = Math.atan2(s.floor + .50 - eyeHeight(p), Math.abs(x));
    const fleet = Array.from({ length: 42 }, (_, k) => 71 + k);
    const n = fleet.find(k => !V.occupied(k, i) && !V.blocked(k, i));
    assert.ok(n!==undefined);
    assert.equal(V.freeSeat(n, i), i);
    assert.equal(V.seatInSight(p, n), i);
    const busy = fleet.find(k => V.occupied(k, i));
    assert.ok(busy!==undefined);
    assert.equal(V.seatInSight(p, busy), -1);
    assert.notEqual(V.freeSeat(busy, i), i);
    assert.ok(saloonCamera(eye, car, V, null, i));
    const g = car.sections[s.section].group;
    const pos = g.worldToLocal(eye.position.clone());
    close(pos.y, s.eyeY);
    assert.ok(Math.abs(pos.x) < .9);
    const dir = eye.getWorldDirection(new Vector3()).transformDirection(g.matrixWorld.clone().invert());
    assert.ok(s.fold ? dir.x > .99 : -dir.z * s.facing > .73);
    if (!s.fold && Math.abs(s.x) > .7) assert.ok(dir.x * Math.sign(s.x) > .6);
    const ray = new Raycaster(eye.position, eye.getWorldDirection(new Vector3()), .001, .18);
    assert.equal(ray.intersectObject(car.group).length, 0, 'blocked seat ' + i);
  }
});
test('native stair treads and floor changes', () => {
  for (const edge of [1.53, 1.79, 2.05]) {
    const before = eyeHeight(V.aisle(edge-.001));
    const after = eyeHeight(V.aisle(edge+.001));
    assert.ok(after > before && after - before < .004);
  }
  for (const d of V.doors) {
    const z = Math.max(V.minZ, d.z);
    const heights = [.99, .75, .5, .19].map(x => V.floorAt({ x, z }));
    assert.deepEqual(heights, d.kind === 'plug' ? Array(4).fill(.39) : [.36, .545, .73, .91]);
  }
  for (const s of [-1, 1]) assert.deepEqual([0, 1.65, 1.9, 2.2, 3.2].map(z => V.floorAt(V.aisle(z * s))),
    [.39, .56, .735, .91, .91]);
});
for (const route of routes) {
  test(route.key + ' five right-hand thresholds, guard, boarding, walking and safe exits', () => {
    car.place(route, t.s);
    const portals = V.portals(route, t);
    assert.equal(portals.length, 5);
    for (const d of portals) {
      const point = car.sections[d.section].group.localToWorld(new Vector3(1.43, 0, d.localZ));
      const p = { ...d.point(1.43), y: d.y + .27, bearing: -Math.PI / 2 - d.yaw };
      close(point.x, p.x); close(point.z, p.z); close(point.y, d.y);
      const q = { ...d.point(1.2), y: p.y };
      V.guardBody(route, t, q, p);
      close(d.project(q).out, 1.38);
      const rider = V.board(route, t, p);
      assert.ok(rider);
      close(rider.bearing, -Math.PI / 2);
      assert.equal(V.beside(rider)?.z, d.z);
      close(V.floorAt(rider), d.sill);
      const ground = { surface: () => ({ y: p.y, kind: 'platform',blocked:false }) };
      const exit = V.landing(route, t, ground, rider.z);
      assert.ok(exit);
      close(d.project(exit).out, 1.73);
      // Something stands a metre before this door. Who leaves the seat takes another one, who walks out does not.
      const beside = (x: number, z: number) => { const q = d.project({ x, z }); return q.out > 2.7 && Math.hypot(q.out - 2.7, q.along) < 2.5; };
      const wall = { surface: (x: number, z: number) => ({ y: p.y, kind: beside(x, z) ? 'lift' : 'platform', blocked: beside(x, z) }) };
      const free = V.landing(route, t, wall, rider.z);
      assert.ok(free);
      assert.ok(Math.abs(d.project(free).along) > 1.5);
      const same = V.landing(route, t, wall, rider.z, true);
      assert.ok(same);
      close(d.project(same).out, 1.73);
      const everywhere = V.landing(route, t, { surface: (x, z) => { const blocked = d.project({ x, z }).out > 2.7; return { y: p.y, kind: blocked ? 'passage' : 'platform', blocked }; } }, rider.z);
      assert.ok(everywhere);
      close(d.project(everywhere).out, 1.73);
      assert.equal(V.landing(route, t, { surface: () => ({ kind: 'platform', blocked: true, y: p.y }) }, rider.z), null);
      for (const change of [{ doors: .5 }, { stop: -1 }, { speed: 1 }, { doorSide: -1 }]) {
        assert.equal(V.board(route, { ...t, ...change }, p), null);
        assert.equal(V.landing(route, { ...t, ...change }, ground, rider.z), null);
      }
      const v = { x: 0, z: 0 };
      for (let k = 0; k < 8; k++) V.stride(rider, v, { forward: 1 }, 1 / 15);
      assert.ok(rider.x < .3);
      for (let k = 0; k < 15; k++) V.stride(rider, v, { forward: -1 }, 1 / 15);
      assert.ok(rider.x >= .99);
    }
  });
  test(route.key + ' both directions at 15/60 Hz through moving joints', () => {
    for (const sign of [-1, 1]) {
      const traces = [15, 60].map(hz => {
        const p = V.aisle(sign === 1 ? V.maxZ : V.minZ, sign === 1 ? 0 : Math.PI);
        const v = { x: 0, z: 0 }, trace = [];
        for (let k = 1; k <= hz * 6; k++) {
          V.stride(p, v, { forward: 1, run: true }, 1 / hz);
          car.place(route, 40 + 4 * k / hz);
          saloonCamera(eye, car, V, p);
          if (k % (hz / 15) === 0) trace.push([p.x, p.z, ...eye.position, ...eye.quaternion]);
        }
        close(p.z, sign === 1 ? V.minZ : V.maxZ);
        assert.ok(trace.flat().every(Number.isFinite));
        return trace;
      });
      assert.deepEqual(traces[0],traces[1]);
    }
  });
}
test('both bellows follow rendered end planes across a graded curve', () => {
  car.place(routes[1], 40);
  car.update();
  for (const [i, z] of [-3.2, 3.2].entries()) {
    const p = V.aisle(z);
    saloonCamera(eye, car, V, p);
    const a = car.sections[i], b = car.sections[i + 1];
    const expected = a.group.localToWorld(new Vector3(p.x, 2.5, a.length / 2 - .304))
      .lerp(b.group.localToWorld(new Vector3(p.x, 2.5, -b.length / 2 + .304)), .5);
    close(expected.distanceTo(eye.position), 0);
  }
  car.dispose();
});

test('the folding seats are up, and nobody can sit there, while all three are free', () => {
  const folding = V.seats.flatMap((s, i) => s.fold ? [i] : []);
  const fleet = Array.from({ length: 42 }, (_, k) => 71 + k), up = fleet.filter(foldedUp);
  assert.ok(up.length > 5 && up.length < 35, `${up.length} trams`);
  for (const n of fleet) for (const [i, s] of V.seats.entries())
    assert.equal(V.blocked(n, i), s.fold && folding.every(k => !V.occupied(n, k)));
  for (const n of up) for (const i of folding) assert.notEqual(V.freeSeat(n, i), i);
});
