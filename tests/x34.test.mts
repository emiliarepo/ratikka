import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { HEAD } from '../web/core/rail.js';
import * as T from 'three';
import { createX34, x34Sections } from '../web/vehicles/x34/index.js';
import { instruments } from '../web/vehicles/desk/parts.js';
import { saloonCamera } from '../web/vehicles/saloon/camera.js';
import { Route, routesFrom } from '../web/core/route.js';
import { valmetLine } from '../web/vehicles/stock.js';
import { Levels, levelPaths } from '../web/town/ground/spatial.js';
import { articulation, sectionPoint, x34Spec as spec } from '../web/vehicles/x34/spec.js';
import { x34 as walk } from '../web/vehicles/x34/interior.js';

const path = new URL('../web/city/paths.rc', import.meta.url);
const data: unknown = existsSync(path) ? JSON.parse(gunzipSync(readFileSync(path)).toString()) : null;
const routes = data ? routesFrom(data) : null;
const arc = new Route('arc', {
  length: 160,
  first: 0,
  last: 160,
  stops: [],
  points: Array.from({ length: 321 }, (_, i) => [15 * Math.cos(i / 30), i * 0.011, 15 * Math.sin(i / 30)]),
  speed: Array(321).fill(25),
});
const close = (x: number, y: number, tol = 1e-6) => assert.ok(Math.abs(x - y) < tol, `${x} vs ${y}`);

test('X34 continuous floor, seating and walk in both directions', () => {
  close(
    spec.lengths.reduce((a, b) => a + b),
    spec.length,
  );
  assert.equal(walk.seats.length, spec.seats);
  for (const [i, s] of walk.seats.entries()) {
    const pose = walk.pose(null, i);
    assert.ok(pose && walk.stand(i));
    close(pose.y, s.floor + 1.18);
    assert.ok(s.x < 0 || walk.doors.every((d) => Math.abs(s.z - d.z) > d.width / 2 + 0.19));
  }
  for (const z of spec.bogies) close(walk.floorAt({ x: 0, z }), 0.52);
  for (const d of walk.doors) {
    close(walk.floorAt({ x: 1, z: d.z }), 0.36);
    assert.ok(walk.beside(d, 1));
    assert.equal(walk.beside(d, -1), undefined);
  }
  for (const hz of [15, 60])
    for (const dir of [-1, 1]) {
      const p = walk.aisle(dir * 20),
        v = { x: 0, z: 0 };
      for (let i = 0; i < hz * 18; i++) {
        const prev = walk.pose(p)!;
        walk.stride(p, v, { forward: dir }, 1 / hz);
        assert.ok(Math.abs(walk.pose(p)!.y - prev.y) < 0.45 / hz);
      }
      close(p.z, dir === 1 ? walk.minZ : walk.maxZ);
    }
});

test('X34 curved boarding, right side and rest interlocks', () => {
  const t = { s: 80, doors: 1, doorSide: 1, stop: 0, speed: 0 };
  const { parts } = articulation(arc, 80);
  const points = spec.doors.map(({ section, z }) => sectionPoint(parts[section], 1.35, z));
  for (const [i, d] of walk.portals(arc, t).entries()) {
    const p = { ...d.point(1.35), y: d.y + 0.27 };
    close(points[i].x, p.x);
    close(points[i].z, p.z);
    const inside = walk.board(arc, t, p);
    assert.ok(inside && walk.beside(inside) === walk.doors[i]);
    for (const change of [{ doorSide: -1 }, { doors: 0.5 }, { speed: 1 }, { stop: -1 }])
      assert.equal(walk.board(arc, { ...t, ...change }, p), null);
  }
});

test('X34 landing and boarding on packed city platforms', { skip: !routes }, () => {
  assert.ok(routes && levelPaths(data));
  const levels = new Levels({ platforms: data.platforms, bridges: [] });
  const ground = {
    surface: (x: number, z: number, y: number) => levels.at(x, z, y) ?? { kind: 'void', blocked: true, y },
  };
  for (const route of Object.values(routes)) {
    if (!valmetLine(route.line)) {
      assert.ok(route.line === '12' || route.line === '15' || route.vehicle === 'sm5', route.key);
      continue;
    }
    for (const [stop, { s, side: doorSide }] of route.stops.entries()) {
      assert.equal(doorSide, 1);
      const t = { s, doorSide, stop, doors: 1, speed: 0 };
      for (const d of walk.doors) {
        const p = walk.landing(route, t, ground, d.z);
        assert.ok(p, route.key + ' ' + stop);
        const rider = walk.board(route, t, p);
        assert.ok(rider && walk.beside(rider));
        assert.equal(walk.beside(rider), d, route.key + ' ' + stop + ' door ' + d.z);
      }
    }
  }
});

test('X34 chord, lateral swing and longitudinal overhang at metre intervals', { skip: !routes }, () => {
  assert.ok(routes);
  let lateral = 0,
    longitudinal = 0,
    worstPivot = 0,
    samples = 0;
  for (const key of ['2-0', '2-1', '3-0', '3-1', '4-0', '4-1', '10-0', '10-1']) {
    const route = routes[key];
    for (let s = route.first; s <= route.last; s++) {
      samples++;
      const { parts, stations } = articulation(route, s);
      for (const [j, z] of spec.bogies.entries()) {
        const i = [0, 1, 1, 2][j];
        const pin = sectionPoint(parts[i], 0, z - walk.centres[i]),
          rail = route.pose(stations[j]);
        worstPivot = Math.max(worstPivot, Math.hypot(pin.x - rail.x, pin.y - rail.y, pin.z - rail.z));
      }
      for (const i of [0, 2]) {
        const sign = i - 1,
          tip = sectionPoint(parts[i], 0, (sign * spec.lengths[i]) / 2);
        const at = s - (sign * spec.length) / 2,
          rail = route.nearest(tip.x, tip.z, at - 4, at + 4);
        lateral = Math.max(lateral, rail.distance);
        longitudinal = Math.max(longitudinal, Math.abs(rail.s - at));
      }
    }
  }
  console.log({ samples, worstPivot, lateral, longitudinal });
  assert.ok(worstPivot < 0.003);
  assert.ok(lateral < 1.2 && longitudinal < 0.4);
});

const noop = () => {};
const context = new Proxy(
  { createLinearGradient: () => ({ addColorStop: noop }) },
  {
    get: (target, key) => Reflect.get(target, key) ?? noop,
  },
);
Object.defineProperty(globalThis, 'document', {
  configurable: true,
  value: { createElement: () => ({ getContext: () => context }) },
});
test('X34 fleet, seat eyes, cab, rain and reverse lights', () => {
  assert.throws(() => createX34({ number: 402 }), RangeError);
  assert.throws(() => createX34({ number: 473 }), RangeError);
  assert.throws(() => Reflect.apply(createX34, null, [{ detail: 'medium' }]), RangeError);
  const car = createX34(),
    eye = new T.PerspectiveCamera();
  car.group.updateMatrixWorld();
  const ray = new T.Raycaster();
  ray.far = 0.19;
  assert.equal(car.seats.length, spec.seats);
  for (const [j, seat] of car.seats.entries()) {
    close(walk.seats[j].localZ, seat.z);
    assert.ok(saloonCamera(eye, car, walk, null, j));
    close(eye.position.y, walk.seats[j].eyeY);
    close(eye.position.x, seat.x);
    assert.ok(Math.abs(eye.position.z - walk.seats[j].z) < 0.06);
    ray.set(eye.position, eye.getWorldDirection(new T.Vector3()));
    assert.equal(ray.intersectObject(car.group).length, 0, 'obstructed seat ' + j);
  }
  const desk = instruments(car.sections[0]),
    lever = desk?.parts.find((part) => part.action === 'lever');
  assert.ok(lever);
  const rest = lever.bounds.clone();
  car.update({ traction: 1 });
  assert.ok(lever.bounds.min.z < rest.min.z);
  car.update({ brake: 1 });
  assert.ok(lever.bounds.min.z > rest.min.z);
  car.update();
  assert.ok(lever.bounds.equals(rest));
  car.cabView(eye);
  const head = car.group.getObjectByName('head'),
    wipe = car.group.getObjectByName('Wiper');
  assert.ok(head instanceof T.Mesh && head.material instanceof T.MeshBasicMaterial);
  assert.ok(wipe instanceof T.Mesh && wipe.geometry instanceof T.BufferGeometry);
  const white = head.material.color.getHex(),
    pos = wipe.geometry.attributes.position;
  const parked = pos.getX(14);
  const cab = eye.position.clone();
  car.update({ reverse: true, weather: 'rain', time: 0.52 });
  car.cabView(eye);
  close(cab.distanceTo(eye.position), 0);
  assert.notEqual(head.material.color.getHex(), white);
  assert.notEqual(parked, pos.getX(14));
  car.update({ time: 3 });
  close(parked, pos.getX(14));
  car.dispose();
});

test('X34 sightlines through moving leaves and foot contact on rendered ramps', () => {
  const car = createX34(),
    eye = new T.PerspectiveCamera(),
    ray = new T.Raycaster();
  car.group.updateMatrixWorld();
  ray.far = 2;
  for (let z = walk.minZ; z < walk.maxZ; z += 0.05) {
    saloonCamera(eye, car, walk, walk.aisle(z));
    ray.set(eye.position, new T.Vector3(0, -1, 0));
    const hit = ray.intersectObject(car.group)[0];
    assert.ok(hit, 'missing floor at ' + z);
    close(hit.distance, 1.59, 0.009);
  }
  ray.far = 0.7;
  for (const doors of [0, 1, 0]) {
    car.update({ doors });
    car.group.updateMatrixWorld();
    for (const d of walk.doors)
      for (const offset of [-0.16, 0, 0.16]) {
        ray.set(new T.Vector3(1.54, 1.52, d.z + offset), new T.Vector3(-1, 0, 0));
        assert.equal(ray.intersectObject(car.group).length === 0, doors === 1, 'door ' + d.z);
      }
  }
  car.dispose();
});

for (const detail of ['low', 'high'] as const)
  test('X34 ' + detail + ' model geometry and motion', () => {
    const car = createX34({ detail });
    let draws = 0,
      triangles = 0;
    car.group.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const mesh: T.Mesh = o;
      if (!mesh.layers.mask) return;
      assert.ok(mesh.geometry.index);
      for (const a of Object.values(mesh.geometry.attributes)) assert.ok(a.array.every(Number.isFinite));
      draws++;
      triangles += Math.min(mesh.geometry.index.count, mesh.geometry.drawRange.count) / 3;
    });
    console.log({ detail, draws, triangles });
    const wheels = car.group.getObjectsByProperty('name', 'Bogie');
    assert.equal(wheels.length, 4);
    for (const [i, w] of wheels.entries()) {
      close(w.getWorldPosition(new T.Vector3()).z, spec.bogies[i]);
      // The flanges hang in the grooves of the rails.
      close(new T.Box3().setFromObject(w, true).min.y, HEAD.y - 0.016);
    }
    const leaves = car.group.getObjectsByProperty('name', 'Door');
    assert.equal(leaves.length, 8);
    const print = car.group.getObjectByName('print');
    assert.ok(print instanceof T.Mesh && print.material instanceof T.MeshBasicMaterial && print.material.map);
    const atlas = print.material.map,
      version = atlas.version;
    car.update({ doors: 1, doorSide: -1 });
    assert.ok(leaves.every((l) => l.position.length() === 0));
    car.update({ doors: 0.15, doorSide: 1 });
    assert.ok(leaves.every((l) => l.position.x > 0.09 && l.position.z === 0));
    car.update({ doors: 1, wireHeight: 5.82, line: '10', destination: 'Pikku Huopalahti' });
    assert.ok(atlas.version > version);
    for (const leaf of leaves) assert.ok(Math.abs(leaf.position.z) > 0.75);
    // Without the shut doors, which are not drawn now.
    const bounds = new T.Box3();
    car.group.updateMatrixWorld(true);
    car.group.traverse((o) => {
      if (!(o instanceof T.Mesh) || !o.layers.mask || !(o.geometry instanceof T.BufferGeometry)) return;
      const { index, drawRange, attributes } = o.geometry,
        v = new T.Vector3();
      assert.ok(index);
      for (let i = drawRange.start; i < Math.min(index.count, drawRange.start + drawRange.count); i++)
        bounds.expandByPoint(v.fromBufferAttribute(attributes.position, index.getX(i)).applyMatrix4(o.matrixWorld));
    });
    close(bounds.max.y, 5.82, 0.003);
    close(bounds.max.z - bounds.min.z, spec.length, 0.004);
    car.update({ doors: 0 });
    assert.ok(leaves.every((l) => l.position.length() === 0));
    const cases: [Route, number][] = [[arc, 43]];
    if (routes)
      cases.push([routes['4-0'], 1180], [routes['4-1'], 6714], [routes['2-0'], 780], [routes['3-1'], 2077]);
    const eye = new T.PerspectiveCamera();
    for (const [route, start] of cases) {
      const traces: number[][][] = [];
      for (const hz of [15, 60]) {
        const trace = [];
        for (let j = 0; j <= hz * 5; j++) {
          const s = start + (8 * j) / hz;
          const parts = car.place(route, s);
          if (!j) assert.deepEqual(parts, x34Sections(route, s));
          car.update({ weather: 'rain', time: j / hz, speed: 8 });
          for (const i of [0, 1]) {
            const a = car.sections[i],
              b = car.sections[i + 1];
            const pin = a.group.localToWorld(new T.Vector3(0, 0, a.length / 2));
            close(pin.distanceTo(b.group.localToWorld(new T.Vector3(0, 0, -b.length / 2))), 0, 0.003);
            const bellows = a.group.getObjectByName('Bellows');
            assert.ok(bellows instanceof T.Mesh && bellows.geometry instanceof T.BufferGeometry);
            assert.ok(bellows.geometry.attributes.position.array.every(Number.isFinite));
          }
          if (j % (hz / 15) === 0) {
            car.cabView(eye);
            trace.push(eye.position.toArray());
            saloonCamera(eye, car, walk, walk.aisle(-4.65));
            trace.push(eye.position.toArray());
          }
        }
        traces.push(trace);
      }
      assert.deepEqual(traces[0], traces[1]);
    }
    let disposed = 0;
    atlas.addEventListener('dispose', () => disposed++);
    car.dispose();
    assert.equal(disposed, 1);
  });
