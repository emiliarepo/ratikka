import { mod, smooth } from '../../core/route.js';
import { sides } from '../people/kit.js';
import type { Point } from '../../stations/parts/platforms/frame.js';
import { type Performance, cherry, cream, ink, lake, leaf, pulse } from './performance.js';

export function skates({ actor, time, oval, line, box, close, arrival, look }: Performance) {
  const grip = pulse(mod(time, 12.6), 4, 8.3, 0.9), sway = Math.sin(time * 2.7) * (0.029 + 0.042 * arrival);
  const x = 0.36, y = 0.934 + 0.317 * grip;
  if (!actor(0, 0, 0, 0.037, { left: [-0.382, 1.032, 0.219], right: [x, y, 0.214],
    coat: 0x113d74, cap: 0xfefffb, scarf: 0x8bc4e7, look: 0.513 * look, nod: 0.286 * grip })) return;
  for (const h of [0.975, 1.299]) box(cream, 0, h, 0.15, 0.436, 0.061, 0.025);
  box(lake, 0, 1.149, 0.17, 0.211, 0.156, 0.01);
  box(cream, 0, 1.148, 0.182, 0.083, 0.124, 0.01);
  box(lake, -0.035, 1.162, 0.194, 0.026, 0.093, 0.01);
  box(ink, -0.427, 0.872, 0.218, 0.043, 1.638, 0.061, -0.212);
  box(ink, -0.662, 0.085, 0.217, 0.211, 0.09, 0.054, -0.27);
  for (let j = 0; j < 5; j++) box(cream, -0.29 + j * 0.013, 1.514 + j * 0.054, 0.22, 0.049, 0.032, 0.068, -0.212);
  for (const k of sides) {
    const bx = x + 0.092 * k + sway, by = y - 0.374 - 0.046 * k, bz = 0.235 - 0.119 * k;
    line(cream, [x, y, 0.214], [bx, by + 0.084, bz], 0.019);
    oval(ink, bx, by + 0.038, bz, 0.136, 0.219, 0.156);
    oval(ink, bx + 0.066, by - 0.031, bz, 0.287, 0.127, 0.156);
    for (let i = 0; i < 4; i++) box(cream, bx + 0.039 + i * 0.016, by + 0.068 - 0.028 * i, bz + 0.073,
      0.078, 0.013, 0.018, 0.107 + 0.34 * close);
    for (const j of sides) box(cream, bx + 0.059 + j * 0.102, by - 0.111, bz, 0.066, 0.05, 0.046);
    box(0xc0ccd0, bx + 0.067, by - 0.142, bz, 0.341, 0.027, 0.018);
  }
}

export function mittens({ actor, time, oval, line, look, close, stand }: Performance) {
  const t = mod(time, 13.2), give = smooth((t - 4.21) / 1.76);
  const meet = pulse(t, 1.01, 9.18, 1.8);
  const wave = pulse(t, 6.61, 11.6) * (0.48 + 0.25 * close);
  const left: Point = [-0.371 + 0.348 * meet, 0.954 + 0.236 * meet, 0.276];
  const right: Point = [0.371 - 0.348 * meet, 0.954 + 0.236 * meet + wave * 0.261, 0.276];
  actor(0, -0.477, 0, 0, { coat: 0x946631, scarf: cream, cap: ink, look: 0.68, nod: 0.163 * meet,
    right: [left[0] + 0.477, left[1], left[2]] });
  if (actor(1, 0.477, 0, 0, { coat: 0x387f84, scarf: cherry, cap: cream, look: -0.56 + look * 0.33, nod: 0.293 * meet,
    left: [right[0] - 0.477, right[1], right[2]], right: [0.286, 0.921 + wave, 0.211] })) {
    oval(cherry, 0.286, 0.921 + wave, 0.226, 0.151, 0.198, 0.132);
    oval(cherry, 0.221, 0.921 + wave, 0.261, 0.062, 0.099, 0.066, 0.291);
    oval(cream, 0.286, 0.827 + wave, 0.216, 0.144, 0.05, 0.13);
  }
  const fade = pulse(t, 0.18, 12.98, 0.51);
  if (!fade) return;
  const x = left[0] + give * (right[0] - left[0]), y = left[1] + give * (right[1] - left[1]);
  const z = 0.24 * fade;
  stand(x, z);
  oval(cherry, 0, y - 0.047, 0.081, 0.138 * fade, 0.227 * fade, 0.119 * fade);
  oval(cream, 0, y + 0.042, 0.081, 0.153 * fade, 0.057 * fade, 0.131 * fade);
  oval(cherry, 0.062, y - 0.027, 0.107, 0.074 * fade, 0.112 * fade, 0.072 * fade, -0.63);
  line(cream, [-0.047, y - 0.056, 0.141], [0.047, y - 0.056, 0.141], 0.018 * fade);
}

export function gifts({ actor, time, box, oval, close, arrival, look }: Performance) {
  const shift = Math.sin(2.6 * time) * (0.014 + 0.077 * pulse(mod(time, 13.3), 2, 5));
  const y = 0.814 + 0.112 * Math.max(close, arrival);
  if (!actor(0, 0, 0, -0.063, { coat: 0x693933, cap: cherry, scarf: cream,
    left: [-0.229, y, 0.369], right: [0.229, y, 0.369], look: look * 0.381, lean: -shift })) return;
  for (let i = 0; i < 3; i++) {
    const x = shift * i, w = 0.502 - i * 0.112, h = y + 0.155 + 0.185 * i;
    const ribbon = [0xf8c854, cream, cherry][i], paper = [leaf, cherry, 0xe7be91][i];
    box(paper, x, h, 0.419, w, 0.179, 0.343);
    box(ribbon, x, h, 0.419, 0.032, 0.182, 0.346);
    box(ribbon, x, h + 0.051, 0.419, w + 0.005, 0.029, 0.348);
    box(paper, x, h + 0.073, 0.419, w + 0.013, 0.032, 0.349);
    box(ribbon, x, h + 0.077, 0.419, 0.033, 0.038, 0.354);
    for (let j = -2; j <= 2; j++) oval(cream, x + w * j / 5, h - 0.036, 0.593, 0.011, 0.011, 0.007);
  }
  for (const k of sides) oval(cherry, shift * 2 + k * 0.043, y + 0.647, 0.419, 0.112, 0.045, 0.06, 0.519 * k);
}
