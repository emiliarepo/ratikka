import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PerspectiveCamera, Quaternion, Raycaster, Vector3 } from "three";
import { Route, assertPaths, routesFrom, wholeRoutes, type Point, type Bridge, type Section } from "../web/core/route.js";
import { Ground, hydrate, cellKey } from "../web/town/ground/spatial.js";
import { fitBridges, section } from "../web/town/bridges/index.js";
import { dutyRoutes } from "../web/travel/duties.js";
import { readRC } from "../qa/ajot.mjs";
import { createTram } from "../web/vehicles/sparakoff/index.js";
import { floorHeight, steps, sparakoffSections, sparakoffSpec as spec } from "../web/vehicles/sparakoff/spec.js";
import { saloonCamera } from "../web/vehicles/saloon/camera.js";
import { sparakoff as S } from "../web/vehicles/sparakoff/interior.js";
const drawing: Record<PropertyKey, unknown> = new Proxy({}, { get: (target: Record<PropertyKey, unknown>, key) => target[key] ?? (() => drawing) });
Object.defineProperty(globalThis, "document", { value: { createElement: () => ({ getContext: () => drawing }) }, configurable: true });

const close = (a:number, b:number, eps = 1e-7) => assert.ok(Math.abs(a - b) < eps, a + " vs " + b);
/** Points beside each door, worked out from the body rather than from the portals under test. */
function boardingPoints(parts: readonly Section[]) {
  return spec.doors.map(({ section, z }) => {
    const part = parts[section],
      c = Math.cos(part.yaw),
      s = Math.sin(part.yaw),
      u = z * Math.cos(part.pitch),
      y = part.y - z * Math.sin(part.pitch);
    const height = (depth: number) => y + floorHeight(section, 1.35 - depth, z);
    return { x: part.x + 1.35 * c + u * s, y: height(0), z: part.z - 1.35 * s + u * c, height };
  });
}
const stopped = { s: 40, stop: 1, speed: 0, doorSide: 1, doors: 1 };
const curve = new Route("graded bend", {
  length: 160,
  first: 0,
  last: 160,
  speed: Array(321).fill(24),
  stops: [],
  points: Array.from({ length: 321 }, (_, i) => [19 * Math.cos(i / 38), 0.008 * i, 19 * Math.sin(i / 38)]),
});
const dir = fileURLToPath(new URL("../web/city/", import.meta.url));
function fitReady(bridge:Bridge):bridge is Bridge & Parameters<typeof fitBridges>[0][number]{
  return bridge.s0!==undefined&&bridge.s1!==undefined&&bridge.r0!==undefined&&bridge.r1!==undefined&&
    'a' in bridge&&typeof bridge.a==='number'&&'b' in bridge&&typeof bridge.b==='number'&&
    'points' in bridge&&Array.isArray(bridge.points)&&bridge.points.every(
      p=>Array.isArray(p)&&p.length===5&&p.every(Number.isFinite));
}
function packedPaths(){
  if(!existsSync(dir+"paths.rc"))return null;
  const data=wholeRoutes(readRC(dir,"paths"));
  assertPaths(data);
  assert.ok(data.bridges?.every(fitReady));
  return {...data,bridges:fitBridges(data.bridges,data.routes)};
}
const paths=packedPaths();
const routes = paths ? dutyRoutes(routesFrom(paths), paths.turns) : {};
type Vehicle=ReturnType<typeof createTram>;
const local = (car:Vehicle, point:Vector3) => car.sections[0].group.worldToLocal(point.clone());
const velocity = () => ({ x: 0, z: 0 });
const ray = (car:Vehicle, eye:Vector3, direction:Vector3, far:number) =>
  new Raycaster(eye, direction, 0.001, far).intersectObject(car.group);
const checkHead = (car:Vehicle, eye:PerspectiveCamera, clearance = 0.105) => {
  for (const axis of [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ] as Point[])
    for (const side of [-1, 1]) {
      const dir = new Vector3(...axis)
        .multiplyScalar(side)
        .transformDirection(car.sections[0].group.matrixWorld);
      assert.equal(
        ray(car, eye.position, dir, clearance).length,
        0,
        "obstructed at " + local(car, eye.position).toArray(),
      );
    }
};

test("24 visible cushions retain mesh order and support sitting, looking and standing", () => {
  const car = createTram(),
    eye = new PerspectiveCamera();
  assert.equal(S.seats.length, 24);
  assert.deepEqual(
    S.seats.map(({ localZ, ...s }) => ({ ...s, z: localZ })),
    car.seats,
  );
  assert.equal(S.stand(24), null);
  assert.equal(S.freeSeat(175, 99), 0);
  assert.equal(saloonCamera(eye, car, S, null, 24), false);
  assert.equal(saloonCamera(eye, car, S, null), false);
  car.place(curve, 40);
  for (const [i, s] of S.seats.entries()) {
    const p = S.stand(i);
    assert.ok(p);
    const x = s.x - p.x;
    p.bearing = (Math.sign(x) * Math.PI) / 2;
    p.pitch = Math.atan2(s.floor + 0.5 - (S.pose(p)?.y??NaN), Math.abs(x));
    assert.equal(S.seatInSight(p, 175), i);
    assert.equal(S.freeSeat(175, i), i);
    assert.equal(S.occupied(175, i), false);
    assert.ok(saloonCamera(eye, car, S, p));
    const hit = ray(car, eye.position, eye.getWorldDirection(new Vector3()), 2)[0];
    assert.ok(hit, "missed cushion " + i);
    const point = local(car, hit.point);
    close(point.x, s.x, 0.03);
    close(point.z, s.z);
    close(point.y, 1.3575, 1e-5);
    assert.ok(saloonCamera(eye, car, S, null, i));
    const position = local(car, eye.position);
    close(position.x, s.x);
    close(position.y, s.eyeY);
    close(position.z, s.z - 0.055 * s.facing);
    checkHead(car, eye);
    const direction = eye.getWorldDirection(new Vector3());
    assert.equal(ray(car, eye.position, direction, 0.28).length, 0, "blocked seat " + i);
    direction.transformDirection(car.sections[0].group.matrixWorld.clone().invert());
    assert.ok(-direction.z * s.facing > 0.73);
    if (Math.abs(s.x) > 0.7) assert.ok(direction.x * Math.sign(s.x) > 0.6);
    const original = eye.quaternion.clone();
    assert.ok(saloonCamera(eye, car, S, null, i, { yaw: 0.5, pitch: -0.3 }));
    close(local(car, eye.position).distanceTo(position), 0);
    assert.ok(original.angleTo(eye.quaternion) > 0.5);
    p.pitch = 0;
    assert.equal(S.seatInSight(p, 175), -1);
  }
  car.dispose();
});

test("both physical stair wells match their rubber treads and ease the eye at each edge", () => {
  const car = createTram();
  car.update({ doors: 1 });
  car.group.updateMatrixWorld(true);
  for (const d of S.doors) {
    for (const { x, top, edge } of steps) {
      const hits = ray(car, new Vector3(x, 1, d.z), new Vector3(0, -1, 0), 1);
      close(hits[0].point.y, top, 1e-6);
      close(S.floorAt({ x, z: d.z }), top);
      const eye = (x:number) => {const pose=S.pose(S.aisle(d.z,0,0,x));assert.ok(pose);return pose.y;};
      assert.ok(eye(edge - 0.001) > eye(edge + 0.001));
      assert.ok(eye(edge - 0.001) - eye(edge + 0.001) < 0.003);
    }
    close(S.floorAt({ z: d.z, x: 0.35 }), 0.86);
    close(S.floorAt({ z: d.z, x: 0.99 }), d.sill);
    close(S.floorAt({ z: 0, x: 0.99 }), 0.872);
  }
  car.dispose();
});

test("bench ends, WC, cab partition, standing shelf, poles and bar remain solid", () => {
  const car = createTram(),
    eye = new PerspectiveCamera();
  car.place(curve, 40);
  const shove = (z:number, right:number) => {
    const p = S.aisle(z),
      v = velocity();
    for (let i = 0; i < 15; i++) S.stride(p, v, { right, run: true }, 1 / 15);
    saloonCamera(eye, car, S, p);
    checkHead(car, eye);
    return p.x;
  };
  for (const { z } of S.seats) {
    assert.ok(shove(z, -1) > 0.09);
    assert.ok(shove(z, 1) < 0.41);
  }
  for (const z of [-3.54, -1.77, 0, 1.77, 3.54]) {
    assert.ok(shove(z, -1) >= 0.15);
    assert.ok(shove(z, 1) <= 0.345);
  }
  assert.ok(shove(-4.22, -1) > 0.17);
  assert.ok(shove(-4.93, -1) > 0.2);
  assert.ok(shove(4.17, 1) < 0.47);
  for (const z of [4.23, 4.444, 4.658, 5.245, 5.67]) {
    const reach = shove(z, -1) + 0.243;
    assert.ok(reach >= 0.2 && reach < 0.36, "bar lip reach " + reach);
  }
  car.dispose();
});

for (const route of [curve, ...Object.values(routes).filter((r) => r.key.startsWith("12-"))]) {
  test(route.key + " | thresholds, guard, boarding, steps, exits and interlocks", () => {
    const car = createTram(),
      eye = new PerspectiveCamera();
    const t = { ...stopped, s: route.first + 40 };
    const parts = car.place(route, t.s);
    car.update(t);
    car.group.updateMatrixWorld(true);
    const doors = S.portals(route, t);
    assert.equal(doors.length, 2);
    for (const [i, d] of doors.entries()) {
      const target = boardingPoints(parts)[i];
      close(d.project(target).out, 1.35);
      close(target.height(1.05), d.y + 0.86);
      const p = { ...d.point(1.43, 0.07), y: d.y + 0.27, bearing: -Math.PI / 2 - d.yaw, pitch: -0.23 };
      const world = car.sections[0].group.localToWorld(new Vector3(1.43, 0, d.z + 0.07));
      close(p.x, world.x);
      close(p.z, world.z);
      close(d.project(p).along, 0.07);
      const pushed = { ...p, ...d.point(1.19) };
      S.guardBody(route, t, pushed, p);
      close(d.project(pushed).out, 1.38);
      const ground = { surface: () => ({ kind: "platform", y: p.y, blocked: false }) };
      const exit = S.landing(route, t, ground, d.z);
      assert.ok(exit);
      close(d.project(exit).out, 1.73);
      close(d.project(exit).along, 0);
      close(exit.bearing, Math.PI / 2 - d.yaw);
      for (const change of [
        { speed: 0.1 },
        { speed: -1 },
        { doors: 0.77 },
        { doorSide: -1 },
        { stop: -1 },
        { flip: true, doorSide: -1 },
      ]) {
        assert.equal(S.board(route, { ...t, ...change }, p), null);
        assert.equal(S.landing(route, { ...t, ...change }, ground, d.z), null);
      }
      for (const change of [{ blocked: true }, { kind: "road" }, { y: d.y + 2 }]) {
        assert.equal(S.landing(route, t, { surface: () => ({ ...ground.surface(), ...change }) }, d.z), null);
      }
      assert.equal(S.board(route, t, { ...p, ...d.point(-1.6) }), null);
      assert.equal(S.board(route, t, { ...p, y: p.y + 2 }), null);
      for (const hz of [15, 60]) {
        const rider = S.board(route, t, p),
          v = velocity();
        assert.ok(rider);
        close(rider.bearing, -Math.PI / 2);
        close(rider.pitch, p.pitch);
        close(rider.z, d.z + 0.07);
        close(S.floorAt(rider), d.sill);
        const floors = new Set([S.floorAt(rider)]);
        for (let j = 0; j < hz; j++) {
          S.stride(rider, v, { forward: 1 }, 1 / hz);
          floors.add(S.floorAt(rider));
          saloonCamera(eye, car, S, rider);
          if (j % 4 === 0) checkHead(car, eye);
        }
        assert.deepEqual([...floors], [...steps.map((s) => s.top).reverse(), 0.86]);
        assert.ok(rider.x <= 0.35);
        for (let j = 0; j < hz; j++) S.stride(rider, v, { forward: -1 }, 1 / hz);
        assert.ok(rider.x >= 0.99 && v.x > 0);
        assert.equal(S.beside(rider,1)?.z, d.z);
        assert.equal(S.beside(rider, -1), undefined);
      }
    }
    car.dispose();
  });

  test(route.key + " | both walking directions and seated views agree at 15 and 60 Hz", () => {
    const car = createTram(),
      eye = new PerspectiveCamera();
    for (const sign of [-1, 1]) {
      const traces = [15, 60].map((hz) => {
        const p = S.aisle(sign === 1 ? S.maxZ : S.minZ, sign === 1 ? 0 : Math.PI),
          v = velocity();
        const trace = [];
        for (let k = 1; k <= hz * 4; k++) {
          const s = route.first + 40 + (8 * k) / hz;
          S.stride(p, v, { forward: 1, run: true }, 1 / hz);
          const parts = car.place(route, s);
          car.update({ time: k / hz, speed: 8 });
          assert.deepEqual(parts, sparakoffSections(route, s));
          assert.ok(saloonCamera(eye, car, S, p));
          const localEye = local(car, eye.position);
          close(localEye.x, p.x);
          close(localEye.z, p.z);
          if (k % (hz / 15) === 0) {
            const standing = [p.x, p.z, ...eye.position, ...eye.quaternion];
            const index = ((k * 15) / hz) % spec.seats;
            assert.ok(saloonCamera(eye, car, S, null, index));
            const pose = S.pose(null, index);
            assert.ok(pose);
            const rotation = car.sections[0].group
              .getWorldQuaternion(new Quaternion())
              .invert()
              .multiply(eye.quaternion);
            const direction = new Vector3(0, 0, -1).applyQuaternion(rotation);
            close(direction.y, Math.sin(pose.pitch));
            close(direction.x, -Math.sin(pose.yaw) * Math.cos(pose.pitch));
            trace.push([...standing, ...eye.position, ...eye.quaternion]);
          }
        }
        close(p.z, sign === 1 ? S.minZ : S.maxZ);
        assert.ok(trace.flat().every(Number.isFinite));
        return trace;
      });
      assert.deepEqual(traces[0],traces[1]);
    }
    car.dispose();
  });
}

if (paths)
  test("both door landings on actual right-hand platforms, no left-hand service", () => {
    const ground = new Ground(JSON.parse(readFileSync(dir + "city.json","utf8")), paths, section);
    let count = 0,
      left = 0;
    for (const route of Object.values(routes))
      for (const [stop, p] of route.stops.entries()) {
        const t = { s: p.s, stop, doorSide: p.side, speed: 0, doors: 1 };
        const doors = S.portals(route, t);
        if (p.side === -1) {
          assert.equal(doors.length, 0);
          left++;
          continue;
        }
        for (const d of doors) {
          const a = d.point(2.1),
            cell = cellKey(a.x, a.z);
          if (!ground.tiles.has(cell)) ground.tiles.set(cell, hydrate(readRC(dir, "tiles/" + cell)));
          const label = route.key + " " + p.code + " " + d.z;
          const surface = ground.surface(a.x, a.z, d.y + d.sill);
          assert.equal(surface.kind, "platform", label);
          assert.equal(surface.blocked, false, label);
          assert.equal(S.entrance(route, t, { ...a, y: surface.y })?.d.z, d.z, label);
          const b = S.landing(route, t, ground, d.z);
          assert.ok(b, label);
          close(d.project(b).along, 0);
          count++;
        }
      }
    console.log({ thresholds: count, leftHandStops: left });
    assert.ok(count > 0);
  });

test("one continuous walk from either platform through the car to the other doorway", () => {
  const car = createTram(),
    eye = new PerspectiveCamera();
  car.place(curve, 40);
  car.update(stopped);
  car.group.updateMatrixWorld(true);
  for (const [a, b] of [S.portals(curve, stopped), S.portals(curve, stopped).reverse()]) {
    const traces = [15, 60].map((hz) => {
      const p = S.board(curve, stopped, { ...a.point(1.43), y: a.y + 0.27, bearing: -a.yaw - Math.PI / 2 });
      assert.ok(p);
      const walker=p,v=velocity(),trace:number[][]=[];
      const tick = (input:Parameters<typeof S.stride>[2]) => {
        S.stride(walker, v, input, 1 / hz);
        saloonCamera(eye, car, S, walker);
        trace.push([walker.x, walker.z, ...eye.position]);
      };
      for (let i = 0; i < hz; i++) tick({ forward: 1 });
      for (let i = 0; i < hz; i++) tick({});
      p.bearing = b.z > 0 ? Math.PI : 0;
      for (let i = 0; i < hz * 8 && S.beside(p)?.z !== b.z; i++) tick({ forward: 1 });
      assert.equal(S.beside(p)?.z, b.z);
      for (let i = 0; i < hz; i++) tick({});
      p.bearing = Math.PI / 2;
      for (let i = 0; i < hz; i++) tick({ forward: 1 });
      assert.ok(p.x >= 0.99 && v.x > 0);
      assert.equal(S.beside(p)?.z, b.z);
      const ground = {
        surface: (x:number, z:number) => ({
          kind: "platform",
          y: b.y + 0.27,
          blocked: Math.abs(b.project({ x, z }).along) > 0.3,
        }),
      };
      assert.ok(S.landing(curve, stopped, ground, p.z));
      assert.equal(S.landing(curve, stopped, ground, a.z), null);
      return trace;
    });
    for (const trace of traces) assert.ok(trace.flat().every(Number.isFinite));
    close(traces[0][traces[0].length-1][1],traces[1][traces[1].length-1][1],0.12);
  }
  car.dispose();
});

test("the single driving eye stays ahead of the latched gate during a reverse shunt", () => {
  const car = createTram(), eye = new PerspectiveCamera();
  car.place(curve, 42);
  car.cabView(eye);
  const position = eye.position.clone(), rotation = eye.quaternion.clone();
  close(local(car, position).distanceTo(car.driverEye.position), 0);
  assert.equal(ray(car, position, eye.getWorldDirection(new Vector3()), .75).length, 0);
  car.update({reverse:true});
  car.cabView(eye);
  close(position.distanceTo(eye.position), 0);
  close(rotation.angleTo(eye.quaternion), 0);
  car.dispose();
});
