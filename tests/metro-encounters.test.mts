import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, InstancedMesh } from 'three';
import { places, type Place } from '../web/life/metro-crowd/places.js';
import { approach, encounter, programme, type Act } from '../web/life/metro-crowd/encounters.js';
import { metroPeople } from '../web/life/metro-crowd/bodies.js';
import type { StreetPerson } from '../web/life/people/index.js';
import type { CrowdFrame } from '../web/life/metro-crowd/cast.js';

function view(place: Place, clock: number, distance = 4): CrowdFrame {
  const [x, y, z] = place.at;
  return { clock, eye: { x, y: y + 1.63, z: z + distance }, inside: false, stops: [] };
}

function snapshot(g: Group) {
  const result: number[] = [];
  g.traverseVisible(mesh => {
    if (!(mesh instanceof InstancedMesh)) return;
    assert.ok(mesh.count <= mesh.instanceMatrix.count);
    result.push(...mesh.instanceMatrix.array.slice(0, mesh.count * 16));
  });
  assert.ok(result.every(Number.isFinite));
  return result;
}

test('A watched act and a quiet visit both survive the half-hour until the player leaves', () => {
  const place = places[0], group = new Group(), scene = encounter(place, group, true, metroPeople());
  const slots = Array.from({ length: 48 }, (_, i) => programme(place, { hour: i / 2, season: 'summer' }));
  const quiet = slots.findIndex((a, i) => i > 0 && !a && slots[i - 1] && slots[i + 1]);
  assert.ok(quiet > 0);
  const clock = quiet * 1800;
  scene.update(view(place, clock - 1));
  assert.ok(snapshot(group).length);
  scene.update(view(place, clock + 1));
  assert.ok(snapshot(group).length);
  scene.update(view(place, clock + 2, 200));
  scene.update(view(place, clock + 3));
  assert.equal(snapshot(group).length, 0);
  scene.update(view(place, clock + 1799));
  scene.update(view(place, clock + 1801));
  assert.equal(snapshot(group).length, 0);
  scene.update(view(place, clock + 1802, 200));
  scene.update(view(place, clock + 1803));
  assert.ok(snapshot(group).length);
  scene.dispose();
});

test('Changing the weather leaves the current performance in place until the next visit', () => {
  const place = places[0], group = new Group(), scene = encounter(place, group, true, metroPeople());
  const hour = Array.from({ length: 32 }, (_, i) => 6 + i / 2)
    .find(hour => programme(place, { hour, season: 'summer', weather: 'rain' }) === 'parasol');
  assert.ok(hour);
  const dry = view(place, hour * 3600);
  const wet = { ...dry, weather: 'rain' as const };
  scene.update(dry);
  const before = snapshot(group);
  scene.update(wet);
  assert.equal(snapshot(group).length, before.length);
  assert.deepEqual(snapshot(group), before);
  scene.update(view(place, wet.clock, 200));
  scene.update(wet);
  assert.notDeepEqual(snapshot(group), before);
  scene.dispose();
});

test('Station routines follow the working day and the Helsinki seasons', () => {
  const routines = new Set<string>();
  for (const p of places) for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    for (let hour = 0; hour < 24; hour += 0.5) {
      const act: string | null = programme(p, { hour, season, weather: 'clear' });
      if (!act) continue;
      routines.add(act);
      if (act === 'paper') assert.ok(hour >= 5 && hour < 10);
      if (act === 'cleaner' || act === 'sleepy') assert.ok(hour < 6 || hour >= 21);
      if (act === 'student') assert.equal(season, 'spring');
      if (act === 'chanterelles') assert.equal(season, 'autumn');
      if (act === 'skates' || act === 'mittens' || act === 'gifts') assert.equal(season, 'winter');
      if (act === 'berries' || act === 'iceCream') assert.equal(season, 'summer');
      if (act === 'bike' || act === 'cleaner') assert.equal(p.direction, undefined);
    }
  }
  for (const act of ['paper', 'cleaner', 'sleepy', 'student', 'chanterelles', 'skates', 'mittens', 'gifts',
    'berries', 'iceCream', 'bike', 'inspector', 'wayfinding', 'welcome', 'bun', 'kantele']) assert.ok(routines.has(act), act);
});

test('commuters bring the weather inside and follow the service day', () => {
  const seen = new Set<string>();
  for (const p of places) for (const season of ['summer', 'autumn', 'winter', 'spring']) {
    for (const weather of ['rain', 'snow', 'mist', 'clear', 'overcast', 'clouds']) {
      for (let hour = 0; hour < 24; hour += 0.5) {
        const act: string | null = programme(p, { hour, weather, season });
        if (!act) continue;
        seen.add(act);
        if (act === 'bakery') assert.ok(hour >= 6 && hour < 10);
        if (act === 'soup') assert.ok(hour >= 10 && hour < 14);
        if (act === 'yoyo') assert.ok(hour >= 14 && hour < 17);
        if (act === 'floorball') assert.ok(hour >= 17 && hour < 21 && p.direction === undefined);
        if (act === 'pizza') assert.ok(hour >= 21 || hour < 1);
        if (act === 'boots') assert.ok(weather === 'rain' && p.direction === undefined);
        if (act === 'sled') assert.ok(weather === 'snow' && season === 'winter' && p.direction === undefined);
        if (act === 'glasses') assert.equal(weather, 'mist');
        if (act === 'fan') assert.ok(weather === 'clear' && season === 'summer' && hour >= 11 && hour < 18);
        if (act === 'reflector') assert.ok(weather === 'overcast' && (hour < 9 || hour >= 16) && season !== 'summer');
      }
    }
  }
  for (const act of ['bakery', 'soup', 'yoyo', 'floorball', 'pizza', 'boots', 'sled', 'glasses', 'fan', 'reflector']) {
    assert.ok(seen.has(act), act);
  }
  assert.equal(seen.size, 48);
});

test('Both detail levels fit every prop in its batch and reproduce the same motion after a seek', () => {
  const examples = new Map<Act, [Place, CrowdFrame]>();
  for (const p of places) {
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      for (const weather of ['clear', 'rain', 'snow', 'mist', 'overcast'] as const) {
        for (let hour = 5; hour < 23; hour += 0.5) {
          const act = programme(p, { hour, season, weather });
          if (act && !examples.has(act)) examples.set(act, [p, { ...view(p, hour * 3600 + 26), weather, season }]);
        }
      }
    }
  }
  assert.equal(examples.size, 48);
  for (const act of ['skis', 'star', 'parasol', 'balloons', 'violin', 'glider'] as const) assert.ok(examples.has(act), act);
  // People also move between their gestures, which only their clock shows.
  const moves: unknown[] = [];
  const bodies = { draw: (p: StreetPerson, time: number) => { moves.push([p, time]); } };
  const look = (group: Group) => { const all = [snapshot(group), moves.splice(0)]; return all; };
  for (const high of [false, true]) {
    for (const [act, [p, input]] of examples) {
      const group = new Group(), scene = encounter(p, group, high, bodies);
      scene.update(input);
      const start = look(group);
      assert.ok(start[0].length && start[1].length, act);
      for (let t = 0.48; t <= 16; t += 0.48) {
        scene.update({ ...input, clock: input.clock + t });
        moves.length = 0;
        assert.ok(snapshot(group).length, act);
      }
      assert.notDeepEqual(look(group), start, act);
      scene.update(view(p, input.clock + 31, 220));
      assert.equal(snapshot(group).length, 0);
      scene.update(input);
      assert.deepEqual(look(group), start, act);
      scene.dispose();
    }
  }
});

test('The approaching train cues performers on its own platform and in the connected hall', () => {
  const stops: CrowdFrame['stops'] = [{ station: 'A', direction: 1, seconds: 21, doors: 0 }];
  assert.equal(approach(stops, 'A', 1), 1);
  assert.equal(approach(stops, 'A'), 1);
  assert.equal(approach(stops, 'A', 0), 0);
  assert.equal(approach(stops, 'B'), 0);
  assert.equal(approach([{ ...stops[0], seconds: -9 }], 'A'), 0);
});
