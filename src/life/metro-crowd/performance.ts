import type { CrowdFrame } from './cast.js';
import type { Gesture, Rig } from './rig.js';
import type { Point } from '../../stations/parts/platforms/frame.js';
import { smooth, TAU, mod } from '../../core/route.js';
import { seed } from '../people/kit.js';

export type Performance = ReturnType<typeof performanceAt>;
export const ink = 0x182437, cream = 0xfff3da, orange = 0xf05a1e, lake = 0x207da6, cherry = 0xcc3148, leaf = 0x327353;
export const pulse = (t: number, start: number, end: number, fade = 0.6) =>
  smooth((t - start) / fade) * smooth((end - t) / fade);

export function performanceAt(
  rig: Rig, at: Point, yaw: number, salt: number, act: number, eye: CrowdFrame['eye'], clock: number, arrival: number, inside: boolean, season?: string,
) {
  const x = eye.x - at[0], z = eye.z - at[2], c = Math.cos(yaw), s = Math.sin(yaw);
  const close = inside ? 0 : smooth((5.5 - Math.hypot(x, eye.y - at[1] - 1.4, z)) / 3.4);
  const look = (x * c - z * s) / Math.max(0.65, Math.hypot(x, z)) * close;
  const time = clock + (salt % 1271) * 0.037;
  const point = (u: number, v: number): Point => [at[0] + u * c + v * s, at[1], at[2] + v * c - u * s];
  function stand(u = 0, v = 0, turn = 0, scale = 1) {
    rig.stand(point(u, v), yaw + turn, scale);
  }
  function actor(slot: number, u: number, v: number, turn: number, action: Gesture, scale = 1, step = 0, walking = 0) {
    const identity = seed(seed(salt) + act * 16 + slot);
    return rig.draw({ id: identity, phase: identity % 87, scale },
      { x: 0, step, walking, turn, gesture: 0 }, time, yaw + turn, point(u, v), eye, action, season);
  }
  stand();
  return { ...rig, time, actor, close, look, arrival, stand, phase: (duration: number) => mod(time, duration) / duration * TAU };
}
