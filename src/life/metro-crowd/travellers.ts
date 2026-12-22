import { mod, smooth, TAU } from '../../core/route.js';
import { sides } from '../people/kit.js';
import type { Point } from '../../stations/parts/platforms/frame.js';
import { type Performance, cherry, cream, ink, lake, leaf, orange, pulse } from './performance.js';

export function instantPhoto({ actor, time, look, close, arrival, oval, line, box }: Performance) {
  const t = mod(time, 11);
  const aim = pulse(t, 0.6, 3.8) * (0.32 + Math.max(close, arrival) * 0.68);
  const print = pulse(t, 3.2, 10.1, 1.24);
  const height = 1.14 + 0.441 * aim, reach = 0.31 + 0.124 * print;
  if (!actor(0, 0, 0, look * 0.64, { coat: 0xb37633, scarf: ink, look: look * 0.31,
    left: [-0.145, height, reach], right: [0.145, height, reach] })) return;
  for (const s of sides) line(ink, [s * 0.12, 1.394, 0.057], [s * 0.145, height, reach], 0.021);
  box(ink, 0, height, reach, 0.289, 0.196, 0.161);
  box(cream, 0, height + 0.071, reach + 0.075, 0.282, 0.065, 0.04);
  box(ink, -0.084, height + 0.072, reach + 0.102, 0.057, 0.034, 0.014);
  oval(0x555864, 0, height, reach + 0.118, 0.154, 0.151, 0.145);
  oval(0x18263b, 0, height, reach + 0.144, 0.125, 0.119, 0.113);
  oval(0x7abedd, 0.013, height + 0.013, reach + 0.196, 0.029, 0.026, 0.022);
  const y = height + 0.018 - 0.214 * print;
  box(cream, 0, y, reach + 0.027, 0.167, 0.196, 0.01);
  box(lake, 0, y + 0.01, reach + 0.039, 0.141, 0.141, 0.01);
  box(orange, 0, y, reach + 0.049, 0.141, 0.055, 0.011);
  for (let k = -2; k <= 2; k++) box(ink, k * 0.026, y + 0.01, reach + 0.058, 0.017, 0.018, 0.006);
}

export function luggage({ time, close, look, actor, stand, box, oval, shadow, line }: Performance) {
  const t = mod(time, 12.6);
  const distance = 0.96 - 0.32 * close;
  const run = (smooth((t - 1.2) / 2.71) - smooth((t - 6.1) / 2.36)) * distance;
  const chase = (smooth((t - 2.6) / 2.4) - smooth((t - 6.1) / 2.36)) * distance;
  const x = -0.365 + run, z = 0.097 + run * 0.115;
  const turn = 0.07 + 0.26 * chase, reach = Math.min(0.52, x + 0.662 - chase);
  const hand: Point = [reach * Math.cos(turn) - 0.341 * Math.sin(turn), 0.947 + 0.33 * (run - chase),
    0.341 * Math.cos(turn) + reach * Math.sin(turn)];
  actor(0, -0.662 + chase, z - 0.341, turn, {
    coat: 0xa4463e, scarf: cream, look: look * 0.54 + 0.71 * (run - chase), right: hand,
  }, 1, chase * 7.2, Math.abs(Math.sin(chase / distance * Math.PI)));
  stand(x, z, 0.23 + run * TAU);
  shadow(0, 0, 0.341, 0.207);
  for (const s of sides) {
    for (const k of sides) oval(ink, s * 0.186, 0.057, k * 0.093, 0.064, 0.101, 0.096);
    line(0x9aa3ae, [s * 0.112, 0.569, 0], [s * 0.112, 0.938, 0], 0.029);
  }
  box(ink, 0, 0.947, 0, 0.281, 0.05, 0.051);
  oval(0xea9735, 0, 0.406, 0, 0.561, 0.729, 0.391);
  box(0xe38a18, 0, 0.394, 0, 0.473, 0.59, 0.322);
  for (const s of sides) box(0x7a4424, s * 0.149, 0.39, 0, 0.047, 0.609, 0.341);
  box(cream, -0.081, 0.514, 0.199, 0.192, 0.109, 0.015, 0.27);
  box(lake, -0.081, 0.514, 0.212, 0.194, 0.028, 0.011, 0.27);
  box(lake, -0.106, 0.507, 0.213, 0.025, 0.109, 0.012, 0.27);
  oval(cherry, 0.083, 0.313, 0.184, 0.163, 0.163, 0.039);
}

export function flowers({ time, close, actor, look, oval, line, box }: Performance) {
  const gift = Math.max(close, pulse(mod(time, 11), 4, 7.3));
  const y = 0.871 + 0.149 * gift, z = 0.281 + 0.248 * gift;
  if (!actor(0, 0, 0, 0.66 * look, { coat: 0x51754d, scarf: 0xf3b24c, look: 0.3 * look,
    left: [-0.068, y, z], right: [0.071, y + 0.066, z] })) return;
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, r = 0.051 * Math.sqrt(i);
    const x = r * Math.cos(a) + 0.069, top = y + 0.369 - r * 0.55, v = z + 0.113 + r * Math.sin(a);
    line(leaf, [-x * 0.24, y - 0.169, z], [x, top, v], 0.016);
    oval(leaf, x * 0.75, y + 0.255, v, 0.077, 0.182, 0.042, x * -4);
    const colour = [cherry, cream, 0xec6c93, 0xfba138][i % 4];
    for (let k = 0; k < 5; k++) {
      const petal = k * TAU / 5 + a;
      oval(colour, x + 0.04 * Math.cos(petal), top + 0.036 * Math.sin(petal), v - 0.013 * Math.sin(petal),
        0.083, 0.063, 0.067, petal);
    }
    oval(i % 2 ? 0xf8c453 : 0x822c39, x, top + 0.033, v + 0.048, 0.054, 0.054, 0.042);
  }
  for (const s of sides) box(0xc89154, s * 0.072, y + 0.127, z + 0.078, 0.147, 0.277, 0.104, -s * 0.44);
  box(cherry, 0, y + 0.036, z + 0.091, 0.184, 0.051, 0.11);
}

export function buckets({ actor, time, close, arrival, look, oval, line }: Performance) {
  const raise = Math.max(close, arrival, pulse(mod(time, 9.2), 1.7, 7.8, 1.4));
  for (const s of [-1, 0, 1]) {
    const h = 0.829 + 0.481 * smooth(raise * 1.55 - (s + 1) * 0.26);
    if (!actor(s, 0.75 * s, s ? -0.247 : 0.176, -s * 0.171, { look: look * 0.6 - s * 0.16,
      coat: [0xcf5929, lake, 0x56496d][s + 1], left: [-0.178, h, 0.305], right: [0.178, h, 0.305] }, 1 - s * 0.048)) continue;
    const colour = [0x4398cc, 0xe84531, 0xf6bb2a][s + 1];
    oval(colour, 0, h - 0.143, 0.327, 0.365, 0.369, 0.357);
    oval(colour, 0, h - 0.241, 0.327, 0.337, 0.197, 0.333);
    oval(cream, 0, h + 0.014, 0.327, 0.405, 0.064, 0.395);
    oval(ink, 0, h + 0.037, 0.327, 0.343, 0.023, 0.346);
    for (const k of sides) line(cream, [k * 0.17, h - 0.05, 0.35], [0, h - 0.192, 0.51], 0.022);
  }
}

export function scarf({ actor, time, close, arrival, box, line, look, oval }: Performance) {
  const extend = Math.max(close, arrival, pulse(mod(time, 15), 3.8, 13.3, 2.12));
  const n = Math.sin(time * 9.2), h = 1.061 + 0.245 * extend;
  const left: Point = [-0.162 + 0.04 * n, h, 0.291], right: Point = [0.162 - 0.04 * n, h + 0.022 * n, 0.311];
  if (!actor(0, 0, 0, look * 0.53, { coat: 0x536478, left, right, look: look * 0.39, cap: 0xc65347 })) return;
  line(0xc18a4d, left, [0.105, h + 0.134 + 0.051 * n, 0.332], 0.019);
  line(0xce9b64, right, [-0.121, h + 0.152, 0.328], 0.019);
  const length = 0.462 + extend * 0.823;
  for (let k = 0; k < 18; k++) {
    const u = (k + 0.5) / 18;
    const x = Math.sin(time * 2 + u * 3.8) * u * 0.085;
    box([cherry, cream, lake][Math.floor(k / 2) % 3], x, h - length * u, 0.323,
      0.255, length / 18 + 0.015, 0.056, Math.cos(time * 2 + u * 3.8) * u * 0.172);
  }
  oval(lake, 0.51, 0.106, 0.305, 0.239, 0.217, 0.23);
  line(cream, [0.51, 0.121, 0.32], right, 0.009);
}

export function thermos({ actor, time, close, look, box, line, oval }: Performance) {
  const t = mod(time, 12.5);
  const tip = pulse(t, 0.6, 5.5, 0.92);
  const drink = pulse(t, 6.1, 10.5, 1.21);
  const h = 0.944 + drink * 0.523, x = 0.148 - 0.108 * tip - 0.141 * drink, z = 0.322 - drink * 0.099;
  const left: Point = [-0.266 + tip * 0.111, 0.962 + tip * 0.39, 0.322];
  if (!actor(0, 0, 0, look * 0.5, { coat: 0x7e3526, scarf: cream, right: [x, h, z], left, look: look * 0.38 })) return;
  const angle = -tip * 2.02, [lx, ly, lz] = left;
  oval(0xb9cbd2, lx, ly, lz, 0.157, 0.478, 0.146, angle);
  box(ink, lx - 0.189 * Math.sin(angle), ly + 0.189 * Math.cos(angle), lz, 0.126, 0.072, 0.136, angle);
  const pour = pulse(t, 1.41, 4.65, 0.27);
  if (pour) line(0x753815, [lx - 0.217 * Math.sin(angle), ly + 0.217 * Math.cos(angle), lz], [x, h + 0.06, z], 0.021 * pour);
  oval(0xcb4841, x, h, z, 0.143, 0.187, 0.134, 0, -0.43 * drink);
  oval(cream, x, h + 0.069, z - drink * 0.03, 0.147, 0.036, 0.148, 0, -0.43 * drink);
  for (let i = 0; i < 4; i++) {
    const u = mod(time + 0.3 * i, 1.2) / 1.2, w = Math.sin(u * Math.PI) * (0.028 + 0.011 * close) * (1 - drink);
    if (w > 0.002) oval(0xdacdc2, x + 0.026 * Math.sin(u * 7), h + 0.103 + 0.23 * u, z, w, 2 * w, w);
  }
}
