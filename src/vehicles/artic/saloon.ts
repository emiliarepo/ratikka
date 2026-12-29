import type { Group, Vector2Tuple, Vector3Tuple } from 'three';
import type { Work } from '../../core/works.js';
import { initialLevel } from '../../render/levels.js';
import { strap, Straps } from '../straps.js';
import type { Row, Opening } from '../saloon/layout.js';
import type { Bench } from '../saloon/sunlight.js';
import { batch, type Batch } from './geometry.js';
import { inside } from './finishes.js';
import { outline, places, seat } from './seat.js';

const alloy = 0xb3c2ca,
  trim = 0x46525c,
  shell = 0xd4dcdd,
  ochre = 0xe29b38,
  yellow = 0xffbc22;
/** Height of the rails that the hand straps hang from, in metres. */
const STRAP = 2.38;
/** Three straps at each door. They swing, so they have a mesh of their own. */
export function* hangStraps(root: Group, finishes: Parameters<typeof batch>[1], openings: Record<number, Opening[]>, first: number): Work {
  const places = [-1, 1].flatMap((s) => openings[s].flatMap((door) => [-1, 0, 1].map((j) => [s * 0.412, door.z + j * 0.31] as const)));
  if (!places.length) return;
  const straps = new Straps(places.map(([x, z], n) => strap(x, z, first + n)), STRAP), { surface, rod, finishing } = batch(straps, finishes);
  root.add(straps);
  straps.draw((from, to, part) => {
    surface(part === 'band' ? 3 : 4);
    rod(part === 'band' ? trim : alloy, from, to, part === 'band' ? 0.014 : 0.012);
  });
  yield* finishing();
  straps.settle();
}
/** What shades of a seat: its cushion and shell, and the box it stands on. */
export const bench: Bench = { half: 0.17, base: 0, pan: 0.46, deep: 0.16, top: 1.25, back: [0.13, 0.2], foot: [0.21, 0.155] };
/** The yellow stop button around a pole, which bulges towards the door on its side `d`. */
function stopButton({ box, rod, grid }: Batch, x: number, y: number, z: number, d: number) {
  if (initialLevel.compact) {
    box(yellow, x, y, z, 0.075, 0.176, 0.073);
    box(0xad2417, x, y, z + d * 0.039, 0.049, 0.051, 0.011);
    return;
  }
  const count = 16, rows = [[-0.09, 0.55], [-0.085, 0.8], [-0.07, 0.95], [-0.042, 1], [0.042, 1], [0.07, 0.95], [0.085, 0.8], [0.09, 0.55], [0.09, 0.3]];
  grid(yellow, count, rows.length, (i, j) => {
    const [h, w] = rows[j], a = (i / count) * 2 * Math.PI, swell = Math.abs(h) < 0.05 ? 0.012 : 0;
    // Between a circle and a square.
    const r = 0.034 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.55;
    return [x + d * r * w * Math.sin(a), y + h, z + d * (r * w * Math.cos(a) + swell * Math.max(0, Math.cos(a)))];
  }, true);
  rod(0xad2417, [x, y, z + d * 0.042], [x, y, z + d * 0.052], 0.019, 'paint', 16);
}
/** A round sign for prams, 9 cm wide, on the side of a bulkhead that looks towards `way`. */
function pramSign({ grid, surface }: Batch, x: number, y: number, z: number, way: number) {
  let lift = 0;
  const shape = (color: number, points: readonly Vector2Tuple[], u = 0, v = 0, middle: Vector2Tuple = [0, 0]) => {
    lift += 0.0008;
    // Points run anticlockwise as seen from the side that shows.
    grid(color, points.length, 2, (i, j) => {
      const [a, b] = j ? middle : points[i];
      return [x + way * (u + a), y + v + b, z + way * lift];
    }, true);
  };
  const arc = (r: number, from: number, to: number, n: number): Vector2Tuple[] =>
    Array.from({ length: n + 1 }, (_, i) => [r * Math.cos(from + ((to - from) * i) / n), r * Math.sin(from + ((to - from) * i) / n)]);
  const blue = 0x1d4f8c, white = 0xe8ebe8;
  surface(3);
  shape(white, outline({ across: 0.045, along: 0.045, corner: 0.009, thick: 0 }, 0));
  shape(blue, outline({ across: 0.0415, along: 0.0415, corner: 0.006, thick: 0 }, 0));
  // The basket, its hood, the handle and two wheels.
  shape(white, arc(0.0215, Math.PI, 2 * Math.PI, 10), -0.003, 0.003, [0, -0.008]);
  shape(white, [[0, 0], ...arc(0.0215, 0, Math.PI / 2, 6)], -0.0015, 0.0055, [0.008, 0.008]);
  shape(white, [[-0.034, 0.014], [-0.0245, 0.0005], [-0.0205, 0.0005], [-0.031, 0.017]], 0, 0, [-0.0275, 0.008]);
  for (const u of [-0.0135, 0.0085]) shape(white, arc(0.0058, 0, 2 * Math.PI * (11 / 12), 11), u, -0.0265);
  surface(5);
}
export function saloon(
  b: Batch, start: number, stop: number,
  rows: Record<number, Row[]>, openings: Record<number, Opening[]>, classic: boolean,
) {
  const { box, rod, strip, grid, surface } = b, cloth = classic ? 0x337894 : ochre;
  const z = (start + stop) / 2,
    d = stop - start;
  surface(5);
  box(0x555e68, 0, 0.353, z, 2.29, 0.014, d);
  box(0xe2e6e5, 0, 2.73, z, 2.26, 0.087, d);
  for (const s of [-1, 1]) {
    const cove = [
      [0.669, 2.699, 0.63],
      [0.696, 2.579, 1.14],
      [0.738, 2.526, 1.1],
      [0.819, 2.497, 0.94],
      [1.019, 2.497, 0.79],
      [1.119, 2.443, 0.45],
    ];
    grid(shell, cove.length, 2, (i, j) => {
      const [x, y, tone] = cove[i];
      return [s * x, y, j ? stop : start, tone];
    });
    for (const x of [0.885, 0.903, 0.921]) box(trim, s * x, 2.497, z, 0.01, 0.01, d);
    for (let i = 1; i <= 3; i++) {
      const p = start + (i * d) / 4;
      rod(alloy, [s * 0.412, 2.383, p], [s * 0.412, 2.69, p], 0.014, 'paint', 6);
      rod(trim, [s * 0.412, 2.383, p - 0.028], [s * 0.412, 2.383, p + 0.028], 0.024, 'paint', 6);
      if (s > 0) box(0xa6b1b5, 0, 2.685, p, 0.921, 0.006, 0.008);
    }
    box(trim, s * 0.565, 2.672, z, 0.175, 0.038, d);
    box(0xece6db, s * 0.565, 2.65, z, 0.125, 0.02, d - 0.01, 'glow');
    surface(4);
    rod(alloy, [s * 0.412, 2.383, start], [s * 0.412, 2.383, stop], 0.019);
    for (const door of openings[s]) {
      for (const t of [-1, 1]) {
        const pos = door.z + t * (door.width / 2 + 0.065);
        rod(alloy, [s * 0.603, 0.36, pos], [s * 0.603, 2.197, pos], 0.021);
        rod(alloy, [s * 0.603, 2.197, pos], [s * 0.412, 2.383, pos], 0.021);
        surface(3);
        stopButton(b, s * 0.606, 1.408, pos, -t);
        surface(4);
      }
      surface(3);
      box(trim, s * 1.058, 2.474, door.z, 0.197, 0.16, door.width - 0.01);
    }
    for (const [p, facing] of rows[s]) {
      const centre = s * 0.711;
      surface(5);
      // Kick space and soft penumbra beneath each cantilevered bank.
      box(0x293640, centre, 0.418, p, 0.713, 0.115, 0.31);
      box(0x788791, centre, 0.473, p, 0.762, 0.036, 0.374);
      box(0xabb7bb, centre, 0.59, p, 0.781, 0.265, 0.362);
      box(trim, centre, 0.737, p, 0.816, 0.054, 0.422);
      // Above the phone steps the floor works out its own shade.
      if (initialLevel.compact) grid(0x555e68, 4, 4, (i, j) => [
        centre + s * [-0.56, -0.39, 0.31, 0.42][i],
        0.364,
        p + [-0.369, -0.19, 0.19, 0.369][j],
        i === 0 || j === 0 || j === 3 ? 1 : 0.16,
      ]);
      for (const place of places) seat(b, cloth, s, place, p, facing);
      surface(4);
      const hand = (u: number, y: number): Vector3Tuple => [s * u, y, p + facing * (0.172 + 0.09 * (y - 0.74))];
      const bends: Vector2Tuple[] = [
        [0.282, 0.734],
        [0.271, 1.38],
        [0.282, 1.436],
        [0.309, 1.462],
        [0.361, 1.462],
        [0.382, 1.438],
        [0.382, 1.367],
      ];
      for (let i = 1; i < bends.length; i++)
        rod(alloy, hand(...bends[i - 1]), hand(...bends[i]), 0.016, 'paint', 6);
      surface(3);
      rod(trim, hand(0.27, 1.16), hand(0.271, 1.363), 0.021);
      rod(0xe4af32, hand(0.271, 1.355), hand(0.271, 1.37), 0.026);
    }
    surface(5);
  }
  for (const t of [-1, 1]) {
    const p = z + t * (d / 2 - 0.055);
    box(trim, 0, 2.44, p, 1, 0.255, 0.082);
    for (const s of [-1, 1]) {
      box(0x9ca7ac, s * 0.987, 1.5, p, 0.305, 2.277, 0.06);
      box(0x9ca7ac, s * 0.574, 2.512, p, 0.578, 0.265, 0.06);
      box(0x9ca7ac, s * 0.758, 2.315, p, 0.163, 0.208, 0.067);
      // Beside a wide door, where whoever waits with a pram looks.
      if (initialLevel.detail === 2 && openings[s].some((door) => door.width > 1 && Math.abs(door.z - p) < 1.5)) pramSign(b, s * 0.955, 1.585, p - t * 0.0305, -t);
    }
    strip(
      0xffffff,
      [
        [t * 0.465, 2.344, p - t * 0.043],
        [-t * 0.465, 2.344, p - t * 0.043],
      ],
      [
        [t * 0.465, 2.535, p - t * 0.043],
        [-t * 0.465, 2.535, p - t * 0.043],
      ],
      'print',
      inside,
    );
  }
  surface(0);
}
