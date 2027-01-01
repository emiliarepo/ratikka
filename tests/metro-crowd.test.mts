import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createCrowd, type CrowdFrame } from '../web/life/metro-crowd/index.js';
import { metroPeople } from '../web/life/metro-crowd/bodies.js';
import { cast, pose } from '../web/life/metro-crowd/cast.js';
import type { Station } from '../web/stations/parts/platforms/index.js';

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
    const crowd = createCrowd([station], obstacles, quality, 15, metroPeople());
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

test('Walking through a commuter hides only that body and preserves the cast on return', () => {
  const crowd = createCrowd([station], obstacles, 'high', 15, metroPeople());
  const platform = cast(station, obstacles, true, 15)[0];
  const person = platform.people.find((p) => p.role.kind === 'wait')!;
  const [x, y, z] = platform.at(person.x, person.inset);
  const shadows = crowd.group.children[0].children[2];
  assert.ok(shadows instanceof T.InstancedMesh);
  const away = { ...frame, eye: { x, y: y + 1.66, z: z + 2 } };
  crowd.update(away);
  assert.equal(shadows.count, platform.people.length);
  crowd.update({ ...frame, eye: { x, y: y + 1.66, z } });
  assert.equal(shadows.count, platform.people.length - 1);
  crowd.update(away);
  assert.equal(shadows.count, platform.people.length);
  crowd.dispose();
});

test('Side platforms use their own track edge and landing through walks and seeded returns', () => {
  const east: Station['platform'] = [[0, 13, 10], [125, 13, 10], [125, 13, 5], [0, 13, 5]];
  const west: Station['platform'] = [[0, 13, -5], [125, 13, -5], [125, 13, -10], [0, 13, -10]];
  const split: Station = {
    ...station,
    platform: east,
    platforms: [east, west],
    entrances: [{ ...station.entrances[0], landing: [45, 13, 7.5], landings: [[45, 13, 7.5], [80, 13, -7.5]] }],
  };
  for (const high of [false, true]) {
    const again = cast(split, [], high, 12);
    for (const { direction, side, heading, at, people } of cast(split, [], high, 12)) {
      assert.deepEqual(people, again[direction].people);
      assert.ok(people.some((p) => p.role.kind === 'walk'));
      assert.ok(people.some((p) => p.role.kind === 'wait'));
      const sign = direction === 0 ? 1 : -1;
      for (const p of people) {
        for (let t = 0; t < 90; t += 0.25) {
          const m = pose(p, t, side, 1);
          const [x, y, z] = at(m.x, p.inset);
          assert.equal(y, 13);
          assert.ok(sign * z > 7.3 && sign * z < 9.5);
          assert.ok(Math.hypot(x - (direction === 0 ? 45 : 80), z - sign * 7.5) > 2.5);
          if (p.role.kind === 'wait') assert.ok(sign * Math.cos(heading + m.turn) < -0.9);
        }
      }
    }
  }
});

test('The two sides of a five metre island share one waiting aisle clear of both tracks', () => {
  const island: Station = { ...station, entrances: [], platform: [[0, 0, 2.5], [138, 0, 2.5], [138, 0, -2.5], [0, 0, -2.5]] };
  for (let seed = 0; seed < 16; seed++) {
    const aisle: number[] = [];
    for (const { people, at, side } of cast(island, [], true, seed)) {
      assert.ok(people.length);
      for (const p of people) {
        const [x, , z] = at(p.x, p.inset);
        assert.ok(side * z >= 0 && Math.abs(z) <= 0.2);
        assert.ok(aisle.every(other => Math.abs(x - other) >= 0.85));
        aisle.push(x);
      }
    }
  }
});

test('A column at the midpoint moves a scene to a clear bay and keeps both people together', () => {
  const poles = [1, -1].map(side => ({ stationId: station.id, x: 60, z: side * 8, radius: 3 }));
  const withColumn = cast(station, poles, true, 15);
  for (const { direction, at, people } of withColumn) {
    const actors = people.filter(p => p.role.kind === 'scene');
    const original = cast(station, [], true, 15)[direction].people.filter(p => p.role.kind === 'scene');
    assert.equal(actors.length, original.length);
    for (const p of actors) {
      const [x] = at(p.x, p.inset);
      assert.ok(Math.abs(x - 60) > 3);
    }
  }
  assert.ok(withColumn.some(({ people }) => people.some(p => p.role.kind === 'scene')));
});

test('On Ultra, neighbours notice a train at different times without swivelling on the spot', () => {
  for (const { people, side } of cast(station, obstacles, true, 15)) {
    const waiting = people.filter(p => p.role.kind === 'wait');
    const early = waiting.map(p => pose(p, 22, side, .39, true).gesture);
    assert.ok(Math.max(...early) - Math.min(...early) > .15);
    const turns = waiting.map(p => {
      const idle = pose(p, 22, side, 0, true), arrival = pose(p, 22, side, 1, true);
      assert.equal(arrival.turn, idle.turn);
      assert.equal(arrival.x, p.x);
      assert.ok(arrival.gesture > .6);
      assert.equal(pose(p, 22, side, 1).gesture, 0);
      return arrival.turn;
    });
    assert.ok(Math.max(...turns) - Math.min(...turns) > .2);
  }
});
