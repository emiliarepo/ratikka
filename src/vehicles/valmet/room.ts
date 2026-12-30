import type { Vector2Tuple, Vector3Tuple } from 'three';
import type { Batch } from '../artic/geometry.js';
import { inside } from '../artic/finishes.js';
import { bend, curved, doorButtons, pipe, tube } from '../artic/fittings.js';
import { stopButton } from '../artic/saloon.js';
import { moulded, pad, padded } from '../artic/seat.js';
import type { Look } from '../saloon/daylit.js';
import type { Hall, Shape, Solid } from '../saloon/gather.js';
import { seats as layout } from './interior.js';
import { steel } from './panels.js';
import type { ValmetSeat } from './saloon.js';
import { valmetSpec } from './spec.js';

/* The saloon of the old tram on Ultra: green seats with steel backs, a forest of poles with yellow collars, ribbed rubber with steel
 * hatches, and one long row of lamps. */

const black = 0x0d0f10, green = 0x0b5546, rim = 0x0f6a56, collar = 0xc8862a;
const sides = [-1, 1];
/** The row of lamps in the middle, as X and half the width. */
const LAMP = [0, 0.066] as const, HIGH = 2.975;
export const shape: Shape = { half: 1.06, floor: 0.36, edge: HIGH - 0.005, top: HIGH, raised: 1.06 };
export const look = (i: number): Look => ({ half: 1.11, ceiling: HIGH, floor: i === 1 ? 0.39 : 0.91, artic: false, lamps: [LAMP, [1, 0]] });

type Place = (u: number, v: number, w: number) => Vector3Tuple;
/** One seat: a green cushion and back, a sheet of steel behind it, and a round green rim that is the handle too. `up` folds the cushion against the back. */
function chair(b: Batch, p: Place, up: boolean) {
  const lean = (v: number) => 0.2 + 0.075 * (v - 0.6);
  b.surface(3);
  b.box(black, ...p(0, 0.2, 0.06), 0.07, 0.4, 0.07);
  b.surface(4);
  pad(b, 0x7f8788, { across: 0.193, along: 0.245, corner: 0.03, thick: 0.012, bends: 3 }, moulded, (u, v, w) => p(u, 0.665 + v, lean(0.665 + v) + 0.022 + w));
  b.surface(3);
  pipe(b, curved([[-0.2, 0.4], [-0.202, 0.7], [-0.2, 0.96], [-0.186, 1.045], [-0.1, 1.062], [0.1, 1.062], [0.186, 1.045], [0.2, 0.96], [0.202, 0.7], [0.2, 0.4]]
    .map(([u, v]) => p(u, v, lean(v) + 0.012))), 0.0185, rim, 14);
  b.surface(2);
  pad(b, green, { across: 0.186, along: 0.255, corner: 0.04, thick: 0.05, bends: 4 }, padded, (u, v, w) => p(u, 0.7 + v, lean(0.7 + v) - w - 0.022 * (u / 0.19) ** 2));
  if (up) pad(b, green, { across: 0.195, along: 0.19, corner: 0.05, thick: 0.06 }, padded, (u, v, w) => p(u, 0.62 + v, 0.09 + w));
  else pad(b, green, { across: 0.2, along: 0.195, corner: 0.05, thick: 0.066 }, padded, (u, v, w) =>
    p(u, 0.404 + w * (1 - 0.22 * Math.max(0, (-0.09 - v) / 0.105) ** 2), v - 0.012));
  b.surface(4);
  if (!up) for (const u of sides) pipe(b, [p(u * 0.196, 0.4, -0.17), p(u * 0.196, 0.4, 0.205)], 0.0115, steel, 10);
}

/** A pole from the floor to the ceiling, with a flange below and a collar of yellow wood above. */
function pole(b: Batch, x: number, z: number, floor: number, press = 0) {
  b.surface(4);
  b.rod(steel, [x, floor, z], [x, HIGH, z], 0.0185, 'paint', 18);
  b.rod(steel, [x, floor, z], [x, floor + 0.012, z], 0.042, 'paint', 22);
  b.rod(steel, [x, floor + 0.012, z], [x, floor + 0.05, z], 0.0245, 'paint', 18);
  b.surface(3);
  const shape = [[0.066, 0.0195], [0.058, 0.026], [0.02, 0.041], [0.004, 0.043], [0, 0.043]] as const;
  b.grid(collar, 22, shape.length, (i, j) => {
    const [down, r] = shape[j], a = (i / 22) * 2 * Math.PI;
    return [x + r * Math.cos(a), HIGH - down, z + r * Math.sin(a)];
  }, true);
  if (press) stopButton(b, x, floor + 1.32, z, press);
}
const POLES = [[-2.537, -1.053, 0.431, 1.915], [-1.535, 1.535], [-2.086, -0.602, 0.882, 2.366]] as const;

export function room(b: Batch, i: number, start: number, end: number, seats: ValmetSeat[], up: boolean) {
  const mid = i === 1, base = mid ? 0.39 : 0.91;
  for (const { localZ: z, ...place } of layout) {
    if (place.section !== i) continue;
    const { x, facing, fold, floor: y } = place;
    seats.push({ ...place, z });
    chair(b, fold ? (u, v, w) => [x - w, y + v, z + u] : (u, v, w) => [x + u, y + v, z + w * facing], fold && up);
  }
  const len = end - start, centre = (start + end) / 2;
  b.surface(5);
  b.box(0xc9ccc7, 0, HIGH + 0.037, centre, 2.177, 0.074, len);
  // The lamps sit in a shallow trough of painted steel.
  for (const s of sides) b.grid(0xb9bdb8, 5, 2, (k, j) => [s * [0.155, 0.146, 0.112, 0.082, 0.078][k], [HIGH, HIGH - 0.016, HIGH - 0.052, HIGH - 0.056, HIGH - 0.03][k], j ? end : start]);
  for (let z = start + 0.05; z < end - 0.1; z += 1.36) {
    const d = Math.min(end - 0.04 - z, 1.345);
    b.box(0xffe8c0, 0, HIGH - 0.043, z + d / 2, 2 * LAMP[1], 0.022, d, 'glow');
  }
  for (const s of sides) {
    const x = s < 0 ? -0.188 : 0.59;
    for (const [k, z] of POLES[i].entries()) pole(b, x, z, base, k % 2 ? 1 : -1);
    if (mid) for (const t of sides) {
      const foot: Vector2Tuple = [x, 0.91];
      pole(b, x, 2.502 * t, foot[1]);
      // Beside the stairs a rail runs down with them.
      pipe(b, curved([[x, 1.93, 2.5 * t], [x, 1.86, 2.36 * t], [x, 1.45, 1.66 * t], [x, 1.4, 1.54 * t]]), 0.0175, steel, 14);
    }
    b.surface(3);
  }
  // Steel frames around the hatches to what hangs below the floor.
  b.surface(4);
  for (const z of mid ? [0] : [-1.4, 0.05, 1.45]) {
    if (z - 0.3 < start || z + 0.3 > end) continue;
    const [x, wide, long] = [0.2, 0.25, 0.27];
    for (const s of sides) {
      b.box(0x8b9394, x + s * wide, base + 0.0008, z, 0.014, 0.003, 2 * long + 0.014);
      b.box(0x8b9394, x, base + 0.0008, z + s * long, 2 * wide, 0.003, 0.014);
    }
    b.box(0x8b9394, x - 0.1, base + 0.0006, z, 0.06, 0.0026, 0.05);
  }
  b.surface(3);
  if (i !== 2) {
    b.box(0x121617, 0, 2.733, start + 0.212, 0.933, 0.156, 0.085);
    const row = (y: number): Vector3Tuple[] => [[-0.446, y, start + 0.257], [0.446, y, start + 0.257]];
    b.strip(0xffb851, row(2.676), row(2.791), 'print', inside);
  }
  // The reader for travel cards hangs on the pole beside a door.
  const z = mid ? 0.868 : i === 0 ? -2.523 : -2.082;
  b.box(0x2f6fa6, 0.521, 1.785 - (mid ? 0.36 : 0), z, 0.15, 0.27, 0.1);
  b.box(0x173048, 0.521, 1.83 - (mid ? 0.36 : 0), z + 0.051, 0.12, 0.11, 0.004, 'glow');
  for (const { section, z: at, width } of valmetSpec.doors) if (section === i) for (const t of sides) {
    const p = at + t * (width / 2 + 0.075);
    if (p > start + 0.06 && p < end - 0.06 && !(i === 0 && p < -3.2)) doorButtons(b, 1, 1.0615, base + 0.6, p, 0.125);
  }
  // A rail along the wall below the windows, on brackets.
  if (mid) {
    b.surface(4);
    const line = (y: number): Vector2Tuple[] => [[-1.062, y], ...bend([-1.062, y], [-1.0, y], [-1.0, y + 0.05], 0.03)];
    for (const y of [1.0, 1.24]) {
      b.rod(steel, [-1.0, y, -0.72], [-1.0, y, 0.72], 0.0165, 'paint', 16);
      for (const t of [-0.6, 0.6]) tube(b, t, line(y), 0.011);
    }
  }
  b.surface(0);
}

/** What stands in one body, for the light that spreads through it. The floor lies high above the rails, but for the steps at the doors. */
export function hall(i: number, start: number, end: number, panes: Hall['panes']): Hall {
  const solids: Solid[] = [], rubber = [0.045, 0.047, 0.05] as const, moss = [0.03, 0.16, 0.12] as const, sheet = [0.2, 0.21, 0.21] as const;
  const from = i === 0 ? -3.25 : start, block = (x: Vector2Tuple, y: Vector2Tuple, z: Vector2Tuple, ink: Solid['ink']) => {
    if (z[1] > z[0]) solids.push({ from: [x[0], y[0], z[0]], to: [x[1], y[1], z[1]], ink });
  };
  if (i === 1) for (const [a, c, y] of [[1.53, 1.79, 0.56], [1.79, 2.05, 0.735], [2.05, 3.5, 0.91]]) {
    block([-1.07, 1.07], [0.3, y], [a, c], rubber);
    block([-1.07, 1.07], [0.3, y], [-c, -a], rubber);
  } else {
    block([-1.07, 0.39], [0.3, 0.91], [from, end], rubber);
    let a = from;
    for (const { section, z, width } of valmetSpec.doors) if (section === i) {
      block([0.39, 1.07], [0.3, 0.91], [a, z - width / 2], rubber);
      block([0.39, 0.64], [0.3, 0.73], [z - width / 2, z + width / 2], rubber);
      block([0.64, 0.89], [0.3, 0.545], [z - width / 2, z + width / 2], rubber);
      a = z + width / 2;
    }
    block([0.39, 1.07], [0.3, 0.91], [a, end], rubber);
  }
  for (const { section, x, localZ: z, facing, floor: y, fold } of layout) if (section === i && !fold && x > -0.7) {
    const wide: Vector2Tuple = x > 0 ? [0.65, 1.06] : [-1.06, -0.23], back = [z + facing * 0.16, z + facing * 0.25].sort((p, q) => p - q) as Vector2Tuple;
    block(wide, [y + 0.38, y + 0.47], [z - 0.2, z + 0.2], moss);
    block(wide, [y + 0.42, y + 1.05], back, sheet);
  }
  return { panes, solids, from, to: end, open: [i !== 0, i !== 2], shape };
}
