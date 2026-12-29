import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { BufferAttribute, Vector3, Group, Mesh, MeshBasicMaterial } from "three";
import { createTram } from "../web/vehicles/sparakoff/index.js";
import { routesFrom } from "../web/core/route.js";
import { Cab, FixedClock } from "../web/travel/drive.js";
const drawing: Record<PropertyKey, unknown> = new Proxy({}, { get: (target: Record<PropertyKey, unknown>, key) => target[key] ?? (() => drawing) });
Object.defineProperty(globalThis, "document", { value: { createElement: () => ({ getContext: () => drawing }) }, configurable: true });
const near = (a:number, b:number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
const parts = (tram:ReturnType<typeof createTram>, name:string) => tram.group.getObjectsByProperty("name", name);
const counts={high:0,low:0};
for (const detail of ["high", "low"] as const)
  test(detail + " rigid HM V, kinematics and resource ownership", () => {
    const tram = createTram({
      detail,
      line: "12",
      destination: "Rautatientori",
      fleetNumber: 638,
    });
    assert.equal(tram.fleetNumber, 175);
    assert.equal(tram.sections.length, 1);
    near(tram.length, 13.5);
    assert.equal(tram.seats.length, detail === "high" ? 24 : 0);
    if (detail === "high") {
      assert.equal(tram.seats.filter((p) => p.x < 0).length, 16);
      assert.equal(tram.seats.filter((p) => p.facing === 1).length, 12);
    }
    assert.equal(parts(tram, "door").length, 4);
    assert.equal(parts(tram, "vent").length, 4);
    let geometries = 0,
      triangles = 0,
      disposed = 0;
    tram.group.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      assert.ok(o.geometry.index);
      geometries++;
      triangles += o.geometry.index.count / 3;
      for (const a of Object.values(o.geometry.attributes)){
        assert.ok(a instanceof BufferAttribute);
        assert(a.array.every(Number.isFinite));
      }
      o.geometry.addEventListener("dispose", () => disposed++);
    });
    counts[detail] = triangles;
    console.log({ detail, geometries, triangles });
    if (detail === "low") assert(triangles < counts.high / 4);
    const part = (name:string) => parts(tram, name)[0];
    tram.update({ doors: 1, doorSide: -1, wireHeight: 4.7 });
    near(part("door").rotation.y, 0);
    for (const wireHeight of [4.5, 5.5, 6.1]) {
      tram.update({
        doors: 1,
        windows: 1,
        wireHeight,
        speed: 30 / 3.6,
        reverse: true,
        night: 1,
        weather: "rain",
        time: 1.65 / 4,
      });
      near(part("contact").position.y, wireHeight);
      near(part("wiper").rotation.z, 0);
      for (const g of parts(tram, "door"))
        assert(
          g.localToWorld(new Vector3(0, 0, -0.55 * Math.sign(g.rotation.y))).x <
            0.58,
        );
      for (const g of parts(tram, "vent")) assert(g.rotation.z > 0.4);
      const upper = part("upper"),
        lower = part("lower");
      near(
        lower.localToWorld(new Vector3(0, 0, -1.72)).distanceTo(upper.position),
        0,
      );
      near(
        upper
          .localToWorld(new Vector3(0, 0, 1.72))
          .distanceTo(part("contact").position),
        0,
      );
      const head=part("head");
      assert.ok(head instanceof Mesh&&head.material instanceof MeshBasicMaterial);
      assert.equal(head.material.color.getHex(),0xff293a);
    }
    tram.update();
    near(part("door").rotation.y, 0);
    near(part("vent").rotation.z, 0);
    new Group().add(tram.group);
    tram.dispose();
    assert.equal(disposed, geometries);
    assert.equal(tram.group.parent, null);
  });
const file = new URL("../web/city/paths.rc", import.meta.url);
if (existsSync(file)) {
  const routes = routesFrom(JSON.parse(gunzipSync(readFileSync(file)).toString()));
  for (const key of ["12-0", "12-1"])
    for (const detail of ["high", "low"] as const)
      test(key + " " + detail + " at 15 and 60 Hz", () => {
        function run(hz:number) {
          const tram = createTram({ detail }),
            route = routes[key],
            clock = new FixedClock(),
            cab = new Cab(route, route.first + 30);
          const frames = [];
          for (let i = 1; i <= hz * 10; i++) {
            clock.add(1 / hz, (dt) =>
              cab.step(dt, i <= hz * 4 ? { power: 0.85 } : { brake: 1 }),
            );
            tram.place(route, cab.s);
            const b = tram.sections[0].group;
            tram.update({ ...cab, time: i / hz, weather: "rain" });
            if (i % hz === 0){
              const wiper=tram.group.getObjectByName("wiper");
              assert.ok(wiper);
              frames.push([
                cab.s,
                cab.speed,
                ...b.localToWorld(tram.driverEye.position.clone()).toArray(),
                wiper.rotation.z,
              ]);
            }
          }
          assert(frames[3][1] > 1);
          near(frames[frames.length-1][1], 0);
          tram.dispose();
          return frames;
        }
        assert.deepEqual(run(15), run(60));
      });
}
