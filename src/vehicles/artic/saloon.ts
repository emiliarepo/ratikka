import type { Group, Vector2Tuple, Vector3Tuple } from 'three';
import type { Work } from '../../core/works.js';
import { initialLevel } from '../../render/levels.js';
import { strap, Straps } from '../straps.js';
import type { Row, Opening } from '../saloon/layout.js';
import type { Hall, Solid } from '../saloon/gather.js';
import { WARM, WHITE, follows } from '../saloon/daylit.js';
import { batch, type Batch } from './geometry.js';
import { inside } from './finishes.js';
import { places, seat } from './seat.js';
import { curved, fittings, notices, pipe, round } from './fittings.js';

const rubber = 0x1b1d1f,
  alloy = 0xb3c2ca,
  trim = 0x46525c,
  shell = 0xd4dcdd,
  ochre = 0xe29b38,
  yellow = 0xffbc22;
/** Height of the rails that the hand straps hang from, in metres. */
const STRAP = 2.38;
/** Three straps at each door. On Ultra they also hang in the bodies that have no door, where `first` tells one body from the next. */
export function hangStraps(root: Group, finishes: Parameters<typeof batch>[1], openings: Record<number, Opening[]>, first: number): Work {
  const doors = (s: number) => follows() ? (openings[s].length ? openings[s].filter((d) => !d.single).map((d) => d.z) : [0]) : openings[s].map((d) => d.z);
  return strapsAt(root, finishes, [-1, 1].flatMap((s) => doors(s).flatMap((z) => [-1, 0, 1].map((j) => [s * 0.412, z + j * 0.31] as const))), STRAP, first);
}
/** Straps on rails at a height, as X and Z. They swing, so they have a mesh of their own. */
export function* strapsAt(root: Group, finishes: Parameters<typeof batch>[1], places: readonly (readonly [x: number, z: number])[], height: number, first: number, colour?: number): Work {
  if (!places.length) return;
  const straps = new Straps(places.map(([x, z], n) => strap(x, z, first + n)), height), b = batch(straps, finishes), { surface, rod, finishing } = b;
  root.add(straps);
  if (follows()) {
    const ink = colour ?? rubber, thick = colour ? 0.0062 : 0.0078;
    // A loop of rubber hangs from a clamp round the rail. Both its strands leave the clamp side by side.
    for (const { x, z, length, turn } of straps.straps) {
      const at = (u: number, down: number): Vector3Tuple => [x + u * Math.sin(turn), height - down, z + u * Math.cos(turn)];
      surface(3);
      rod(ink, at(-0.024, 0), at(0.024, 0), 0.0255, 'paint', 18);
      rod(ink, at(0, 0.012), at(0, 0.062), 0.0165, 'paint', 14);
      const strand = [[0.008, 0.05], [0.011, 0.1], [0.03, 0.2], [0.05, length - 0.05], [0.044, length - 0.008], [0.018, length]] as const;
      pipe(b, curved([...strand.map(([u, d]) => at(-u, d)), ...strand.toReversed().map(([u, d]) => at(u, d))]), thick, ink, 10);
    }
    yield* finishing();
    straps.settle();
    return;
  }
  straps.draw((from, to, part) => {
    surface(part === 'band' || colour ? 3 : 4);
    rod(colour ?? (part === 'band' ? trim : alloy), from, to, part === 'band' ? 0.014 : 0.012, 'paint', 8);
  });
  yield* finishing();
  straps.settle();
}
/** The yellow stop button around a pole, which bulges towards the door on its side `d`. */
export function stopButton({ box, rod, grid }: Batch, x: number, y: number, z: number, d: number) {
  if (initialLevel.compact) {
    box(yellow, x, y, z, 0.075, 0.176, 0.073);
    box(0xad2417, x, y, z + d * 0.039, 0.049, 0.051, 0.011);
    return;
  }
  if (follows()) {
    // As wide as the pole needs it to be, with a flat face towards whoever stands there.
    const count = 20, rows = [[-0.058, 0.45], [-0.055, 0.78], [-0.046, 0.95], [-0.03, 1], [0.03, 1], [0.046, 0.95], [0.055, 0.78], [0.058, 0.45], [0.058, 0.2]];
    grid(0xf0b019, count, rows.length, (i, j) => {
      const [h, w] = rows[j], a = (i / count) * 2 * Math.PI, r = 0.0245 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.6;
      return [x + r * w * Math.sin(a), y + h, z + d * (0.006 + r * w * Math.cos(a))];
    }, true);
    rod(0x5a1410, [x, y + 0.004, z + d * 0.03], [x, y + 0.004, z + d * 0.0325], 0.0155, 'paint', 20);
    rod(0xb3241b, [x, y + 0.004, z + d * 0.032], [x, y + 0.004, z + d * 0.0365], 0.0125, 'paint', 20);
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
/** The boxes that keep the daylight from the floor behind them: what each pair of seats stands on, their cushions, backs and headrests. */
export function furniture(rows: Record<number, Row[]>): Solid[] {
  const hide = [0.44, 0.26, 0.1] as const, grey = [0.42, 0.43, 0.43] as const;
  return [-1, 1].flatMap((s) => rows[s].flatMap(([z, facing]) => {
    const solid = (x: Vector2Tuple, y: Vector2Tuple, along: Vector2Tuple, ink: Solid['ink']): Solid => {
      const [l, r] = x.map((v) => s * v).sort((a, b) => a - b), [n, m] = along.map((v) => z + facing * v).sort((a, b) => a - b);
      return { from: [l, y[0], n], to: [r, y[1], m], ink };
    };
    return [
      solid([0.32, 1.09], [0.36, 0.76], [-0.2, 0.2], grey), solid([0.3, 1.07], [0.76, 0.86], [-0.24, 0.15], hide),
      solid([0.3, 1.07], [0.8, 1.41], [0.14, 0.27], hide), solid([0.34, 1.05], [1.43, 1.64], [0.18, 0.3], hide),
    ];
  }));
}
/** The same seats one by one, with their lean: everything that keeps the light from what lies close to it. */
export function standing(rows: Record<number, Row[]>): NonNullable<Hall['close']> {
  return [-1, 1].flatMap((s) => rows[s].flatMap(([z, facing]) => {
    const solid = (x: Vector2Tuple, y: Vector2Tuple, along: Vector2Tuple): Pick<Solid, 'from' | 'to'> => {
      const [l, r] = x.map((v) => s * v).sort((a, b) => a - b), [n, m] = along.map((v) => z + facing * v).sort((a, b) => a - b);
      return { from: [l, y[0], n], to: [r, y[1], m] };
    };
    return [solid([0.31, 1.09], [0.37, 0.785], [-0.2, 0.2]), ...places.flatMap(([middle, half]) => {
      const wide: Vector2Tuple = [middle - half, middle + half], head: Vector2Tuple = [middle - 0.14, middle + 0.14];
      return [
        solid(wide, [0.76, 0.85], [-0.235, 0.145]), solid(wide, [0.8, 1.1], [0.14, 0.2]), solid(wide, [1.1, 1.4], [0.165, 0.225]),
        solid(head, [1.485, 1.62], [0.25, 0.31]),
      ];
    })];
  }));
}
export function saloon(
  b: Batch, start: number, stop: number,
  rows: Record<number, Row[]>, openings: Record<number, Opening[]>, classic: boolean, end = false,
) {
  const { box, rod, strip, grid, surface } = b, cloth = classic ? 0x337894 : ochre;
  const z = (start + stop) / 2,
    d = stop - start,
    // The room is worked out here in full, so nothing needs a painted shade.
    lit = follows() && !classic,
    lining = lit ? 0xd8d8d3 : shell, portal = lit ? 0xc2c3be : 0x9ca7ac;
  surface(5);
  box(lit ? 0x33373a : 0x555e68, 0, 0.353, z, 2.29, 0.014, d);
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
    grid(lining, cove.length, 2, (i, j) => {
      const [x, y, tone] = cove[i];
      return [s * x, y, j ? stop : start, lit ? 1 : tone];
    });
    for (const x of [0.885, 0.903, 0.921]) box(trim, s * x, 2.497, z, 0.01, 0.01, d);
    for (let i = 1; i <= 3; i++) {
      const p = start + (i * d) / 4;
      if (!lit || !end) rod(alloy, [s * 0.412, 2.383, p], [s * 0.412, 2.69, p], 0.014, 'paint', round(6));
      if (!lit || !end) rod(trim, [s * 0.412, 2.383, p - 0.028], [s * 0.412, 2.383, p + 0.028], 0.024, 'paint', round(6));
      if (s > 0) box(0xa6b1b5, 0, 2.685, p, 0.921, 0.006, 0.008);
    }
    box(lit ? 0x6b7478 : trim, s * 0.565, 2.672, z, lit ? 0.1 : 0.175, 0.038, d);
    // A warm lamp shines up along the edge of the raised ceiling.
    if (lit) box(0xffcf8c, s * WARM[0], 2.671, z, 2 * WARM[1], 0.016, d - 0.01, 'glow');
    box(lit ? 0xf2dfc0 : 0xece6db, s * WHITE[0], 2.65, z, lit ? 2 * WHITE[1] : 0.125, 0.02, d - 0.01, 'glow');
    surface(4);
    if (!lit || !end) rod(alloy, [s * 0.412, 2.383, start], [s * 0.412, 2.383, stop], lit ? 0.0172 : 0.019, 'paint', lit ? 28 : 8);
    // By a wide door hangs a short rail for the straps.
    if (lit && end) for (const door of openings[s]) if (!door.single) {
      const reach = 0.56, x = s * 0.412;
      rod(alloy, [x, STRAP, door.z - reach], [x, STRAP, door.z + reach], 0.0165, 'paint', 28);
      for (const t of [-1, 1]) {
        rod(alloy, [x, STRAP - 0.0165, door.z + t * reach], [x, 2.69, door.z + t * reach], 0.0145, 'paint', 16);
        rod(alloy, [x, 2.668, door.z + t * reach], [x, 2.69, door.z + t * reach], 0.032, 'paint', 20);
      }
    }
    for (const door of openings[s]) {
      if (!lit) for (const t of [-1, 1]) {
        const pos = door.z + t * (door.width / 2 + 0.065);
        rod(alloy, [s * 0.603, 0.36, pos], [s * 0.603, 2.197, pos], 0.021);
        rod(alloy, [s * 0.603, 2.197, pos], [s * 0.412, 2.383, pos], 0.021);
        surface(3);
        stopButton(b, s * 0.606, 1.408, pos, -t);
        surface(4);
      }
      surface(lit ? 5 : 3);
      box(lit ? lining : trim, s * 1.058, 2.474, door.z, 0.197, 0.16, door.width - 0.01);
    }
    for (const [p, facing] of rows[s]) {
      const centre = s * 0.711;
      surface(5);
      // Kick space and soft penumbra beneath each cantilevered bank.
      if (!lit) {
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
      }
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
      if (lit) {
        // One bent tube, with a plate where it is screwed to the shell.
        pipe(b, curved([[0.282, 0.734], [0.273, 1.2], [0.273, 1.462], [0.382, 1.462], [0.382, 1.36]].map(([u, y]) => hand(u, y))), 0.0125, 0xb3bbbf);
        rod(0xb3bbbf, hand(0.282, 0.776), hand(0.282, 0.79), 0.0185, 'paint', 24);
        rod(0xb3bbbf, hand(0.382, 1.372), hand(0.382, 1.358), 0.0175, 'paint', 24);
        continue;
      }
      for (let i = 1; i < bends.length; i++)
        rod(alloy, hand(...bends[i - 1]), hand(...bends[i]), 0.016, 'paint', 6);
      surface(3);
      rod(trim, hand(0.27, 1.16), hand(0.271, 1.363), 0.021);
      rod(0xe4af32, hand(0.271, 1.355), hand(0.271, 1.37), 0.026);
    }
    surface(5);
  }
  if (lit) {
    fittings(b, start, stop, rows, openings, (x, y, z, d) => { stopButton(b, x, y, z, d); });
    surface(5);
  }
  if (lit) notices(b, start, stop, end);
  for (const t of [-1, 1]) {
    const p = z + t * (d / 2 - 0.055);
    box(trim, 0, 2.44, p, 1, 0.255, 0.082);
    for (const s of [-1, 1]) {
      box(portal, s * 0.987, 1.5, p, 0.305, 2.277, 0.06);
      box(portal, s * 0.574, 2.512, p, 0.578, 0.265, 0.06);
      box(portal, s * 0.758, 2.315, p, 0.163, 0.208, 0.067);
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
