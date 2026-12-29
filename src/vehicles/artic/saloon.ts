import type { Group, Vector2Tuple, Vector3Tuple } from 'three';
import type { Work } from '../../core/works.js';
import { strap, Straps } from '../straps.js';
import type { Row, Opening } from '../saloon/layout.js';
import { batch, type Batch } from './geometry.js';
import { inside } from './finishes.js';

const alloy = 0xb3c2ca,
  trim = 0x46525c,
  shell = 0xd4dcdd,
  ochre = 0xe29b38;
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
export function saloon(
  { box, rod, strip, grid, surface }: Batch, a: number, b: number,
  rows: Record<number, Row[]>, openings: Record<number, Opening[]>, classic: boolean,
) {
  const seat = classic ? 0x337894 : ochre;
  const z = (a + b) / 2,
    d = b - a;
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
      return [s * x, y, j ? b : a, tone];
    });
    for (const x of [0.885, 0.903, 0.921]) box(trim, s * x, 2.497, z, 0.01, 0.01, d);
    for (let i = 1; i <= 3; i++) {
      const p = a + (i * d) / 4;
      rod(alloy, [s * 0.412, 2.383, p], [s * 0.412, 2.69, p], 0.014, 'paint', 6);
      rod(trim, [s * 0.412, 2.383, p - 0.028], [s * 0.412, 2.383, p + 0.028], 0.024, 'paint', 6);
      if (s > 0) box(0xa6b1b5, 0, 2.685, p, 0.921, 0.006, 0.008);
    }
    box(trim, s * 0.565, 2.672, z, 0.175, 0.038, d);
    box(0xece6db, s * 0.565, 2.65, z, 0.125, 0.02, d - 0.01, 'glow');
    surface(4);
    rod(alloy, [s * 0.412, 2.383, a], [s * 0.412, 2.383, b], 0.019);
    for (const door of openings[s]) {
      for (const t of [-1, 1]) {
        const pos = door.z + t * (door.width / 2 + 0.065);
        rod(alloy, [s * 0.603, 0.36, pos], [s * 0.603, 2.197, pos], 0.021);
        rod(alloy, [s * 0.603, 2.197, pos], [s * 0.412, 2.383, pos], 0.021);
        surface(3);
        box(0xffbc22, s * 0.606, 1.408, pos, 0.075, 0.176, 0.073);
        box(0xad2417, s * 0.606, 1.409, pos + t * -0.039, 0.049, 0.051, 0.011);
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
      grid(0x555e68, 4, 4, (i, j) => [
        centre + s * [-0.56, -0.39, 0.31, 0.42][i],
        0.364,
        p + [-0.369, -0.19, 0.19, 0.369][j],
        i === 0 || j === 0 || j === 3 ? 1 : 0.16,
      ]);
      for (const x of [s * 0.495, s * 0.926]) {
        // Horizontal sections wrap from the centre of the face around both
        // bolsters to the reverse. The lumbar roll projects into the seat.
        const contour = [
          [0, 1],
          [0.7, 1],
          [0.93, 0.88],
          [1, 0.38],
          [0.95, 0],
          [0, 0],
          [-0.95, 0],
          [-1, 0.38],
          [-0.93, 0.88],
          [-0.7, 1],
        ];
        function pad(
          color: number, levels: [y: number, width: number, offset: number, depth: number, shade: number][],
          cup: number, base = 0.192,
        ) {
          grid(
            color,
            contour.length,
            levels.length,
            (i, j) => {
              const [u, t] = contour[i],
                [y, w, offset, depth, shade] = levels[j];
              const z = base + offset - t * depth - cup * u * u;
              // Taper only the outer bolster into the window lining.
              const width = Math.abs(x) > 0.7 && u * s > 0 ? Math.min(w, 0.143) : w;
              return [x + width * u, y, p + facing * z, shade * (0.83 + 0.17 * t + 0.12 * u)];
            },
            true,
          );
        }
        surface(5);
        pad(
          0xd0d5d3,
          [
            [0.751, 0.189, 0.026, 0.015, 0.32],
            [0.793, 0.206, 0.047, 0.068, 0.56],
            [1.23, 0.203, 0.082, 0.062, 0.9],
            [1.381, 0.198, 0.094, 0.056, 1],
            [1.419, 0.172, 0.074, 0, 1.14],
          ],
          0.027,
        );
        surface(2);
        pad(
          seat,
          [
            [0.808, 0.175, -0.025, 0, 0.26],
            [0.854, 0.193, 0.007, 0.084, 0.43],
            [0.989, 0.19, 0.018, 0.104, 0.98],
            [1.18, 0.184, 0.033, 0.08, 0.83],
            [1.349, 0.187, 0.052, 0.082, 1.06],
            [1.39, 0.174, 0.059, 0.071, 1.15],
            [1.404, 0.154, 0.038, 0, 0.84],
          ],
          0.034,
        );
        // Rolled waterfall edge, slight transverse dish and shaded rear seam.
        pad(
          seat,
          [
            [0.758, 0.184, 0.159, 0.372, 0.38],
            [0.782, 0.203, 0.17, 0.414, 0.66],
            [0.843, 0.201, 0.152, 0.39, 1],
            [0.863, 0.183, 0.135, 0.343, 1.04],
            [0.862, 0.18, 0.086, 0.238, 1.02],
            [0.865, 0.18, -0.034, 0, 1.02],
          ],
          0.014,
          0,
        );
        surface(4);
        for (const u of [-0.061, 0.061]) {
          rod(
            alloy,
            [x + u, 1.391, p + facing * 0.257],
            [x + u, 1.49, p + facing * 0.267],
            0.012,
            'paint',
            6,
          );
        }
        surface(2);
        pad(
          seat,
          [
            [1.444, 0.116, 0.068, 0, 0.51],
            [1.46, 0.145, 0.116, 0.108, 0.82],
            [1.551, 0.15, 0.126, 0.125, 1],
            [1.599, 0.132, 0.109, 0.094, 1.15],
            [1.61, 0.101, 0.063, 0, 1],
          ],
          0.017,
        );
      }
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
