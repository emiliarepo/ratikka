import { mod, TAU } from '../../core/route.js';
import { sides } from '../people/kit.js';
import type { Point } from '../../stations/parts/platforms/frame.js';
import { type Performance, cherry, cream, ink, lake, leaf, orange, pulse } from './performance.js';

export function parasol({ actor, time, close, arrival, box, line, oval, look }: Performance) {
  const opening = Math.max(close, arrival, pulse(mod(time, 11), 2, 8, 0.62));
  const wind = 0.109 * Math.sin(time * 2.85) * opening;
  const x = 0.275, h = 1.046 + 0.199 * opening;
  if (!actor(0, -0.145, 0, 0, { coat: 0xe7a21f, scarf: lake, look: look * 0.78,
    right: [x, h, 0.274], left: [0.234, h + 0.13, 0.26] })) return;
  line(ink, [x, h - 0.128, 0.274], [x + wind, h + 0.981, 0.274], 0.033);
  const a = 0.144 + opening * 0.574, radius = 0.051 + 0.64 * opening;
  for (let i = 0; i < 12; i++) {
    const turn = i * TAU / 12;
    const c = Math.cos(turn), s = Math.sin(turn);
    const center: Point = [x + wind, h + 0.916, 0.274];
    const y = h + a + 0.06 * c * wind;
    const tip: Point = [x + radius * c, y, 0.274 + radius * s];
    line(ink, center, tip, 0.014);
    const pitch = Math.atan2(y - center[1], radius);
    for (let j = 0; j < 5; j++) {
      const t = (j + 0.5) / 5;
      box(i % 2 ? 0x299e99 : lake, x + (1 - t) * wind + c * t * radius,
        h + 0.928 + (y - center[1]) * t, 0.274 + s * radius * t,
        Math.hypot(radius, y - center[1]) * 0.22, 0.021, (radius * t + 0.033) * 0.63, pitch, 0, -turn);
    }
    oval(cream, ...tip, 0.044, 0.046, 0.043);
  }
}

export function skis({ time, look, close, actor, line, box, oval }: Performance) {
  const swing = pulse(mod(time, 12.5), 3, 10.1, 1.32);
  if (!actor(0, 0, 0, 0, { coat: 0x466388, scarf: cherry, cap: 0xe7ae35, look: look * 0.8,
    left: [-0.268, 0.979, 0.224], right: [0.268, 0.979, 0.284] })) return;
  for (const s of sides) {
    const angle = s * (-0.085 - swing * 0.206 - close * 0.038);
    const x = s * 0.268, z = 0.254 + s * 0.03;
    const colour = s < 0 ? 0x2ba6ba : cherry;
    const at = (u: number): Point => [x - Math.sin(angle) * u, 0.979 + Math.cos(angle) * u, z];
    box(colour, ...at(0.104), 0.134, 2.019, 0.032, angle);
    for (const u of [0.691, 0.804, -0.721]) {
      const [a, h] = at(u);
      box(cream, a, h, z + 0.018, 0.131, 0.067, 0.012, angle - s * 0.18);
    }
    const [a, h] = at(1.114);
    oval(colour, a, h, z + 0.024, 0.134, 0.162, 0.068, angle, 0.42);
    for (const k of sides) {
      const [bx, by] = at(k * 0.194);
      box(ink, bx, by, z + 0.062, 0.117, 0.117, 0.099, angle);
      line(cream, [bx, by, z + 0.08], [bx, by + 0.019, z + 0.12], 0.041);
    }
  }
}

export function star({ actor, time, close, arrival, stand, box, line, oval, look }: Performance) {
  const glow = Math.max(close, arrival, pulse(mod(time, 8), 0.83, 6, 1.8));
  const y = 1.256 + 0.099 * Math.sin(time * 1.6);
  if (!actor(0, -0.45, -0.085, 0.23, { coat: 0x3c545c, scarf: cherry, look: look * 0.65,
    right: [0.353, y + 0.353, 0.251] })) return;
  line(0xae7653, [0.356, y + 0.36, 0.25], [0.86, y + 0.653, 0.25], 0.037);
  stand(0.448, -0.03, Math.sin(time * 1.31) * 0.63);
  line(ink, [0, y + 0.659, 0], [0, y + 0.16, 0], 0.011);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + Math.sin(time * 1.43) * 0.177;
    for (let j = 0; j < 4; j++) {
      const r = 0.164 + j * 0.075, w = (4 - j) * 0.043;
      box(j === 3 ? cherry : i % 2 ? 0xf6a433 : orange, r * Math.cos(a), y + r * Math.sin(a), 0,
        0.081, w, 0.112 - 0.023 * j, a);
    }
    oval(cream, 0.217 * Math.cos(a), y + 0.217 * Math.sin(a), 0.067, 0.049, 0.049, 0.026);
  }
  oval(0xffc539, 0, y, 0, 0.429, 0.429, 0.221);
  oval(cream, 0, y, 0.061, 0.188 + glow * 0.14, 0.188 + glow * 0.14, 0.162);
}

export function balloons({ time, close, actor, look, line, oval, arrival }: Performance) {
  const h = 0.921 + 0.16 * close;
  if (!actor(0, 0, 0, 0, { coat: 0x674178, scarf: cream, cap: cream, look: look * 0.77,
    right: [0.202, h, 0.251], left: [-0.206, h, 0.269] })) return;
  for (let k = -2; k <= 2; k++) {
    const hand: Point = [k < 0 ? -0.205 : 0.202, h, 0.26];
    const x = (k < 0 ? -0.248 : 0.313) + 0.184 * k + (0.102 + 0.147 * arrival) * Math.sin(time * 1.6 + k * 0.18);
    const y = h + 0.839 + 0.274 * (k % 2 === 0 ? 0 : 1) + Math.cos(time + k) * 0.049;
    const z = 0.205 + k * 0.069, colour = [cherry, lake, 0xfab333, leaf, orange][k + 2];
    line(0xc5cbd0, hand, [x, y - 0.187, z], 0.009);
    oval(colour, x, y, z, 0.362, 0.442, 0.334);
    oval(colour, x, y - 0.221, z, 0.061, 0.057, 0.056);
    oval(cream, x - 0.071, y + 0.104, z + 0.12, 0.047, 0.098, 0.022, -0.46);
  }
}
