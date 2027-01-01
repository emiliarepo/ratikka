import { initialLevel } from '../../render/levels.js';
import { smallCrowd } from '../people/budget.js';
import { Group } from 'three';
import { complete, NEED, works, type Steps } from '../../core/works.js';
import type { Station, Obstacle } from '../../stations/parts/platforms/index.js';
import { smooth as ramp } from '../../core/route.js';
import { cast, pose, type CrowdFrame } from './cast.js';
import { seed as hash } from '../people/kit.js';
import type { Bodies } from './bodies.js';
import { rigs } from './rig.js';
import { music, type Solo } from './music.js';
import { encounter, approach } from './encounters.js';
import type { Place } from './places.js';

export type { CrowdFrame } from './cast.js';

export function createCrowd(
  stations: readonly Station[],
  obstacles: readonly Obstacle[],
  quality: 'light' | 'high',
  seed: number,
  bodies: Bodies,
  places: readonly Place[] = [],
  deferred?: ReadonlyMap<string, {fixtures?: readonly Obstacle[]}>,
) {
  const group = new Group(),
    sound = music(),
    high = quality === 'high';
  const local = places.filter(place => stations.some(station => station.id === place.station));
  const encounters = local.map(place => encounter(place, group, high, bodies));
  const dress = (platform: ReturnType<typeof cast>[number]) => {
    const batch = rigs(platform.people.length, high, platform.at(0, 4), platform.at(platform.length, 4), bodies);
    batch.group.visible = false;
    group.add(batch.group);
    // The same people wait here on every visit.
    const place = stations.findIndex(({ id }) => id === platform.station) * 2 + platform.direction;
    const people = platform.people.map((p, i) => ({ ...p, id: hash((place * 128 + i) * 65536 + p.style) }));
    return { ...platform, people, batch };
  };
  const pending = new Map<Station, ReturnType<typeof works.add> | undefined>();
  for (const station of stations) if (deferred?.has(station.id)) pending.set(station, undefined);
  const platforms: ReturnType<typeof dress>[] = [];
  function* populate(station: Station, fixtures: readonly Obstacle[], ahead = false): Steps {
    const people = cast(station, fixtures, high, seed, local);
    yield;
    const ready: typeof platforms = [];
    let done = false;
    try {
      for (const platform of people) {
        ready.push(dress(platform));
        yield;
      }
      if (ahead && works.prepare) for (const { batch } of ready) yield* works.prepare(batch.group);
      platforms.push(...ready);
      pending.delete(station);
      done = true;
    } finally {
      if (!done) for (const { batch } of ready) {
        batch.group.removeFromParent();
        batch.dispose();
      }
    }
  }
  for (const station of stations) if (!pending.has(station)) complete(populate(station, obstacles));
  function update(frame: CrowdFrame) {
    const { clock, eye, inside, stops, audio } = frame;
    for (const [station, job] of pending) {
      const fixtures = deferred?.get(station.id)?.fixtures;
      if (!fixtures) continue;
      const [x, y, z] = station.platform[0];
      if (Math.abs(eye.y - y) < 14 && Math.hypot(eye.x - x, eye.z - z) < NEED) {
        // An empty platform must not fill up in view.
        if (job) works.cancel(job);
        complete(populate(station, [...obstacles, ...fixtures]));
      } else if (!job) pending.set(station, works.add(() => populate(station, [...obstacles, ...fixtures], true), 0));
    }
    let performance: Solo | undefined;
    for (const scene of encounters) {
      const solo = scene.update(frame);
      if (solo && solo.volume > (performance?.volume ?? 0)) performance = solo;
    }
    const detailed = high && initialLevel.deep && !smallCrowd();
    for (const { batch, people, centre, station, direction, side, heading, at } of platforms) {
      const [x, y, z] = centre;
      batch.group.visible = Math.abs(eye.y - y) < 14 && Math.hypot(eye.x - x, eye.z - z) < 245;
      if (!batch.group.visible) continue;
      const attention = approach(stops, station, direction);
      batch.begin();
      for (const p of people) {
        const m = pose(p, clock, side, attention, detailed);
        const position = at(m.x, p.inset);
        batch.draw(p, m, clock, heading + m.turn, position, eye, undefined, frame.season);
        const role = p.role;
        if (role.kind !== 'scene' || role.guest || !m.gesture || !audio) continue;
        const { act } = role;
        if (act !== 'accordion' && act !== 'guitar') continue;
        const distance = Math.hypot(eye.x - position[0], eye.y - position[1] - 1.3, eye.z - position[2]);
        if (Math.abs(eye.y - position[1] - 1.3) >= 3.8) continue;
        const volume = m.gesture * ramp(1 - distance / 19) * (inside ? 0.23 : 1);
        if (volume > (performance?.volume ?? 0)) performance = { act, t: clock + p.phase, volume };
      }
      batch.finish();
    }
    if (audio && performance) sound.play(audio, performance.act, performance.t, performance.volume);
    else sound.silence();
  }
  return {
    group,
    update,
    silence: sound.silence,
    dispose() {
      sound.silence();
      group.removeFromParent();
      group.clear();
      for (const job of pending.values()) if (job) works.cancel(job);
      for (const scene of encounters) scene.dispose();
      for (const { batch } of platforms) batch.dispose();
    },
  };
}
