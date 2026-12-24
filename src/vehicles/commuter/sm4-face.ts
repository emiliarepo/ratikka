import type { Batch } from './batch.js';
import { coupler, rubber, steel, type Shell } from './cab.js';
import { GLASS, LED, RED, WHITE } from './finish.js';
import { logo, sign } from './sm4-print.js';
import type { NoseShape } from './type.js';

export const cream = 0xecebe5,
  green = 0x5fae3a,
  skirt = 0x5b6064;
const white = 0xffffff,
  dark = 0x1b2124;

export const sm4Nose: NoseShape = {
  join: 24.35,
  tip: 26.6,
  rake: 0.13,
  // The roof curves over to the front, and the sides stay upright to the eaves.
  shoulder: (y) => 0.62 * Math.max(0, y - 3.55) ** 1.7,
  // Almost flat, with round corners.
  plan: (angle) => Math.max(0, Math.cos(angle)) ** 0.5,
};
/** The stripe below the windows goes round the front too. */
export const stripe = [1.42, 1.72] as const;

export function sm4Face(batch: Batch, { surface, ribbon }: Shell, end: number, high: boolean) {
  const { quad, rod, box } = batch;
  const levels = [0.42, 0.72, 1.12, stripe[0], stripe[1], 2, 2.4, 2.8, 3.2, 3.55, 3.75, 3.92, 4.06, 4.17, 4.25, 4.3];
  const round = high ? 16 : 9;
  for (const s of [-1, 1]) {
    for (let i = 1; i < levels.length; i++) {
      const lo = levels[i - 1],
        hi = levels[i],
        ink = lo === stripe[0] ? green : cream;
      ribbon(0, s, lo, hi, ink, 0, 0, undefined, 4);
      ribbon(s, 2 * s, lo, hi, ink, 0, 0, undefined, round);
    }
    // The windscreen is one flat pane with the sign behind the glass.
    ribbon(0, 1.12 * s, 2.06, 3.52, rubber, 0.014, 0, undefined, 6);
    for (const [lo, hi] of [[2.12, 2.6], [2.6, 3.05], [3.05, 3.2]]) ribbon(0, 1.08 * s, lo, hi, 0x2c3a40, 0.024, GLASS, undefined, 6);
    ribbon(0, 1.08 * s, 3.2, 3.46, 0x10161a, 0.024, 0, undefined, 6);
    // Round lamps in a dark housing that widens towards the side.
    ribbon(0.62 * s, 1.36 * s, (f) => 1.3 + 0.06 * f, (f) => 1.5 + 0.14 * f, dark, 0.02, 0, undefined, 6);
    for (const [t, r, kind] of [
      [0.84, 0.088, WHITE],
      [1.12, 0.07, RED],
    ] as const) {
      const at = (off: number) => surface(s * t, 1.42 + 0.035 * (t - 0.8), off);
      rod(at(0.022), at(0.045), r + 0.022, steel, high ? 14 : 8);
      rod(at(0.04), at(0.056), r, kind === WHITE ? 0xc4cac6 : 0x5a1420, high ? 14 : 8, kind * end);
    }
    // The driver's side window, low at the front and tall at the back.
    ribbon(1.4 * s, 1.93 * s, (f) => 2.28 - 0.1 * f, (f) => 2.86 + 0.28 * f, rubber, 0.012, 0, undefined, 6);
    ribbon(1.45 * s, 1.91 * s, (f) => 2.35 - 0.09 * f, (f) => 2.82 + 0.24 * f, 0x1a2931, 0.022, GLASS, undefined, 6);
    // Buffers beside the open coupler.
    rod([s * 0.9, 0.98, -end * 26.3], [s * 0.9, 0.98, -end * 27.02], 0.13, 0x23282b, high ? 12 : 8);
    rod([s * 0.9, 0.98, -end * 27.02], [s * 0.9, 0.98, -end * 27.1], 0.22, 0x33393d, high ? 14 : 8);
    if (high) {
      ribbon(1.02 * s, 2 * s, 1.115, 1.125, 0x9a9b96, 0.008);
      for (let i = 0; i < 8; i++) ribbon(1.95 * s, 1.965 * s, 0.7 + i * 0.35, 1.05 + i * 0.35, 0x8d8f8b, 0.006, 0, undefined, 1);
      // A mirror behind the front corner, and the wipers.
      const arm = surface(s * 1.42, 2.95, 0.03);
      rod(arm, [arm[0] + 0.14 * end * s, 2.95, arm[2]], 0.02, rubber, 5);
      box(arm[0] + 0.17 * end * s, 2.76, arm[2], 0.1, 0.38, 0.14, rubber);
      for (const [t0, y0, t1, y1] of [
        [0.98, 2.1, 0.5, 2.62],
        [0.76, 2.36, 0.34, 2.92],
      ])
        for (let i = 0; i < 4; i++) {
          const at = (k: number) => surface(s * (t0 + ((t1 - t0) * k) / 4), y0 + ((y1 - y0) * k) / 4, 0.04);
          rod(at(i), at(i + 1), 0.014, rubber, 4);
        }
    }
    for (let i = 0; i < 12; i++) {
      const roof = [surface((s * i) / 6, 4.3), surface((s * (i + 1)) / 6, 4.3)],
        floor = [surface((s * i) / 6, 0.42), surface((s * (i + 1)) / 6, 0.42)];
      for (const [[a, b], y, ink] of [
        [roof, 4.3, 0xc9c9c4],
        [floor, 0.42, rubber],
      ] as const)
        quad(a, b, [b[0], y, -end * sm4Nose.join], [a[0], y, -end * sm4Nose.join], ink);
    }
    // The plough under the front.
    quad([0, 0.17, -end * 26.62], [1.2 * s, 0.2, -end * 26.2], [1.36 * s, 0.44, -end * 26], [0, 0.44, -end * 26.6], 0xb9b7ae);
  }
  // The coupler hangs in a dark opening.
  ribbon(-0.62, 0.62, 0.74, 1.42, dark, 0.016, 0, undefined, 6);
  ribbon(-0.24, 0.24, 1.78, 1.99, white, 0.012, 0, logo, 4);
  ribbon(-0.8, 0.8, 3.22, 3.44, white, 0.034, LED, sign, 6);
  ribbon(-0.3, 0.3, 3.68, 3.9, dark, 0.02, 0, undefined, 4);
  for (const x of [-0.14, 0.14]) rod(surface(x, 3.79, 0.02), surface(x, 3.79, 0.045), 0.08, 0xc4cac6, high ? 12 : 8, WHITE * end);
  if (high) for (const x of [-0.08, 0.1]) rod([x, 4.36, -end * 25.2], [x, 4.36, -end * 25.75], 0.045, 0x4a4f50, 8);
  coupler(batch, end, high, -10.415);
}
