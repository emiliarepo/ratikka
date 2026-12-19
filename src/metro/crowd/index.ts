import { Group } from 'three';
import type { Station, Obstacle } from '../stations/index.js';
import { smooth as ramp } from '../../core/route.js';
import { cast, pose, type CrowdFrame } from './cast.js';
import { rigs } from './rig.js';
import { music } from './music.js';

export type { CrowdFrame } from './cast.js';

export function createCrowd(
  stations: readonly Station[],
  obstacles: readonly Obstacle[],
  quality: 'light' | 'high',
  seed: number,
) {
  const group = new Group(),
    sound = music(),
    high = quality === 'high';
  const platforms = stations
    .flatMap((station) => cast(station, obstacles, high, seed))
    .map((platform) => {
      const batch = rigs(platform.people.length, high, platform.at(0, 4), platform.at(platform.length, 4));
      batch.group.visible = false;
      group.add(batch.group);
      return { ...platform, batch };
    });
  function update({ clock, eye, inside, stops, audio }: CrowdFrame) {
    let performance: { act: 'guitar' | 'accordion'; volume: number; t: number } | undefined;
    for (const { batch, people, centre, station, direction, side, heading, at } of platforms) {
      const [x, y, z] = centre;
      batch.group.visible = Math.abs(eye.y - y) < 14 && Math.hypot(eye.x - x, eye.z - z) < 245;
      if (!batch.group.visible) continue;
      let attention = 0;
      for (const stop of stops) {
        if (stop.station === station && stop.direction === direction) {
          attention = Math.max(attention, stop.doors, ramp((30 - stop.seconds) / 9) * ramp((stop.seconds + 7) / 7));
        }
      }
      batch.begin();
      for (const p of people) {
        const m = pose(p, clock, side, attention);
        const position = at(m.x, p.inset);
        batch.draw(p, m, clock, heading + m.turn, position, eye);
        const role = p.role;
        if (role.kind !== 'scene' || role.guest || !m.gesture || !audio) continue;
        const { act } = role;
        if (act !== 'accordion' && act !== 'guitar') continue;
        const distance = Math.hypot(eye.x - position[0], eye.y - position[1] - 1.3, eye.z - position[2]);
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
      for (const { batch } of platforms) batch.dispose();
    },
  };
}
