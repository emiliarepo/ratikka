import { mod, smooth } from '../../core/route.js';
import { sides } from '../people/kit.js';
import type { Point } from '../../stations/parts/platforms/frame.js';
import { type Performance, cream, ink, lake, orange, pulse } from './performance.js';

export function inspector({ actor, time, box, line, oval, close, arrival }: Performance) {
  const t = mod(time, 12.4), offer = pulse(t, 1, 8.6), scan = pulse(t, 2.4, 6.7);
  const approved = pulse(t, 4.65, 8, 0.21), finish = pulse(t, 7.1, 10.1);
  const uniform = 0x162f46, cyan = 0x27a4bf;
  const h = 0.882 + scan * 0.342, r = 0.256 + scan * 0.231;
  if (actor(0, -0.544, 0, 1.16, { coat: cyan, trousers: ink, cap: ink, scarf: uniform,
    right: [0.222, h, r], left: [-0.223, 1.127, 0.208], look: -0.35 * close * (1 - scan),
    nod: 0.396 * scan + finish * 0.223 * (1 + Math.sin(6 * t)) })) {
    box(uniform, 0, 1.175, 0, 0.427, 0.486, 0.32);
    for (const s of sides) {
      box(uniform, 0.111 * s, 1.044, 0.166, 0.165, 0.139, 0.063);
      line(ink, [s * 0.121, 1.398, 0.089], [0, 1.177, 0.207], 0.017);
      box(0xb3dedf, 0.128 * s, 1.321, 0.166, 0.143, 0.029, 0.015);
    }
    box(cream, 0, 1.146, 0.215, 0.089, 0.095, 0.009);
    box(lake, -0.019, 1.161, 0.223, 0.037, 0.042, 0.006);
    box(ink, 0.214, h + 0.048, r, 0.099, 0.161, 0.069, 0, 0.38);
    oval(approved > 0.31 ? 0x54f897 : 0xe7be57, 0.216, h + 0.109, r + 0.059, 0.066, 0.019, 0.021);
  }
  const phoneY = 0.86 + 0.323 * offer, phoneZ = 0.203 + 0.221 * offer;
  if (actor(1, 0.574, 0.055, -1.148, { coat: 0x844447, scarf: cream,
    left: [-0.162, phoneY, phoneZ], look: 0.467 * arrival * (1 - scan), nod: 0.24 * offer }, 0.986)) {
    box(0x282f36, -0.162, phoneY + 0.043, phoneZ + 0.042, 0.098, 0.179, 0.021, 0, -0.17);
    box(0xd0eeff, -0.162, phoneY + 0.043, phoneZ + 0.057, 0.085, 0.138, 0.008, 0, -0.17);
    box(0x318e8e, -0.162, phoneY + 0.078, phoneZ + 0.053, 0.077, 0.036, 0.006, 0, -0.17);
  }
}

export function paper({ actor, time, box, look, close, arrival }: Performance) {
  const read = pulse(mod(time, 16), 0.25, 13.5, 1.3) * (1 - Math.max(arrival, close * 0.18));
  const y = 0.943 + read * 0.321, width = 0.043 + 0.253 * read;
  const fold = Math.acos(width / 0.311), depth = 0.311 * Math.sin(fold);
  if (!actor(0, 0, -0.16, 0.089, { coat: 0x386754, cap: 0x91644c, scarf: cream,
    left: [-width, y, 0.476 - depth], right: [width, y, 0.476 - depth],
    look: read * 0.184 * Math.sin(time * 4) + (1 - read) * (0.32 * look + 0.7 * arrival), nod: 0.31 * read })) return;
  for (const k of sides) {
    const page = (u: number, v: number, w: number, h: number, colour: number, offset = 0.012) =>
      box(colour, k * (width * u + offset * Math.sin(fold)), y + v, 0.476 - depth * u + offset * Math.cos(fold),
        w, h, 0.009, 0, 0, k * fold);
    page(0.5, 0, 0.312, 0.414, 0xe6e1d3, 0);
    page(0.5, 0.151, 0.278, 0.069, k < 0 ? ink : 0xb93539);
    for (let j = 0; j < 5; j++) page(0.19 + j * 0.151, 0.152, 0.029 + (j % 2) * 0.008, 0.036, cream, 0.019);
    page(0.349, 0.028, 0.173, 0.145, k > 0 ? lake : 0x6a8f69);
    page(0.343, 0.041, 0.07, 0.089, 0xebc19c, 0.024);
    for (let j = 0; j < 9; j++) {
      page(0.8, 0.098 - j * 0.033, 0.07, 0.009, 0x645e5d);
      if (j > 4) page(0.346, 0.098 - j * 0.033, 0.166, 0.009, 0x645e5d);
    }
  }
}

export function wayfinding({ actor, time, look, box, line, oval, arrival }: Performance) {
  const t = mod(time, 13), point = Math.max(arrival, pulse(t, 4.6, 9.4));
  const u = smooth((t - 1) / 3), x = -0.098 + 0.233 * u;
  const y = 1.126 + 0.052 * Math.sin(0.83 * time);
  if (actor(0, -0.413, 0, 0.34, { coat: 0x536e98, scarf: cream, nod: 0.35 * (1 - point), look: 0.58 * point,
    left: [-0.301, y, 0.324], right: [0.301, y, 0.324] })) {
    box(cream, 0, y + 0.022, 0.327, 0.594, 0.368, 0.012);
    for (let i = 0; i < 6; i++) {
      const px = (i - 2.5) * 0.096;
      box(0xb7d2c7, px, y + 0.022, 0.34, 0.088, 0.324, 0.01);
      box(0xe4ebe2, px - 0.02, y + 0.055, 0.35, 0.017, 0.207, 0.009, -0.23);
      box(0x67a8c8, px, y - 0.099, 0.354, 0.091, 0.072, 0.012);
    }
    line(orange, [-0.243, y + 0.033, 0.37], [0.08, y + 0.033, 0.37], 0.019);
    line(orange, [0.08, y + 0.033, 0.37], [0.235, y + 0.126, 0.37], 0.019);
    for (let k = -3; k <= 3; k++) oval(ink, 0.079 * k, y + Math.max(0, k - 1) * 0.046 + 0.033, 0.38, 0.025, 0.025, 0.014);
  }
  actor(1, 0.433, 0.038, -0.363, { coat: 0xbd513a, scarf: 0xffcf79, cap: cream,
    left: [-0.446 + x, y + 0.089, 0.347], right: [0.292 + 0.398 * point, 0.863 + 0.725 * point, 0.143],
    look: -0.67 + 1.32 * point + 0.18 * look, nod: 0.28 * (1 - point) });
}

export function cleaner({ actor, time, look, box, line, shadow, stand, arrival }: Performance) {
  const sweep = Math.sin(time * 2.8) * (1 - arrival * 0.81);
  const d = 0.25 + 0.164 * Math.cos(time * 1.4);
  const end: Point = [-0.16 + sweep * 0.512, 0.089, 0.455 + d];
  const grip: Point = [0.163 - 0.077 * sweep, 1.335, 0.167];
  const hand: Point = [0.386 * end[0] + 0.614 * grip[0], 0.854, 0.386 * end[2] + 0.614 * grip[2]];
  if (actor(0, -0.148, -0.278, 0, { coat: 0x207c84, trousers: ink, cap: 0x21576a, lean: sweep * 0.08,
    left: hand, right: grip, look: sweep * 0.4 + look * 0.2, nod: 0.322 })) {
    line(0xc8d3dd, end, hand, 0.037);
    line(0x58999a, hand, grip, 0.041);
    box(0x375979, end[0], 0.057, end[2], 0.401, 0.055, 0.122, 0, 0, -sweep * 0.31);
    box(0x8dd4cd, end[0], 0.022, end[2], 0.463, 0.039, 0.142, 0, 0, -sweep * 0.31);
    box(0xb9dad9, sweep * 0.08, 1.091, 0.163, 0.41, 0.046, 0.01);
  }
  stand(0.697, 0.208, -0.335);
  shadow(0, 0, 0.387, 0.34);
  for (const k of sides) box(0xf6c120, 0, 0.286, k * 0.096, 0.34, 0.583, 0.037, 0, -k * 0.345);
  box(ink, 0, 0.493, 0.048, 0.131, 0.045, 0.034);
  for (const k of sides) box(ink, k * 0.061, 0.298, 0.114, 0.022, 0.23, 0.033, k * 0.527, -0.34);
  box(ink, 0, 0.204, 0.152, 0.247, 0.02, 0.031, 0, -0.341);
  box(ink, 0, 0.307, 0.123, 0.028, 0.074, 0.028, 0, -0.34);
  box(ink, 0, 0.246, 0.145, 0.027, 0.027, 0.028);
}
