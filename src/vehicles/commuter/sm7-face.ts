import type { Batch, Rect } from './batch.js';
import { coupler, rubber, slate, steel, type Shell } from './cab.js';
import { GLASS, LED, RED, WHITE } from './finish.js';
import { logoOnGreen, sign } from './sm7-print.js';
import type { NoseShape } from './type.js';

export const green = 0x00a94f,
  grey = 0xa9aaa5,
  black = 0x15171a;
const white = 0xffffff;

export const sm7Nose: NoseShape = {
  join: 49.75,
  tip: 52.67,
  rake: 0.38,
  seat: 0.4,
  shoulder: (y) => 0.937 * Math.max(0, y - 3.5) ** 1.306,
  // Blunter than the Sm5: a wide front with tight corners.
  plan: (angle) => Math.max(0, Math.cos(angle)) ** 0.42,
};

/** Read a table of [height, t] pairs. */
const edge = (table: readonly (readonly [number, number])[]) => (y: number) => {
  const i = table.findIndex(([h]) => h >= y);
  if (i < 0) return table[table.length - 1][1];
  if (!i) return table[0][1];
  const [a, p] = table[i - 1],
    [b, q] = table[i];
  return p + ((q - p) * (y - a)) / (b - a);
};
// The black windscreen surround, then a grey band that sweeps up and back to the roof.
const surround = edge([[2.42, 1.17], [2.76, 1.22], [3.14, 1.27], [3.5, 1.3], [3.75, 1.46], [3.9, 1.72], [3.955, 2]]);
const sweep = edge([[2.42, 1.17], [2.47, 1.3], [2.76, 1.38], [3.14, 1.54], [3.3, 1.68], [3.42, 1.86], [3.52, 2]]);

export function sm7Face(batch: Batch, { surface, normal, ribbon }: Shell, end: number, high: boolean) {
  const { quad, rod, box } = batch;
  const levels = [0.62, 0.81, 1.03, 1.42, 1.7, 1.84, 2.1];
  const upper = [2.42, 2.6, 2.76, 2.95, 3.14, 3.3, 3.42, 3.52, 3.65, 3.8, 3.9, 3.955, 4.05, 4.15, 4.24, 4.3];
  const round = high ? 18 : 10;
  for (const s of [-1, 1]) {
    for (let i = 1; i < levels.length; i++) {
      // The open coupler hatch takes the middle of the lower front.
      ribbon(0, s, levels[i - 1], levels[i], levels[i] <= 1.7 ? 0x0d0f11 : green, 0, 0, undefined, 4);
      ribbon(s, 2 * s, levels[i - 1], levels[i], green, 0, 0, undefined, round);
    }
    // The surround ends in a shallow V above the operator's name.
    const vee = (f: number) => 2.18 + 0.21 * f;
    ribbon(0, 1.17 * s, 2.1, vee, green, 0, 0, undefined, 5);
    ribbon(0, 1.17 * s, vee, 2.42, black, 0, 0, undefined, 5);
    ribbon(1.17 * s, 2 * s, 2.1, 2.42, green, 0, 0, undefined, round);
    for (let i = 1; i < upper.length; i++) {
      const lo = upper[i - 1],
        hi = upper[i];
      // Slanted colour edges, so the shell needs no second layer.
      const strip = (from: (y: number) => number, to: (y: number) => number, ink: number, steps: number) => {
        for (let j = 0; j < steps; j++) {
          const t = (y: number, k: number) => s * (from(y) + ((to(y) - from(y)) * k) / steps);
          const corners = [[lo, j + 1], [lo, j], [hi, j], [hi, j + 1]] as const;
          const [a, b, c, d] = corners.map(([y, k]) => surface(t(y, k), y));
          const [e, f, g, h] = corners.map(([y, k]) => normal(t(y, k), y));
          quad(a, b, c, d, ink, 0, undefined, [e, f, g, h]);
        }
      };
      const n = high ? 6 : 3;
      strip(() => 0, surround, black, n + 1);
      if (sweep(lo) > surround(lo) || sweep(hi) > surround(hi)) strip(surround, (y) => Math.max(surround(y), sweep(y)), grey, n);
      if (sweep(lo) < 2) strip(sweep, () => 2, green, n + 2);
    }
    for (let i = 0; i < 6; i++) ribbon(0, 0.97 * s, 2.58 + 0.2 * i, 2.78 + 0.2 * i, 0x26333a, 0.014, GLASS, undefined, 4);
    ribbon(0, 1.0 * s, (f) => 2.44 + 0.08 * f, (f) => 2.47 + 0.08 * f, steel, 0.016, 0, undefined, 4);
    // Slanted lamp unit: white light in front, a red edge behind.
    const lamp = (t0: number, t1: number, y0: number, y1: number, ink: number, off: number, kind = 0) => {
      const at = (t: number, y: number) => surface(s * (t + 0.24 * ((y - 1.84) / 0.6)), y, off),
        steps = 3;
      for (let k = 0; k < steps; k++) {
        const a = y0 + ((y1 - y0) * k) / steps,
          b = y0 + ((y1 - y0) * (k + 1)) / steps;
        quad(at(t1, a), at(t0, a), at(t0, b), at(t1, b), ink, kind);
      }
    };
    lamp(1.02, 1.25, 1.83, 2.46, 0x0b0d0f, 0.012);
    lamp(1.05, 1.15, 1.88, 2.42, 0xb6bcbc, 0.024, WHITE * end);
    lamp(1.17, 1.205, 1.88, 2.42, 0x5a1420, 0.024, RED * end);
    lamp(1.05, 1.205, 1.85, 1.876, 0x5a1420, 0.024, RED * end);
    // The side window of the cab narrows towards the front.
    ribbon(1.46 * s, 1.9 * s, (f) => 2.5 - 0.11 * f, (f) => 2.68 + 0.4 * f, rubber, 0.014, 0, undefined, 6);
    ribbon(1.5 * s, 1.88 * s, (f) => 2.54 - 0.09 * f, (f) => 2.67 + 0.34 * f, 0x1a2931, 0.026, GLASS, undefined, 6);
    if (high) {
      // Joints of the moulded nose.
      ribbon(1.03 * s, 1.93 * s, 1.44, 1.45, 0x0a5a31, 0.006);
      for (let i = 0; i < 8; i++) ribbon(1.93 * s, 1.945 * s, 0.7 + i * 0.35, 1.05 + i * 0.35, 0x0a5a31, 0.006, 0, undefined, 1);
      // Wipers follow the curve of the glass: an arm and its blade.
      for (const [t0, y0, t1, y1] of [
        [0.12, 2.47, 0.6, 3.2],
        [0.55, 2.75, 0.66, 3.5],
      ])
        for (let i = 0; i < 4; i++) {
          const at = (k: number) => surface(s * (t0 + ((t1 - t0) * k) / 4), y0 + ((y1 - y0) * k) / 4, 0.045);
          rod(at(i), at(i + 1), 0.015, rubber, 4);
        }
    }
    for (let i = 0; i < 12; i++) {
      const a = surface((s * i) / 6, 4.3),
        b = surface((s * (i + 1)) / 6, 4.3);
      quad(a, b, [b[0], 4.3, -end * sm7Nose.join], [a[0], 4.3, -end * sm7Nose.join], black);
      // Close the shell from below.
      const c = surface((s * i) / 6, 0.62),
        d = surface((s * (i + 1)) / 6, 0.62);
      quad(c, d, [d[0], 0.62, -end * sm7Nose.join], [c[0], 0.62, -end * sm7Nose.join], rubber);
    }
    quad([0, 0.18, -end * 52.2], [1.2 * s, 0.22, -end * 51.5], [1.4 * s, 0.62, -end * 51.2], [0, 0.62, -end * 52.3], 0x26292c);
  }
  const name: Rect = logoOnGreen;
  ribbon(-0.36, 0.36, 1.8, 2.08, white, 0.014, 0, name, 4);
  ribbon(-0.6, 0.6, 3.56, 3.8, rubber, 0.024, 0, undefined, 4);
  ribbon(-0.57, 0.57, 3.59, 3.77, white, 0.034, LED, sign, 4);
  ribbon(-0.5, 0.5, 3.99, 4.17, slate, 0.012, 0, undefined, 4);
  ribbon(-0.3, 0.3, 4.02, 4.13, 0x9aa0a0, 0.024, WHITE * end, undefined, 3);
  coupler(batch, end, high, 15.6);
  box(0, 1.2, -end * 52.62, 0.86, 0.72, 0.5, 0x1d2023);
}
