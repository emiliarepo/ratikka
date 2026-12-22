import { mod, TAU } from '../../core/route.js';
import { sides } from '../people/kit.js';
import type { Point } from '../../stations/parts/platforms/frame.js';
import { type Performance, cherry, cream, ink, lake, leaf, orange, pulse } from './performance.js';

export function bakery({ actor, time, oval, box, line, look, arrival }: Performance) {
  const steady = Math.max(arrival, pulse(mod(time, 9.6), 2, 5.2));
  const tilt = 0.13 + (1 - steady) * (0.27 + 0.13 * Math.sin(time * 2.7));
  const h = 0.93 + 0.07 * steady, z = 0.364;
  const loaf = (d: number): Point => [0.112 + d * Math.sin(tilt), h + d * Math.cos(tilt), z];
  if (!actor(0, 0, -0.07, 0.1, { coat: 0x33515c, cap: cream, scarf: 0xe9a44c,
    left: [-0.202, h, z], right: loaf(0.211), nod: 0.23 * steady, look: 0.45 * look + 0.29 * steady })) return;
  box(0xc69156, 0, h, z, 0.381, 0.314, 0.231);
  box(0x996537, 0, h + 0.164, z, 0.398, 0.042, 0.245);
  box(cream, 0, h, z + 0.12, 0.131, 0.16, 0.009);
  for (const s of sides) for (let i = 0; i < 3; i++)
    oval(0xa34b2b, s * 0.019, h - 0.043 + 0.038 * i, z + 0.129, 0.028, 0.054, 0.012, -s * 0.64);
  oval(0x94502c, -0.116, h + 0.198, z, 0.181, 0.244, 0.196, 0.23);
  oval(0xda8836, ...loaf(0.329), 0.125, 0.552, 0.123, -tilt);
  for (let i = 0; i < 5; i++) {
    const [x, y] = loaf(0.244 + 0.067 * i);
    line(0xffda86, [x - 0.031, y - 0.009, z + 0.051], [x + 0.029, y + 0.021, z + 0.051], 0.018);
  }
}

export function soup({ actor, time, box, oval, line, arrival, look }: Performance) {
  const t = mod(time, 5.4), sip = pulse(t, 1, 4.3, 1.31) * (1 - arrival);
  const x = -0.077, y = 1.134, z = 0.354;
  const spoon: Point = [x + 0.079 * sip + 0.049 * Math.sin(t * 3) * (1 - sip), y + 0.384 * sip, z - 0.169 * sip];
  const grip: Point = [spoon[0] + 0.155, spoon[1] + 0.104 - 0.167 * sip, spoon[2] + 0.049];
  if (!actor(0, 0, 0, -0.16, { coat: leaf, scarf: 0xebbf75, nod: 0.39 - 0.26 * sip,
    left: [x - 0.117, y - 0.084, z], right: grip, look: (0.42 * look + 0.53 * arrival) * (1 - sip) })) return;
  oval(lake, x, y - 0.084, z, 0.297, 0.213, 0.297);
  oval(cream, x, y - 0.012, z, 0.306, 0.054, 0.306);
  oval(0xe4ac62, x, y + 0.009, z, 0.271, 0.018, 0.271);
  for (let i = 0; i < 7; i++) box(i % 2 ? leaf : 0xf28358, x + 0.084 * Math.sin(2 * i), y + 0.016,
    z + 0.081 * Math.cos(2 * i), 0.037, 0.022, 0.038, 0, 0, i);
  line(0xcdd4db, spoon, grip, 0.018);
  oval(0xcdd4db, ...spoon, 0.09, 0.031, 0.06);
  oval(0xf9935b, spoon[0], spoon[1] + 0.018, spoon[2], 0.05, 0.026, 0.046);
}

export function yoyo({ actor, time, close, arrival, oval, line, look, phase }: Performance) {
  const beat = phase(1.86), drop = (0.5 - 0.5 * Math.cos(beat)) * (1 - arrival);
  const hand: Point = [0.286 + 0.08 * Math.sin(beat), 1.126 - 0.077 * Math.sin(beat), 0.279];
  const x = hand[0] + 0.138 * drop * Math.sin(time * 4.3), y = hand[1] - 0.105 - drop * 0.813;
  if (actor(0, -0.38, 0, 0, { coat: cherry, headphones: true, right: hand, left: [-0.291, 0.933, 0.09],
    nod: 0.481 * drop, look: 0.39 * drop + 0.4 * look }, 0.93)) {
    line(cream, hand, [x, y, hand[2]], 0.009);
    for (const s of sides) oval(0x12bfbf, x, y, hand[2] + 0.027 * s, 0.133, 0.133, 0.044);
    oval(cream, x, y, hand[2] + 0.049, 0.082, 0.082, 0.014);
    oval(orange, x + 0.02 * Math.sin(beat * 6), y + 0.02 * Math.cos(beat * 6), hand[2] + 0.056, 0.031, 0.031, 0.01);
  }
  actor(1, 0.48, -0.04, -0.83, { coat: 0xe6a134, cap: lake, nod: drop * 0.55 - 0.09,
    look: -0.19 + 0.17 * Math.sin(beat) + 0.3 * look, bob: 0.025 * close * Math.sin(2 * beat) }, 0.733);
}

export function floorball({ actor, time, close, look, arrival, line, oval, box, shadow }: Performance) {
  const swing = 0.415 * Math.sin(time * 3.92) * (1 - Math.max(arrival, close * 0.83));
  const grip: Point = [0.139 - swing * 0.17, 1.137, 0.26];
  const heel: Point = [swing - 0.12, 0.057, 0.575];
  const hand: Point = [grip[0] * 0.74 + heel[0] * 0.26, 0.856, 0.342];
  if (!actor(0, 0, -0.235, 0, { coat: lake, scarf: cream, trousers: ink, left: hand, right: grip,
    lean: swing * 0.15, nod: 0.55 - arrival * 0.42, look: swing * 0.65 + 0.43 * look })) return;
  for (const h of [1.029, 1.265]) box(cream, 0, h, 0.15, 0.413, 0.048, 0.023);
  line(ink, grip, hand, 0.039);
  line(0xe9edf2, hand, heel, 0.033);
  for (const h of [0.022, 0.051, 0.08]) line(orange, [heel[0], h, heel[2]], [swing + 0.112, h + 0.018, 0.604], 0.02);
  for (let i = 0; i < 5; i++) box(orange, heel[0] + i * 0.052, 0.051, heel[2] + i * 0.007, 0.017, 0.069, 0.019);
  const x = swing * 0.95;
  shadow(x, 0.649, 0.057, 0.04);
  oval(cream, x, 0.048, 0.649, 0.096, 0.096, 0.096);
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 - x / 0.048;
    oval(ink, x + Math.sin(a) * 0.028, 0.048 + Math.cos(a) * 0.028, 0.687, 0.012, 0.012, 0.008);
  }
}

export function pizza({ actor, time, look, box, oval, arrival }: Performance) {
  const peek = pulse(mod(time, 10.1), 2.4, 8.6, 1.35) * (1 - arrival);
  const lid = 1.19 * peek, y = 1.024 + 0.029 * Math.sin(time * 2.43);
  const at = (u: number): Point => [0, y + 0.082 + u * Math.sin(lid), 0.214 + u * Math.cos(lid)];
  const [, h, z] = at(0.281);
  if (!actor(0, 0, -0.171, -0.14, { coat: 0xab4944, scarf: cream, left: [-0.211, y - 0.024, 0.362],
    right: [0.207, h, z], nod: 0.39 * peek, look: 0.55 * look * (1 - peek) })) return;
  for (const d of [-0.036, 0.014]) {
    box(0xe8c290, 0, y + d, 0.417, 0.413, 0.048, 0.409);
    for (let i = -5; i <= 5; i++) box(i % 2 ? cherry : leaf, i * 0.036, y + d, 0.623, 0.03, 0.032, 0.006);
  }
  oval(0xb7662c, 0, y + 0.044, 0.415, 0.378, 0.039, 0.378);
  oval(0xffc15c, 0, y + 0.055, 0.415, 0.334, 0.028, 0.334);
  for (let i = 0; i < 7; i++) oval(cherry, 0.119 * Math.sin(i * 2.4), y + 0.071,
    0.415 + 0.118 * Math.cos(i * 2.4), 0.052, 0.012, 0.052);
  box(0xf3d9b1, ...at(0.203), 0.421, 0.018, 0.411, 0, -lid);
  box(cherry, ...at(0.403), 0.422, 0.037, 0.016, 0, -lid);
}
