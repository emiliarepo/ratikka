import type { Batch } from './batch.js';
import { coupler, rubber, type Shell } from './cab.js';
import { GLASS, LED, RED, WHITE } from './finish.js';
import { letter, logo } from './sm2-print.js';
import type { NoseShape } from './type.js';

export const white = 0xe6e5df,
  green = 0x17a045,
  skirt = 0x4b5156,
  roof = 0x8d9192;
const dark = 0x1b2124,
  lamp = 0xc4cac6;
/** Where the colours meet: the skirt, the green, the white and the grey roof. */
export const [sill, belt, eaves, crown] = [0.95, 1.74, 3.05, 3.92];

/** Half the width of the car at a height. The roof is one arch from side to side. */
export const halfWidth = (y: number) => 1.6 * (1 - Math.max(0, (y - eaves) / (crown - eaves)) ** 2.3) ** (1 / 2.3);

export const sm2Nose: NoseShape = {
  join: 25.5,
  tip: 26.04,
  rake: 0.022,
  shoulder: (y) => Math.min(1.05, 1.6 - halfWidth(Math.min(y, crown))),
  // Flat, with tight round corners.
  plan: (angle) => Math.max(0, Math.cos(angle)) ** 0.6,
};

export function sm2Face(batch: Batch, { surface, ribbon }: Shell, end: number, high: boolean) {
  const { quad, rod, box } = batch;
  const levels = [0.5, 0.72, sill, belt, 2.1, 2.6, eaves, 3.2, 3.35, 3.5, 3.64, 3.76, 3.84, 3.89];
  const top = levels[levels.length - 1],
    round = high ? 12 : 7;
  for (let i = 1; i < levels.length; i++) {
    const lo = levels[i - 1],
      hi = levels[i],
      ink = hi <= sill ? skirt : hi <= belt ? green : hi <= eaves ? white : roof;
    for (const s of [-1, 1]) {
      ribbon(0, s, lo, hi, ink, 0, 0, undefined, 4);
      ribbon(s, 2 * s, lo, hi, ink, 0, 0, undefined, round);
    }
  }
  /** A window with round corners. `wide` is its width in metres. */
  function window(a: number, b: number, lo: number, hi: number, wide: number, r: number, ink: number, off: number, kind = 0) {
    const inset = (f: number) => {
      const d = Math.min(f, 1 - f) * wide;
      return high && d < r ? r - Math.sqrt(r * r - (r - d) ** 2) : 0;
    };
    ribbon(a, b, (f) => lo + inset(f), (f) => hi - inset(f), ink, off, kind, undefined, high ? 14 : 6);
  }
  for (const s of [-1, 1]) {
    // The windscreens reach round the corners.
    window(0.27 * s, 1.52 * s, 2.17, 3.01, 1.18, 0.14, rubber, 0.012);
    window(0.31 * s, 1.48 * s, 2.21, 2.97, 1.1, 0.12, 0x2c3a40, 0.02, GLASS);
    // A white and a red lamp side by side on an oval plate.
    const at = (t: number, off: number) => surface(s * t, 1.36, off);
    ribbon(0.72 * s, 1.16 * s, 1.21, 1.51, 0x13893a, 0.05, 0, undefined, 6);
    for (const t of [0.72, 1.16]) rod(at(t, 0), at(t, 0.05), 0.15, 0x13893a, high ? 14 : 8);
    for (const [t, r, kind] of [
      [1.1, 0.1, WHITE],
      [0.76, 0.055, RED],
    ] as const) {
      rod(at(t, 0.04), at(t, 0.085), r + 0.02, 0x9aa19f, high ? 14 : 8);
      rod(at(t, 0.08), at(t, 0.095), r, kind === WHITE ? lamp : 0x7a1420, high ? 14 : 8, kind * end);
    }
    // Square buffer beams with black ends.
    box(0.98 * s, 1.06, -end * 26.16, 0.4, 0.26, 0.5, green);
    box(0.98 * s, 1.06, -end * 26.48, 0.41, 0.27, 0.16, 0x23272a);
    if (high) {
      // Wipers, a handrail, and two mirrors on an arm.
      for (const [t0, y0, t1, y1] of [
        [0.8, 2.13, 0.48, 2.5],
        [0.48, 2.5, 0.44, 2.82],
      ]) rod(surface(s * t0, y0, 0.05), surface(s * t1, y1, 0.04), 0.013, rubber, 4);
      for (const [a, b] of [[0.06, 0.66], [0.9, 1.16]]) rod(surface(s * a, 2.09, 0.05), surface(s * b, 2.09, 0.05), 0.017, white, 5);
      const x = s * 1.79;
      for (const y of [2.42, 2.8]) box(x, y, -end * 25.42, 0.2, 0.3, 0.08, 0x23272a);
      for (const y of [2.28, 2.96]) rod([s * 1.59, y, -end * 25.3], [x, y, -end * 25.42], 0.016, rubber, 5);
      box(0.98 * s, 1.2, -end * 26.16, 0.34, 0.03, 0.3, 0x0f6f30);
    }
    for (let i = 0; i < 12; i++)
      for (const [y, ink] of [
        [top, roof],
        [levels[0], rubber],
      ] as const) {
        const a = surface((s * i) / 6, y),
          b = surface((s * (i + 1)) / 6, y);
        quad(a, b, [b[0], y, -end * sm2Nose.join], [a[0], y, -end * sm2Nose.join], ink);
      }
    // The plough under the front, cut away towards the sides.
    quad([0, 0.18, -end * 26.1], [1.05 * s, 0.18, -end * 25.95], [1.32 * s, 0.52, -end * 25.85], [0, 0.52, -end * 26.02], 0x666c70);
    quad([1.05 * s, 0.18, -end * 25.95], [1.32 * s, 0.52, -end * 25.85], [1.42 * s, 0.52, -end * 24.9], [1.42 * s, 0.52, -end * 24.9], 0x666c70);
  }
  // The gangway door in the middle has a window with the letter of the line.
  window(-0.165, 0.165, 2.17, 2.99, 0.3, 0.08, rubber, 0.012);
  window(-0.135, 0.135, 2.21, 2.95, 0.25, 0.06, 0x223036, 0.02, GLASS);
  ribbon(-0.12, 0.12, 2.6, 2.88, 0xffffff, 0.028, LED, letter, 2);
  ribbon(-0.2, 0.2, 1.4, 1.6, 0xffffff, 0.01, 0, logo, 4);
  // The coupler hangs in a dark opening.
  ribbon(-0.55, 0.55, 0.62, 1.17, dark, 0.014, 0, undefined, 6);
  // Two lamps side by side, high on the dome.
  rod(surface(0, 3.5, 0), surface(0, 3.5, 0.05), 0.2, 0x3b4145, high ? 14 : 8);
  for (const x of [-0.12, 0.12]) {
    rod(surface(x, 3.54, 0.03), surface(x, 3.54, 0.15), 0.118, 0x3b4145, high ? 14 : 8);
    rod(surface(x, 3.54, 0.15), surface(x, 3.54, 0.165), 0.1, lamp, high ? 14 : 8, WHITE * end);
  }
  if (high) {
    rod(surface(-0.2, 3.12, 0.05), surface(0.2, 3.12, 0.05), 0.016, roof, 5);
    for (const [x, r] of [[-0.55, 0.08], [0.5, 0.045]]) rod([x, 3.7, -end * 25.4], [x, 4.06, -end * 25.4], r, 0x777c7e, 8);
  }
  coupler(batch, end, high, -10.975);
}
