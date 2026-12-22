import { mod, TAU } from '../../core/route.js';
import { sides } from '../people/kit.js';
import type { Point } from '../../stations/parts/platforms/frame.js';
import { type Performance, cherry, cream, ink, lake, leaf, orange, pulse } from './performance.js';

export function boots({ actor, time, look, close, arrival, oval, box }: Performance) {
  const t = mod(time, 8.6), shake = pulse(t, 1, 4.7) * (1 - arrival);
  const x = 0.317 + 0.055 * Math.sin(t * 14) * shake, y = 0.962 + 0.213 * shake + 0.04 * Math.sin(t * 18) * shake;
  if (actor(0, -0.371, 0, 0, { coat: 0x148b91, cap: ink, right: [x, y, 0.343],
    nod: 0.36 * shake, look: 0.47 + 0.34 * look })) {
    for (const s of sides) {
      const u = x + s * 0.073;
      oval(0xffbf22, u, y + 0.029, 0.369, 0.143, 0.127, 0.239);
      box(ink, u, y + 0.094, 0.368, 0.135, 0.032, 0.226);
      oval(0xffbf22, u, y - 0.079, 0.316, 0.148, 0.247, 0.143);
      for (const d of [0.114, 0.166]) oval(cherry, u, y - d, 0.316, 0.15, 0.029, 0.149);
      for (let i = 0; i < 3; i++) {
        const fall = mod(t * 2.45 + i / 3 + s * 0.12, 1);
        const size = 0.033 * shake * Math.sin(Math.PI * fall);
        if (size > 0.002) oval(0x7dc7ee, u + s * 0.093 * fall, (y - 0.191) * (1 - fall * fall) + 0.016,
          0.316 + i * 0.025, size, size * 2, size);
      }
    }
  }
  actor(1, 0.434, -0.022, -0.94, { coat: 0xffc42c, cap: cherry, nod: -0.13 + 0.35 * shake,
    right: [0.221, 1.095 + 0.23 * close, 0.322], look: 0.15 * look, bob: 0.038 * Math.sin(t * 7) * shake }, 0.659);
}

export function sled({ actor, time, stand, box, line, oval, shadow, look, close, arrival }: Performance) {
  const pull = Math.max(arrival, pulse(mod(time, 11), 2.4, 9.2, 1.41));
  const x = 0.477 - pull * 0.137, z = -0.147 + 0.085 * pull;
  const hand: Point = [-0.057 - pull * 0.062, 0.846 + 0.193 * pull, 0.326];
  actor(0, -0.378, 0, 0, { coat: leaf, cap: cherry, scarf: cream, look: 0.72 * pull + 0.23 * look,
    nod: 0.512 * pull, lean: -0.032 * pull, right: [hand[0] + 0.378, hand[1], hand[2]] });
  stand(x, z);
  shadow(0, 0, 0.283, 0.51);
  oval(cherry, 0, 0.082, 0, 0.515, 0.132, 0.938);
  oval(0xe83e31, 0, 0.171, 0.397, 0.497, 0.128, 0.233, 0, -0.57);
  for (const s of sides) {
    box(0xe83e31, s * 0.229, 0.141, 0, 0.052, 0.141, 0.788);
    line(ink, [s * 0.119, 0.199, 0.408], [hand[0] - x, hand[1], hand[2] - z], 0.019);
    box(ink, s * 0.119, 0.038, 0, 0.039, 0.075, 0.714);
  }
  const wiggle = (0.03 + 0.089 * close) * Math.sin(time * 3.34);
  oval(cream, 0, 0.322, -0.027, 0.31, 0.418, 0.263);
  oval(cream, 0, 0.587, 0, 0.325, 0.307, 0.298);
  oval(lake, 0, 0.469, 0.014, 0.34, 0.101, 0.288);
  for (const s of sides) {
    const a = -s * 0.18 + wiggle;
    oval(cream, s * 0.094, 0.794, 0, 0.1, 0.258, 0.072, a);
    oval(0xe2a9a0, s * 0.094, 0.801, 0.028, 0.047, 0.178, 0.028, a);
    oval(ink, s * 0.059, 0.603, 0.137, 0.027, 0.033, 0.027);
    oval(cream, s * 0.116, 0.218, 0.139, 0.141, 0.141, 0.214);
  }
  oval(0xc67776, 0, 0.562, 0.147, 0.04, 0.032, 0.027);
}

export function glasses({ actor, time, oval, line, box, look, arrival }: Performance) {
  const t = mod(time, 10.2), wipe = pulse(t, 1.4, 6.4, 0.78);
  const wear = 1 - pulse(t, 0.32, 7.8, 1.09);
  const y = 1.198 + 0.402 * wear, z = 0.395 - 0.234 * wear;
  const cloth = 0.283 - wipe * (0.289 + 0.087 * Math.sin(t * 7.8));
  const h = 0.931 + 0.267 * wipe;
  if (!actor(0, 0, -0.049, 0, { coat: 0x8e5143, scarf: cream,
    left: [-0.141 + 0.074 * wear, y, 0.381 - wear * 0.15],
    right: [cloth, h, z + 0.049], look: (0.21 * look + 0.25 * arrival) * (1 - wear),
    nod: 0.362 * (1 - wear) })) return;
  line(ink, [-0.063, y, z], [0.063, y, z], 0.02);
  for (const s of sides) {
    oval(ink, s * 0.06, y, z, 0.127, 0.104, 0.024);
    oval(t < 4 ? 0xb9cbd1 : 0x476578, s * 0.06, y, z + 0.011, 0.103, 0.081, 0.018);
    box(cream, s * 0.06 + 0.014, y + 0.011, z + 0.021, 0.036, 0.012, 0.007, 0.57);
    line(ink, [s * 0.119, y, z], [s * 0.137, y - 0.014, z - 0.131], 0.014);
  }
  box(lake, cloth, h - 0.056, z + 0.036, 0.143, 0.218, 0.017, 0.36 * wipe);
  box(0x86cddd, cloth + 0.012, h - 0.111, z + 0.049, 0.119, 0.104, 0.015, -0.34);
}

export function fan({ actor, time, arrival, look, box, line, oval }: Performance) {
  const open = pulse(mod(time, 10.4), 0.4, 9.6, 1) * (1 - arrival);
  const pitch = 0.11 + 0.47 * Math.sin(time * 8.1) * open;
  const x = 0.219, y = 0.991 + 0.204 * open, z = 0.326;
  if (!actor(0, 0, 0, 0, { coat: 0x835b95, headphones: true, look: 0.38 * look - 0.32 * open,
    right: [x, y, z], eyesClosed: open > 0.9 && pitch < -0.217 })) return;
  const a = 0.071 + 1.264 * open;
  for (let i = -6; i <= 6; i++) {
    const turn = i * a / 6;
    const at = (r: number): Point => [x - r * Math.sin(turn), y + r * Math.cos(turn) * Math.cos(pitch),
      z + r * Math.cos(turn) * Math.sin(pitch)];
    line(0xae7244, [x, y, z], at(0.363), 0.012);
    const w = 0.012 + a * 0.049;
    box(i % 2 ? cherry : orange, ...at(0.27), w, 0.19, 0.014, turn, pitch);
    box(cream, ...at(0.333), w, 0.021, 0.022, turn, pitch);
  }
  oval(ink, x, y, z + 0.018, 0.043, 0.043, 0.019);
}

export function reflector({ actor, time, look, oval, line, box, arrival, close }: Performance) {
  const lift = Math.max(close, arrival, pulse(mod(time, 9.2), 1.4, 6.6));
  const y = 0.934 + 0.387 * lift, x = 0.298 - 0.103 * lift;
  const arc = Math.sin(time * 5.2) * (0.24 + lift * 0.47);
  const a = x + 0.217 * Math.sin(arc), h = y - 0.217 * Math.cos(arc);
  if (!actor(0, 0, 0, 0, { coat: 0x383c5c, cap: 0xe6b65d, scarf: lake,
    nod: 0.4 - 0.18 * lift, look: 0.36 * look + 0.32 * arc, right: [x, y, 0.33] })) return;
  for (const s of sides) box(0x94b9c9, s * 0.177, 1.139, 0.132, 0.042, 0.47, 0.039, s * 0.105);
  line(cream, [x, y, 0.33], [a, h, 0.352], 0.011);
  const shine = Math.cos(arc * 2.31) ** 8;
  for (let i = 0; i < 6; i++) {
    const angle = i * TAU / 6 + arc;
    const tip: Point = [a + Math.sin(angle) * 0.092, h + Math.cos(angle) * 0.092, 0.354];
    line(shine > 0.54 ? cream : 0x8bd1e7, [a, h, 0.354], tip, 0.027);
    oval(0xd0e7f6, ...tip, 0.036, 0.036, 0.019);
  }
  oval(cream, a, h, 0.362, 0.048 + 0.055 * shine, 0.048 + 0.055 * shine, 0.021);
}
