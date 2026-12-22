import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createMetroTrain, M300_DOOR_WIDTH } from '../web/vehicles/m300/index.js';
import { createCarriage } from '../web/life/metro-passengers/index.js';

const route = { pose: (s: number) => ({ x: s, y: 0.03 * s, z: 0, tx: 1, tz: 0 }) };

for (const stock of ['M100','M200','M300'] as const) for (const quality of ['light', 'high'] as const) {
  test(`${stock} ${quality} riders stay with the car, clear of the doors and both seat cameras`, () => {
    const train = createMetroTrain({stock});
    const riders = createCarriage(quality, 12,stock);
    const scene = new T.Scene();
    scene.add(riders.group);
    train.update(route, 0, 1);
    riders.update(train, 123, 1, true);
    scene.updateMatrixWorld();
    const eyes = [train.seat('left'), train.seat('right')].map((p) => new T.Vector3(p.x, p.y, p.z));
    const point = new T.Vector3();
    assert.equal(riders.group.children.length, 4);
    for (const [i, car] of riders.group.children.entries()) {
      assert.ok(car instanceof T.Mesh);
      assert.ok(car.geometry.attributes.position.count > 0);
      for (let j = 0; j < car.geometry.attributes.position.count; j++) {
        car.getVertexPosition(j, point).applyMatrix4(car.matrixWorld);
        assert.ok(Math.abs(point.z) < 1.49);
        assert.ok(Math.abs(point.z) > 0.37, 'the aisle remains open through the full car');
        for (const eye of eyes) assert.ok(eye.distanceTo(point) > 0.6);
        for (const door of train.geometry.doors.slice(3 * i, 3 * i + 3)) {
          assert.ok(Math.abs(point.x - door) > M300_DOOR_WIDTH / 2);
        }
      }
    }
    const before = riders.group.children[3].position.clone();
    train.update(route, 20);
    riders.update(train, 124, 0, false);
    assert.ok(before.add(new T.Vector3(20, 0.6, 0)).distanceTo(riders.group.children[3].position) < 1e-6);
    riders.dispose();
    assert.equal(scene.children.length, 0);
    train.dispose();
  });
}

test('saloon motion follows the clock across pauses and camera switches', () => {
  const train = createMetroTrain();
  train.update(route, 0);
  const carriage = createCarriage('light', 37);
  const car = carriage.group.children[3];
  assert.ok(car instanceof T.Mesh);
  const sample = (clock: number, inside: boolean) => {
    carriage.update(train, clock, 0, inside);
    const point = new T.Vector3();
    const positions = [];
    for (let i = 0; i < car.geometry.attributes.position.count; i += 17) {
      car.getVertexPosition(i, point);
      positions.push(point.x, point.y, point.z);
    }
    return positions;
  };
  const first = sample(512345, true);
  assert.notDeepEqual(first, sample(512347, true));
  assert.deepEqual(first, sample(512345, false));
  carriage.dispose();
  train.dispose();
});
