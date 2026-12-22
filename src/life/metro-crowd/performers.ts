import { mod, smooth, TAU } from '../../core/route.js';
import { pluck } from './music.js';
import { sides } from '../people/kit.js';
import type { Point } from '../../stations/parts/platforms/frame.js';
import { type Performance, cherry, cream, ink, lake, leaf, orange, pulse } from './performance.js';

export function kantele({ actor, time, look, close, box, line, oval, shadow, phase }: Performance) {
  const { string, lift } = pluck(time);
  const wood = 0x945026, birch = 0xe9b86c;
  const height = (z: number) => 1.014 - 0.53 * (z - 0.29);
  const bridge = (i: number): Point => [-0.416 + 0.064 * i, height(0.302 + i * 0.062) + 0.04, 0.302 + i * 0.062];
  const pin = (i: number): Point => [0.358, height(0.341 + i * 0.022) + 0.04, 0.341 + i * 0.022];
  const z = 0.315 + 0.048 * string;
  if (!actor(0, 0, -0.307, -0.13, { coat: 0x314f61, scarf: cherry,
    left: [-0.103, height(z) + 0.084 + lift * 0.045, z],
    right: [0.19, 1.022 + 0.018 * Math.sin(phase(0.56)), 0.361 + 0.02 * string],
    nod: 0.35 - 0.24 * close + 0.046 * Math.sin(phase(1.12)), look: 0.54 * look })) return;
  shadow(0, 0.4, 0.603, 0.27);
  for (const side of sides) {
    for (const depth of [0.285, 0.511]) {
      line(wood, [-0.356 * side, 0.017, depth], [0.309 * side, 0.779, depth], 0.051);
    }
    box(wood, 0.283 * side, 0.796, 0.4, 0.051, 0.078, 0.345);
  }
  box(ink, 0, 0.806, 0.405, 0.741, 0.047, 0.308);
  const pitch = Math.atan(0.53);
  for (let i = 0; i < 22; i++) {
    const z = 0.267 + i * 0.0145, left = -0.489 + i * 0.014, right = 0.451 - 0.021 * Math.abs(i - 8);
    const x = (left + right) / 2;
    box(wood, x, height(z) - 0.056, z, right - left, 0.102, 0.018, 0, pitch);
    box(i % 3 ? birch : 0xe4ac61, x, height(z), z, right - left, 0.014, 0.017, 0, pitch);
  }
  oval(wood, -0.021, height(0.403) + 0.01, 0.403, 0.137, 0.015, 0.137, 0, pitch);
  oval(ink, -0.021, height(0.403) + 0.017, 0.403, 0.113, 0.014, 0.113, 0, pitch);
  line(wood, pin(-0.4), pin(4.4), 0.045);
  for (let i = 0; i < 5; i++) {
    const [x, y, z] = bridge(i);
    oval(ink, x, y, z, 0.023, 0.089, 0.024);
    box(wood, x, y + 0.044, z, 0.053, 0.028, 0.022, 0, 0, i * 0.58);
    line(cream, bridge(i), pin(i), 0.006);
  }
}

export function violin({ phase, arrival, actor, oval, box, line, shadow, stand, look }: Performance) {
  const stroke = 0.247 + Math.sin(phase(1.28)) * (0.107 + 0.033 * arrival);
  const wood = 0xad5424;
  const bow = (d: number, hair = 0): Point =>
    [0.166 + 0.54 * d, 1.507 + 0.36 * d - hair, 0.268 - 0.751 * d];
  if (!actor(0, -0.18, 0, -0.14, { coat: 0x243650, scarf: 0xffc556, left: bow(-stroke),
    right: [0.357, 1.398, 0.412], look: 0.46 + look * 0.22, lean: 0.026 * Math.sin(phase(2.56)) })) return;
  oval(wood, 0.077, 1.395, 0.202, 0.241, 0.104, 0.225, 0, 0, -0.618);
  oval(0xd67b2f, 0.21, 1.395, 0.302, 0.206, 0.087, 0.18, 0, 0, -0.618);
  box(ink, 0.343, 1.427, 0.396, 0.422, 0.039, 0.049, 0, 0, -0.618);
  box(cream, 0.166, 1.459, 0.268, 0.021, 0.061, 0.077, 0, 0, -0.618);
  oval(wood, 0.529, 1.431, 0.529, 0.073, 0.081, 0.066);
  for (const i of sides) {
    line(ink, [0.484, 1.437, 0.496], [0.484 - i * 0.032, 1.437, 0.496 + i * 0.044], 0.019);
    line(cream, [0.108, 1.487, 0.229 + i * 0.011], [0.478, 1.451, 0.49 + i * 0.011], 0.004);
  }
  line(0x653419, bow(-stroke), bow(0.691 - stroke), 0.018);
  line(cream, bow(0.04 - stroke, 0.019), bow(0.68 - stroke, 0.019), 0.008);
  oval(ink, ...bow(-stroke - 0.028), 0.057, 0.053, 0.074);
  stand(0.35, 0.39, -0.21);
  shadow(0, 0, 0.59, 0.32);
  oval(ink, 0, 0.082, 0, 1, 0.16, 0.434);
  oval(0x763549, 0, 0.124, 0, 0.93, 0.108, 0.39);
  oval(ink, 0, 0.277, -0.171, 0.99, 0.382, 0.099, 0, -0.32);
  oval(0x913b56, 0, 0.276, -0.15, 0.944, 0.338, 0.095, 0, -0.32);
  for (let k = 0; k < 7; k++) oval(0xd8b964, 0.32 * Math.sin(k * 8), 0.177, 0.09 * Math.cos(k), 0.044, 0.009, 0.044);
}

export function mirror({ time, arrival, actor, box, close }: Performance) {
  for (const s of sides) {
    const t = mod(time + (s === 1 ? 0.38 : 0), 9.6), beat = t * TAU / 0.6;
    const spin = smooth((t - 5.2) / 1.38), pose = pulse(t, 6.4, 9.5, 0.41);
    const step = Math.sin(beat / 2), sway = (1 - pose) * s * 0.13 * step;
    const reach = 0.25 + 0.154 * Math.sin(beat) + 0.1 * (close + arrival);
    const high = 1.29 + reach + 0.23 * pose, low = 1.29 - reach + 0.18 * pose;
    const left: Point = [-0.48 - pose * 0.14, s === 1 ? high : low, 0.16];
    const right: Point = [0.48 + pose * 0.05, s === 1 ? low : high, 0.16];
    const bob = -0.041 * (1 + Math.cos(beat));
    if (!actor(s, s * 0.543 + sway * 0.43, -0.095, s * (spin * TAU - 0.14),
      { left, right, lean: sway * 0.38, coat: s > 0 ? 0x90508e : 0x298896, scarf: cream,
        bob, headphones: true, look: sway * 2 }, s === 1 ? 0.965 : 1, beat / 2, (1 - pose) * 0.68)) continue;
    box(cream, sway * 0.38, 1.139 + bob, 0.154, 0.28, 0.054, 0.03);
  }
}

export function choir({ time, actor, box, arrival, look }: Performance) {
  for (const s of [-1, 0, 1]) {
    const t = time - s * 0.173, crescendo = pulse(mod(t, 9.6), 2.2, 8.5, 1.5);
    const height = 1.094 + 0.058 * crescendo;
    const singing = 0.019 + (0.025 + 0.02 * Math.sin(t * 9)) * (crescendo + 0.4 * arrival);
    if (!actor(s, s * 0.72, s ? -0.18 : 0, -s * 0.32,
      { left: [-0.168, height, 0.305], right: [0.168, height, 0.305], coat: s ? 0x233555 : 0x327191,
        scarf: cream, cap: cream, singing, look: look * crescendo * 0.45, lean: Math.sin(t * 3) * 0.045 }, 0.98 + s * 0.046)) continue;
    for (const k of sides) {
      box(cream, k * 0.091, height + 0.04, 0.323, 0.177, 0.232, 0.025, 0, -0.39, k * 0.36);
      box(s === 0 ? cherry : lake, k * 0.091, height + 0.037, 0.338, 0.182, 0.219, 0.016, 0, -0.39, k * 0.36);
    }
  }
}

export function supporters({ actor, time, box, arrival, close, look }: Performance) {
  const raise = Math.max(arrival, close, pulse(mod(time, 12), 2, 8));
  for (const s of sides) {
    const y = 1.09 + 0.77 * raise + 0.04 * Math.sin(time * 6 + s);
    const colour = s < 0 ? cherry : 0x264f8b;
    if (!actor(s, s * 0.576, 0, -s * 0.18, { coat: colour, scarf: cream,
      left: [-0.4, y, 0.26], right: [0.4, y, 0.26], look: look * 0.7,
      bob: -0.036 * raise * (1 + Math.sin(time * 6)) })) continue;
    for (let i = -5; i <= 5; i++) {
      const x = 0.084 * i, sag = (25 - i * i) * 0.0025;
      box(i % 3 ? colour : cream, x, y - sag + 0.021, 0.291, 0.09, 0.158, 0.037, 0.06 * i);
    }
    for (const k of sides) {
      box(colour, k * 0.46, y - 0.111, 0.286, 0.073, 0.399, 0.051);
      for (let j = 0; j < 4; j++) box(cream, k * 0.46 + j * 0.019 - 0.028, y - 0.325, 0.285, 0.011, 0.058, 0.023);
    }
  }
}

export function keepUps({ time, close, actor, oval, shadow, stand, phase, arrival }: Performance) {
  const u = mod(time, 1.48), foot = u < 0.74 ? -1 : 1, t = u / 0.74 % 1;
  const kick = Math.cos(phase(1.48)), pop = 4 * t * (1 - t);
  const x = (1 - 2 * t) * 0.16 * foot;
  const y = 0.267 + pop * (0.67 + 0.44 * close + 0.12 * arrival);
  actor(0, 0, -0.21, 0, { coat: leaf, scarf: cream,
    left: [-0.5, 1.13 + kick * 0.15, 0.09], right: [0.5, 1.13 - kick * 0.15, 0.09],
    lean: 0.065 * kick }, 0.956, phase(1.48) + Math.PI, 1);
  stand(x, 0.139 + 0.05 * pop, phase(1.48) * 4);
  shadow(0, 0, 0.17 - pop * 0.052, 0.126 - pop * 0.044);
  oval(cream, 0, y, 0, 0.226, 0.226, 0.226);
  for (let k = 0; k < 5; k++) {
    const a = k * TAU / 5;
    oval(ink, 0.095 * Math.cos(a), y + 0.016, 0.095 * Math.sin(a), 0.062, 0.072, 0.062);
  }
  for (const k of sides) oval(ink, 0, y + k * 0.097, 0, 0.071, 0.042, 0.071);
}

export function juggle({ time, close, actor, oval, arrival, look }: Performance) {
  const beat = 0.327;
  const swing = time * Math.PI / beat, flight = 2.56;
  const hand = (s: number, phase = swing): Point =>
    [s * 0.32 - 0.11 * Math.sin(phase + 0.54), 1.054 + 0.09 * s * Math.sin(phase + 0.43), 0.34];
  if (!actor(0, 0, 0, 0, { coat: 0x975986, scarf: 0xffbb29, left: hand(-1), right: hand(1), look: look * 0.38 })) return;
  for (let i = 0; i < 3; i++) {
    const age = mod(time / beat + i * 2, 6), from = age < 3 ? 1 : -1;
    const t = Math.min(1, (age % 3) / flight), release = from === 1 ? 0 : Math.PI;
    const [x0, y0] = hand(from, release);
    const [x1, y1] = hand(-from, t === 1 ? swing : release + flight * Math.PI);
    const x = x0 + t * (x1 - x0);
    const y = y0 + t * (y1 - y0) + 4 * (0.853 + close * 0.17 + arrival * 0.15) * t * (1 - t);
    oval([orange, 0xf3cb35, 0x7db858][i], x, y + 0.089, 0.34, 0.135, 0.126, 0.135);
    oval(leaf, x + 0.016, y + 0.151, 0.34, 0.065, 0.023, 0.041, 0.3);
  }
}
