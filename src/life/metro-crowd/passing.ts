import { createTimeline } from '../encounters/choreography.js';
import { mix, mod, smooth, TAU } from '../../core/route.js';
import { sides } from '../people/kit.js';
import type { Point } from '../../stations/parts/platforms/frame.js';
import { type Performance, cherry, cream, ink, lake, leaf, orange, pulse } from './performance.js';

export function plant({ actor, time, box, line, oval, close, arrival }: Performance) {
  const t = mod(time, 13);
  const measure = pulse(t, 1, 7.7, 1.4);
  const duck = Math.max(0.35 * arrival, pulse(t, 7.2, 12.9, 1));
  const h = 0.79 - 0.22 * duck, tilt = -0.131 - 0.085 * duck + 0.027 * Math.sin(time * 3);
  if (actor(0, -0.517, 0, 0.94, { coat: 0x976138, left: [-0.202, h + 0.149, 0.356],
    right: [0.202, h + 0.149, 0.356], bob: -0.122 * duck, look: measure * 0.56 - close * 0.45 })) {
    oval(0xa0472d, 0, h + 0.11, 0.356, 0.364, 0.331, 0.364);
    oval(0xd07443, 0, h + 0.238, 0.356, 0.408, 0.104, 0.408);
    oval(0x513121, 0, h + 0.278, 0.356, 0.348, 0.039, 0.348);
    line(leaf, [0, h + 0.25, 0.356], [-tilt, h + 1.53, 0.356], 0.04);
    for (let k = 0; k < 15; k++) {
      const az = k * 2.4, r = k > 11 ? 0.15 : 0.214;
      const x = r * Math.cos(az), y = h + 0.535 + k * 0.071;
      const z = 0.356 + r * Math.sin(az), base = -tilt * (y - h - 0.25) / 1.28;
      line(leaf, [base, y - 0.121, 0.356], [base + x, y, z], 0.016);
      oval([0x348b57, 0x70aa3e, 0x256a3a][k % 3], base + x, y, z, 0.338, 0.063, 0.17, 0.39, 0, -az);
    }
  }
  const tape = 0.88 * measure;
  if (actor(1, 0.619, -0.044, -0.73, { coat: lake, scarf: cream, look: -0.33 + close * 0.64,
    left: [-0.258, 0.946 + tape, 0.32], right: [-0.167, 0.937, 0.283] })) {
    box(0xe9aa25, -0.258, 0.93, 0.325, 0.139, 0.119, 0.106);
    box(0xffdf53, -0.258, 0.95 + tape / 2, 0.34, 0.04, 0.041 + tape, 0.023);
    for (let j = 1; j <= 10; j++) box(ink, -0.26, 0.95 + tape * j / 10, 0.356, 0.03, 0.012, 0.006);
  }
}

const flight = createTimeline([
  { phase: 'fold', duration: 1.7 }, { phase: 'launch', duration: 0.28 },
  { phase: 'glide', duration: 1.41 }, { phase: 'catch', duration: 1.57 },
]);

export function glider({ time, actor, close, box, stand, arrival, shadow }: Performance) {
  const a = flight.sample(time);
  const side = Math.floor(time / flight.duration) % 2 ? -1 : 1;
  const launch = a.phase === 'launch' ? a.eased : a.phase === 'fold' ? 0 : 1;
  const u = a.phase === 'glide' ? a.progress : a.phase === 'catch' ? 1 : 0;
  const arc = 4 * u * (1 - u), wind = Math.max(close, arrival);
  const raise = a.phase === 'catch' ? 1 - a.eased : 1;
  const turn = 0.62, reach = (lift: number) => 0.051 + 0.242 * lift, depth = (lift: number) => 0.359 + 0.065 * lift;
  for (const s of sides) {
    const throwing = s === -side;
    const lift = throwing ? launch * (1 - smooth(u / 0.72)) : smooth(u / 0.72) * raise;
    const hand: Point = [-s * reach(lift), 1.046 + (throwing ? 0.456 : 0.361) * lift, depth(lift)];
    const fold = throwing ? 1 - launch : 1 - raise;
    const other: Point = [s * (0.269 - 0.154 * fold), 0.83 + 0.22 * fold, 0.085 + 0.255 * fold];
    actor(s, s * 0.804, -0.08, -s * turn, { coat: s < 0 ? 0x258488 : 0xbc5e36, scarf: cream, cap: cream,
      left: s === 1 ? hand : other, right: s === -1 ? hand : other,
      look: -s * (0.63 - 0.45 * close) });
  }
  const lift = launch * raise;
  const x = side * (2 * u - 1) * (0.804 - Math.cos(turn) * reach(lift) - Math.sin(turn) * depth(lift));
  const y = 1.114 + lift * (0.456 - 0.095 * u) + arc * (0.224 + 0.202 * wind);
  const z = -0.08 - Math.sin(turn) * reach(lift) + Math.cos(turn) * depth(lift) + arc * (0.31 + 0.16 * wind);
  const spin = a.phase === 'catch' ? a.eased : 0;
  stand(x, z, side * (Math.PI * (0.5 - spin) - Math.sin(TAU * u) * 0.78));
  shadow(0, 0, 0.149, 0.134);
  for (const k of sides) {
    const tilt = k * 0.23 + Math.sin(time * 4) * arc * 0.27;
    for (let j = 0; j < 8; j++) {
      const width = 0.154 * (1 - j / 8);
      box(j === 0 ? lake : cream, k * width / 2, y + width * Math.sin(tilt) * k / 2, j * 0.046 - 0.15,
        width + 0.006, 0.01, 0.048, tilt);
    }
  }
  box(cream, 0, y - 0.025, 0, 0.012, 0.057, 0.32);
}

export function books({ actor, box, time, close, stand, look }: Performance) {
  const t = mod(time, 9.2), wobble = pulse(t, 1.3, 5.1, 0.88);
  const catchIt = Math.max(pulse(t, 2.2, 6.6), close * 0.44);
  const lean = 0.26 * wobble + 0.07 * Math.sin(4 * t) * wobble;
  const colours = [0x385487, 0xb3423f, 0x26845a, 0xd59f39, 0x431d47];
  if (actor(0, -0.454, 0, 0.6, { coat: leaf, scarf: cream, look: look * 0.52 - 0.37,
    left: [-0.181, 0.886, 0.339], right: [0.181, 0.886, 0.339] })) {
    for (let j = 0; j < 9; j++) {
      const fall = (j / 8) ** 2, x = lean * fall, y = 0.955 + j * 0.059;
      const turn = 0.16 * Math.sin(5 * j);
      box(colours[j % 5], x, y, 0.34, 0.346, 0.059, 0.245, -fall * lean * 0.49, 0, turn);
      box(cream, x + 0.012, y, 0.34, 0.336, 0.04, 0.249, -fall * lean * 0.49, 0, turn);
    }
  }
  actor(1, 0.565, -0.034, -0.89, { coat: 0xad5a3f, look: -0.17, left: [-0.221, 1.01 + 0.403 * catchIt, 0.13 + 0.361 * catchIt],
    right: [0.09, 1.079, 0.305] });
}

export function parcel({ actor, time, close, oval, stand, shadow, line, box, arrival }: Performance) {
  const t = mod(time, 14), open = Math.max(close, pulse(t, 3.2, 7.3));
  const patrol = pulse(t, 7.9, 13.95, 1.87) * (1 - open);
  const tilt = 0.66 * open;
  actor(0, -0.641, -0.187, 0.65, { coat: orange, scarf: ink, left: [-0.126, 1.14, 0.312],
    right: [0.123, 1.15, 0.31], look: 0.47 * (1 - patrol) });
  box(ink, 0, 1.167, 0.308, 0.25, 0.097, 0.121);
  for (const s of sides) oval(cherry, s * 0.073, 1.229, 0.31, 0.033, 0.046, 0.033);
  stand(0.34 - 0.19 * patrol, -0.09 + patrol * 0.536, -0.26 + 0.65 * patrol);
  shadow(0, 0, 0.407, 0.511);
  for (const k of sides) {
    for (const z of [-0.24, 0, 0.24]) {
      oval(ink, k * 0.271, 0.11, z, 0.106, 0.209, 0.207);
      oval(0xb5c6cf, k * 0.318, 0.11, z, 0.018, 0.106, 0.107);
    }
    oval(0x55dedc, k * 0.127, 0.356, 0.349, 0.079, 0.072, 0.031);
  }
  box(ink, 0, 0.204, 0, 0.538, 0.12, 0.68);
  box(cream, 0, 0.354, 0, 0.513, 0.237, 0.666);
  box(0x374766, 0, 0.47, 0, 0.475, 0.031, 0.63);
  box(cream, 0, 0.514 + 0.321 * Math.sin(tilt), -0.32 + 0.321 * Math.cos(tilt), 0.54, 0.069, 0.692, 0, -tilt);
  line(ink, [0.255, 0.391, -0.27], [0.255, 1.014, -0.27], 0.016);
  box(orange, 0.343, 0.939, -0.27, 0.181, 0.129, 0.015, 0, 0, 0.18 * Math.sin(time * 3));
  const rose = 0.334 + 0.457 * open;
  line(leaf, [0, 0.332, 0.184], [0, rose, 0.184], 0.024);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + time * (0.45 + arrival * 0.21);
    oval(0xffb521, 0.074 * Math.sin(a), rose + 0.074 * Math.cos(a), 0.185, 0.064, 0.123, 0.047, -a);
  }
  oval(0x672c20, 0, rose, 0.205, 0.115, 0.112, 0.069);
}

export function tram({ time, actor, look, close, arrival, stand, box, oval, line, shadow }: Performance) {
  const t = mod(time, 10.1), u = smooth(t / 3.2) - smooth((t - 5) / 3.2);
  const door = Math.max(pulse(t, 3.3, 4.93, 0.42), pulse(t, 8.29, 10.04, 0.42), arrival, close * 0.65);
  actor(0, -0.352, -0.378, 0.17, { coat: lake, scarf: cream, look: 0.47 * (u - 0.5) + look * 0.47,
    left: [-0.089, 1.103, 0.284], right: [0.09, 1.103, 0.284] });
  box(ink, 0, 1.117, 0.315, 0.191, 0.086, 0.087);
  stand();
  for (const k of sides) box(0x636873, 0, 0.017, 0.334 + k * 0.064, 1.966, 0.025, 0.013);
  for (let i = -10; i <= 10; i++) box(0x775029, i * 0.094, 0.008, 0.334, 0.024, 0.014, 0.19);
  stand(mix(-0.541, 0.541, u), 0.334);
  shadow(0, 0, 0.54, 0.161);
  for (const s of sides) {
    for (const k of sides) oval(ink, s * 0.295, 0.064, k * 0.065, 0.086, 0.086, 0.031);
    box(0x126951, s * 0.217, 0.186, 0, 0.419, 0.201, 0.173);
    box(0xf4c654, s * 0.217, 0.269, 0, 0.421, 0.044, 0.176);
    box(0x193348, s * 0.408, 0.231, 0, 0.048, 0.081, 0.15);
    box(ink, s * 0.216, 0.165, 0.089, 0.131, 0.154, 0.013);
    for (const k of sides) {
      box(0x26485a, s * 0.218 + k * 0.138, 0.221, 0, 0.099, 0.063, 0.185);
      box(cream, s * 0.216 + k * (0.032 + door * 0.061), 0.163, 0.1, 0.061, 0.15, 0.017);
      oval(cream, s * 0.43, 0.135, k * 0.059, 0.021, 0.034, 0.032);
    }
    line(ink, [s * 0.066, 0.287, 0], [0, 0.386, 0], 0.013);
  }
  box(ink, 0, 0.381, 0, 0.025, 0.023, 0.167);
}

export function pinwheel({ time, arrival, close, actor, oval, box, line, look }: Performance) {
  for (const s of sides) {
    const raise = 0.25 * (s < 0 ? close : arrival);
    const y = 1.019 + raise;
    const hand: Point = [s * 0.28, y, 0.242];
    if (!actor(s, s * 0.38, 0, -s * 0.25, { coat: s > 0 ? lake : cherry, scarf: 0xffc124, look: look * 0.7,
      left: s < 0 ? hand : undefined, right: s === 1 ? hand : undefined }, s === 1 ? 0.89 : 1)) continue;
    const h = y + 0.521;
    line(0xae804e, hand, [hand[0], h, 0.242], 0.026);
    const spin = s * (time * 1.06 + TAU * (arrival * 2.5 + close * 0.67));
    for (let k = 0; k < 6; k++) {
      const a = spin + k * TAU / 6;
      box([0xffc452, 0x1baaa1, 0xe84167][k % 3], hand[0] + 0.129 * Math.cos(a), h + 0.129 * Math.sin(a),
        0.27, 0.245, 0.097, 0.024, a + 0.21, 0.16);
    }
    oval(cream, hand[0], h, 0.306, 0.083, 0.081, 0.071);
  }
}
