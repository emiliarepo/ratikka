import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createCrowd, type CrowdFrame } from '../web/metro/crowd/index.js';
import { cast, pose } from '../web/metro/crowd/cast.js';
import type { Station } from '../web/metro/stations/index.js';

const station: Station = {
  id: '1000104',
  fi: 'Helsingin yliopisto',
  sv: 'Helsingfors universitet',
  platform: [
    [0, -22, 14],
    [120, -22, 13],
    [120, -22, -13],
    [0, -22, -14],
  ],
  entrances: [{ id: 'a', label: 'A', x: 10, y: 0, z: 0, landing: [10, -22, 9.9] }],
};
const obstacles = [{ stationId: station.id, x: 86, z: -9, radius: 1 }];
const frame: CrowdFrame = { clock: 32400, eye: { x: 60, y: -20.4, z: 9 }, inside: false, stops: [] };

test('Both directions keep the boarding strip, landing and furniture clear throughout a walk', () => {
  const seen = new Set<string>();
  for (let seed = 0; seed < 64; seed++) {
    for (const platform of cast(station, obstacles, true, seed)) {
      const { people, side, at } = platform;
      if (!people.some((p) => p.role.kind === 'scene')) seen.add('quiet');
      for (const p of people) {
        if (p.role.kind === 'scene') seen.add(p.role.act);
        for (let i = 0; i < 360; i++) {
          const m = pose(p, i / 4, side, 1);
          const [x, y, z] = at(m.x, p.inset);
          assert.equal(y, -22);
          assert.ok(Math.abs(z) < 14 - x / 120 - 2.3);
          assert.ok(Math.hypot(x - 10, z - 9.9) > 2.5);
          assert.ok(Math.hypot(x - 86, z + 9) > 1.5);
          if (p.role.kind === 'wait') {
            assert.ok(z * side > 0);
            assert.ok(side * Math.cos(platform.heading + m.turn) > 0.9);
          }
        }
      }
    }
  }
  assert.equal(seen.size, 11);
});

for (const quality of ['light', 'high'] as const) {
  test(quality + ' keeps poses stable across seeks, redraws and station culling', () => {
    const crowd = createCrowd([station], obstacles, quality, 15);
    const scene = new T.Scene();
    scene.add(crowd.group);
    function snapshot(input: CrowdFrame) {
      crowd.update(input);
      const meshes: number[][] = [];
      crowd.group.traverseVisible((mesh) => {
        if (!(mesh instanceof T.InstancedMesh)) return;
        assert.ok(mesh.count <= mesh.instanceMatrix.count);
        const data = Array.from<number>(mesh.instanceMatrix.array.slice(0, mesh.count * 16));
        assert.ok(data.every(Number.isFinite));
        meshes.push(data);
      });
      return meshes;
    }
    const original = snapshot(frame);
    assert.ok(original.length > 0 && original.length <= 6);
    const open = snapshot({ ...frame, stops: [{ station: station.id, direction: 0, seconds: 10, doors: 1 }] });
    assert.notDeepEqual(open, original);
    assert.notDeepEqual(snapshot({ ...frame, clock: frame.clock + 1 }), original);
    assert.deepEqual(snapshot({ ...frame, eye: { x: 700, y: -22, z: 0 } }), []);
    assert.deepEqual(snapshot(frame), original);
    crowd.silence();
    crowd.dispose();
    assert.equal(scene.children.length, 0);
  });
}
