import type { Vector2Tuple, Vector3Tuple } from 'three';
import type { Batch } from '../artic/geometry.js';
import { inside } from '../artic/finishes.js';
import { bend, curved, doorButtons, pipe, rounded, tube } from '../artic/fittings.js';
import { notice } from '../artic/prints.js';
import { stopButton } from '../artic/saloon.js';
import { moulded, pad, padded } from '../artic/seat.js';
import type { Hall, Shape, Solid } from '../saloon/gather.js';
import type { Look } from '../saloon/daylit.js';
import { CLEAR } from '../saloon/glass.js';
import { centres, floorHeight, x34Spec as spec } from './spec.js';
import { jointHalf, seats } from './interior.js';
import { seam, tip, x34Nose } from './ends.js';

/* The saloon of the short Artic on Ultra: grey cloth with red lines, white boxes on black steps, bent poles, and light that comes out of
 * two gaps beside the raised ceiling. */

const steel = 0xb3bbbf, black = 0x3a3d40, wall = 0xcbc6bd, lining = 0xd6d6d1, grey = 0x40484c, cloth = 0x59626d, red = 0x8a3035;
const sides = [-1, 1];
/** The gap that the warm light comes from, and the lamp beside it, as X and half the width. */
const GAP = [0.375, 0.024] as const, LAMP = [0.53, 0.025] as const;
export const shape: Shape = { half: 1.07, floor: 0.36, edge: 2.56, top: 2.645, raised: 0.4 };
export const look: Look = { half: 1.12, ceiling: 2.645, floor: 0.36, artic: false, lamps: [LAMP, GAP] };
/** The height of the steps that carry the seats over the bogies, and that of the boxes on them. */
const STEP = 0.72, BOX = 1.092;
/** From the middle of a bogie to the end of its step, and to the pole and the screen that stand there. Whoever looks towards the door needs that much for knees and toes. */
const REACH = 1.76, END = 1.7, POLE = 0.3;
/** The seat by the window stands a little nearer to the other one than its place in the plan, clear of the wall. */
export const ROW = [0.495, 0.885] as const;
const beside = (x: number) => Math.abs(x) > 0.8 ? Math.sign(x) * ROW[1] : x;

/** One seat: cloth on both sides of a grey shell, a red cushion, and a red cap that is a little narrower. */
function chair(b: Batch, x: number, y: number, z: number, f: number) {
  const half = 0.18, back = (h: number) => 0.196 + 0.115 * (h - 0.6), narrow = (h: number) => 1 - 0.27 * Math.max(0, Math.min(1, (h - 0.72) / 0.6));
  const front = (middle: number, deep = 0.02) => (u: number, v: number, w: number): Vector3Tuple =>
    [x - f * u * narrow(middle + v), y + middle + v, z + f * (back(middle + v) - w - deep * (u / half) ** 2)];
  const rear = (middle: number, out: number) => (u: number, v: number, w: number): Vector3Tuple =>
    [x + f * u * narrow(middle + v), y + middle + v, z + f * (back(middle + v) + out + w - 0.012 * (u / half) ** 2)];
  b.surface(5);
  pad(b, grey, { across: half + 0.013, along: 0.335, corner: 0.05, thick: 0.03, bends: 5 }, moulded, rear(0.73, -0.012));
  b.box(grey, x, y + 0.383, z + f * 0.01, 0.33, 0.03, 0.34);
  b.surface(2);
  pad(b, cloth, { across: half - 0.004, along: 0.315, corner: 0.045, thick: 0.052, bends: 5 }, padded, front(0.735));
  pad(b, cloth, { across: half - 0.012, along: 0.27, corner: 0.03, thick: 0.012, bends: 5 }, padded, rear(0.75, 0.016));
  pad(b, red, { across: half - 0.002, along: 0.137, corner: 0.05, thick: 0.074, bends: 3 }, padded, front(1.172, 0.026));
  pad(b, red, { across: half + 0.002, along: 0.14, corner: 0.052, thick: 0.034, bends: 3 }, padded, rear(1.172, -0.004));
  pad(b, red, { across: half, along: 0.202, corner: 0.05, thick: 0.074 }, padded, (u, v, w) =>
    [x - f * u, y + 0.396 + w * (1 - 0.2 * Math.max(0, (-0.09 - v) / 0.11) ** 2) + 0.012 * (u / half) ** 2, z + f * (v - 0.03)]);
  if (Math.abs(x) > 0.6 || Math.abs(x) < 0.3) return;
  const s = -Math.sign(x), at = (u: number, h: number): Vector3Tuple => [x + s * u, y + h, z + f * (back(h) + 0.012)];
  b.surface(4);
  pipe(b, curved([at(0.165, 0.9), at(0.215, 0.925), at(0.218, 1.0), at(0.205, 1.24), at(0.19, 1.3), at(0.13, 1.3), at(0.115, 1.25)]), 0.0115, steel, 14);
}

/** A box with round corners across and along the car, from one height to another, with its top. */
function block(b: Batch, colour: number, [x, z]: Vector2Tuple, half: Vector2Tuple, corner: number, from: number, to: number) {
  const ring = rounded([x, z], half, corner), rim = rounded([x, z], [half[0] - 0.012, half[1] - 0.012], corner - 0.01);
  b.grid(colour, ring.length, 3, (i, j) => j === 2 ? [rim[i][0], to, rim[i][1]] : [ring[i][0], j ? to - 0.012 : from, ring[i][1]]);
  // The top has corners of its own, or its light would bend towards the sides.
  b.grid(colour, rim.length, 2, (i, j) => j ? [x, to, z] : [rim[i][0], to, rim[i][1]]);
}
/** The step over a bogie, the boxes on it with their seats, and the poles and screens at its ends. */
function bogie(b: Batch, z: number, body: number) {
  // Towards a joint the step ends at the wall, which is a screen of its own.
  const lo = Math.max(z - REACH, 0.03 - body), hi = Math.min(z + REACH, body - 0.03), middle = (lo + hi) / 2, half = (hi - lo) / 2;
  for (const s of sides) {
    const x = s * 0.672;
    b.surface(5);
    block(b, black, [x, middle], [0.4, half], 0.13, 0.35, STEP);
    b.surface(4);
    const edge = rounded([x, middle], [0.4015, half + 0.0015], 0.13);
    b.grid(steel, edge.length, 2, (i, j) => [edge[i][0], j ? STEP - 0.008 : STEP - 0.034, edge[i][1]]);
    for (const t of sides) {
      const pair = z + t * 0.825, joint = Math.abs(z + t * END) > body - 0.15, end = joint ? t * (body - 0.13) : z + t * END;
      b.surface(5);
      block(b, black, [s * 0.69, pair], [0.352, 0.46], 0.04, STEP - 0.01, STEP + 0.05);
      block(b, wall, [s * 0.69, pair], [0.37, 0.485], 0.05, STEP + 0.045, BOX);
      for (const at of [pair, end]) {
        const x = s * (at === pair ? 0.3 : POLE), foot: Vector2Tuple = [x, STEP - 0.01], knee: Vector2Tuple = [x, 2.1], top: Vector2Tuple = [s * 0.485, 2.612];
        b.surface(4);
        tube(b, at, [foot, ...bend(foot, knee, top, 0.17), top], 0.0175);
        b.rod(steel, [x, STEP, at], [x, STEP + 0.012, at], 0.034, 'paint', 20);
        b.surface(3);
        stopButton(b, x, at === pair ? 1.62 : 1.72, at, at === pair ? 1 : t);
      }
      if (joint) continue;
      // A white screen keeps the draught of the door from whoever sits here.
      b.surface(5);
      // Shoes go under it, and beside it the seat at the aisle is open.
      b.box(0xdde2df, s * 0.75, 1.125, end, 0.56, 0.45, 0.011);
      b.surface(3);
      for (const y of [0.99, 1.25]) b.box(0x34393c, s * 0.405, y, end, 0.19, 0.036, 0.022);
      b.surface(4);
      b.rod(steel, [s * POLE, 1.4, end], [s * 1.066, 1.4, end], 0.0155, 'paint', 14);
      if (s < 0) {
        // A small bin on the side of the door.
        const at = end + t * 0.062;
        b.box(0x9aa1a3, -0.6, 1.02, at, 0.17, 0.25, 0.11);
        b.box(0x3c4144, -0.6, 1.1465, at, 0.15, 0.003, 0.09);
      }
      b.rod(steel, [s * 1.052, 1.4, end], [s * 1.066, 1.4, end], 0.03, 'paint', 18);
    }
  }
}

/** Seats that fold up against the wall beside the free places: body, side, middle and how many. */
const BAYS = [[0, -1, -6.573, 6], [0, 1, -5.796, 2], [1, -1, 0, 3], [2, -1, 7.53, 2]] as const;
const PITCH = 0.429;
const bays = (i: number) => BAYS.filter(([section]) => section === i).map(([, s, at, count]) => ({ s, count, z: at - centres[i] }));
/** Where straps hang from a rail over those places. */
export const strapPlaces = (i: number) => bays(i).flatMap(({ s, z, count }) => Array.from({ length: count }, (_, k) => [s * RAIL[0], z + (k - (count - 1) / 2) * PITCH] as const));
/** The rail of the straps, from the middle and above the track. */
export const RAIL = [0.445, 2.36] as const;
function folded(b: Batch, i: number) {
  for (const { s, z, count } of bays(i)) {
    const reach = (count * PITCH) / 2;
    b.surface(4);
    b.rod(steel, [s * 0.985, 1.41, z - reach], [s * 0.985, 1.41, z + reach], 0.0165, 'paint', 14);
    for (const t of sides) b.rod(steel, [s * 0.985, 1.41, z + t * (reach - 0.05)], [s * 1.07, 1.41, z + t * (reach - 0.05)], 0.013, 'paint', 12);
    b.rod(steel, [s * RAIL[0], RAIL[1], z - reach], [s * RAIL[0], RAIL[1], z + reach], 0.0165, 'paint', 16);
    for (const t of sides) b.rod(steel, [s * RAIL[0], RAIL[1], z + t * (reach - 0.01)], [s * RAIL[0], 2.61, z + t * (reach - 0.01)], 0.0145, 'paint', 14);
    for (let k = 0; k < count; k++) {
      const u = z + (k - (count - 1) / 2) * PITCH;
      const face = (y: number, out: number) => (v: number, h: number, w: number): Vector3Tuple => [s * (1.045 - out - w), y + h, u + s * v];
      b.surface(5);
      b.box(grey, s * 1.04, 0.83, u, 0.05, 0.5, 0.4);
      b.box(black, s * 1.045, 0.5, u, 0.04, 0.2, 0.07);
      b.surface(2);
      pad(b, red, { across: 0.187, along: 0.2, corner: 0.045, thick: 0.055 }, padded, face(0.8, 0.03));
      pad(b, cloth, { across: 0.187, along: 0.11, corner: 0.035, thick: 0.035 }, padded, face(1.18, 0.01));
    }
  }
}

/** The ceiling from one side to the other: a raised middle, the gap with its light, and a panel that comes down to the windows. */
function ceiling(b: Batch, from: number, to: number) {
  const z = (from + to) / 2, d = to - from;
  const along = (colour: number, line: readonly Vector2Tuple[], s = 1) => b.grid(colour, line.length, 2, (i, j) => [s * line[i][0], line[i][1], j ? to : from]);
  b.surface(5);
  along(lining, Array.from({ length: 15 }, (_, i): Vector2Tuple => { const x = (i / 7 - 1) * 0.35; return [x, 2.644 - 0.026 * (x / 0.35) ** 4]; }));
  for (const s of sides) {
    along(lining, [[0.4, 2.645], [0.401, 2.604], [0.408, 2.597], [0.43, 2.594], [0.505, 2.59], [0.555, 2.589], [0.68, 2.586], [0.8, 2.579], [0.93, 2.564], [1.0, 2.548], [1.045, 2.528]], s);
    along(0x9a9c98, [[0.35, 2.618], [0.351, 2.645]], s);
    b.box(0xffe3b4, s * GAP[0], 2.643, z, 2 * GAP[1], 0.006, d, 'glow');
    b.box(0xf4e6cb, s * LAMP[0], 2.588, z, 2 * LAMP[1], 0.012, d - 0.01, 'glow');
    b.box(grey, s * 0.985, 2.551, z, 0.006, 0.006, d);
  }
}

/** The end of a step close to `z`, where its pole stands. */
const stepEnd = (i: number, z: number) => spec.bogies.flatMap((pivot) => sides.map((t) => pivot - centres[i] + t * END)).find((end) => Math.abs(end - z) < 0.3);
/** The wall around a joint leaves an opening with slanted corners. */
function portal(b: Batch, z: number) {
  b.surface(5);
  const corner = [[0.826, 2.13], [0.6, 2.372], [0.826, 2.372]] as const;
  for (const s of sides) {
    const at = (k: number, out: number): Vector3Tuple => [s * corner[k][0], corner[k][1], z + out * 0.0275];
    for (const out of sides) for (const order of [[0, 1], [1, 0]]) b.grid(0xc2c3be, 2, 2, (i, j) => at(j ? 2 : order[i], out));
    for (const order of [[0, 1], [1, 0]]) b.grid(0xc2c3be, 2, 2, (i, j) => at(order[i], j ? 1 : -1));
  }
}
/** Everything that riders see of one body, but for its walls and its floor. */
export function room(b: Batch, i: number) {
  const half = spec.lengths[i] / 2 - jointHalf, start = i === 0 ? seam : -half, stop = i === 2 ? -seam : half;
  if (i === 0) {
    // One sheet of black glass, at an angle that leaves the first door free.
    const points = [[-1.073, -2.36], [-0.21, -2.36], [0.637, -3.102], [1.1, -3.102]];
    const edge = (y: number): Vector3Tuple[] => points.map(([x, z]) => [x, y, z]);
    b.strip(CLEAR, edge(0.37), edge(2.62), 'glass');
    b.surface(3);
    for (const [x, z] of points) b.rod(0x15181b, [x, 0.36, z], [x, 2.62, z], 0.019, 'paint', 14);
  }
  b.surface(5);
  if (i === 2) {
    block(b, wall, [0, 3.65], [0.87, 0.42], 0.06, 0.36, 0.74);
    b.box(0x51575b, 0, 0.361, 3.6, 2.02, 0.004, 0.84);
    // The panel below the rear window follows its curve.
    b.grid(wall, 41, 3, (k, j) => {
      const [x, y, z] = x34Nose.at(-1.38 + (2.76 * k) / 40, j ? 1.425 : 0.62, -0.05);
      return [x, y, -tip - z - (j > 1 ? -0.03 : 0)];
    });
  }
  for (const pivot of spec.bogies) {
    const z = pivot - centres[i];
    if (Math.abs(z) <= half) bogie(b, z, half);
  }
  for (const { section, x, floor, localZ: z, facing } of seats) if (section === i) {
    b.surface(5);
    if (floor < 0.5 && z < 3) // Whoever sits behind has their toes under the back of it.
      block(b, wall, [beside(x), z - facing * 0.055], [0.176, 0.125], 0.04, 0.36, 0.74);
    chair(b, beside(x), floor, z, facing);
  }
  if (i > 0) portal(b, start + 0.027);
  if (i < 2) portal(b, stop - 0.027);
  folded(b, i);
  ceiling(b, i === 0 ? -3.1 : start, i === 2 ? 3.86 : stop);
  for (const { section, z: at, width } of spec.doors) if (section === i) {
    for (const t of sides) {
      const z = at + t * (width / 2 + 0.075);
      if (Math.abs(z) > half - 0.03) continue;
      doorButtons(b, 1, 1.0655, 1.24, z);
      b.surface(4);
      const out = z + t * 0.09;
      // The screen of the step stands there already, or somebody has a knee there.
      if (stepEnd(i, out) || seats.some((s) => s.section === i && s.x > 0.8 && (s.localZ - out) * s.facing > 0 && Math.abs(s.localZ - out) < 0.75)) continue;
      pipe(b, curved([[1.066, 0.82, out], [0.985, 0.86, out], [0.985, 1.0, out], [0.985, 1.5, out], [0.985, 1.62, out], [1.066, 1.66, out]]), 0.0165, steel, 14);
    }
    const t = at < 0 ? 1 : -1, z = at + t * (width / 2 + 0.065);
    // The reader for travel cards, on a pole of its own.
    const step = stepEnd(i, z), x = step ? POLE : 0.894, on = (step ?? z) - t * 0.045;
    b.surface(4);
    if (!step) b.rod(steel, [x, floorHeight(i, x, z), z], [x, 2.57, z], 0.0195, 'paint', 16);
    b.surface(3);
    b.box(0x24282b, x, 1.45, on, 0.15, 0.27, 0.085);
    b.box(0x2f74b8, x, 1.51, on - t * 0.0435, 0.118, 0.1, 0.003, 'glow');
    b.box(0x2c6da8, x, 1.39, on - t * 0.0435, 0.118, 0.085, 0.003);
  }
  const face = i === 2 ? 1 : -1, z = face > 0 ? stop - 0.55 : start + (i === 0 ? 1.13 : 0.55);
  b.surface(3);
  b.box(0x101416, 0, 2.446, z, 1.004, 0.25, 0.07);
  const row = (y: number): Vector3Tuple[] => [[0.47 * face, y, z - face * 0.036], [-0.47 * face, y, z - face * 0.036]];
  b.strip(0xffffff, row(2.34), row(2.552), 'print', inside);
  // A notice on the pane across from the doors.
  const [u, v, U, V] = notice, at = [1.416, 0, -1.417][i], x = -1.18;
  b.strip(0xffffff, [[x, 1.5, at + 0.12], [x, 1.5, at - 0.12]], [[x, 1.784, at + 0.12], [x, 1.784, at - 0.12]], 'chart', [u, v, U, V]);
  b.surface(0);
}

/** What stands in one body, for the light that spreads through it. */
export function hall(i: number, panes: Hall['panes']): Hall {
  const half = spec.lengths[i] / 2 - jointHalf, solids: Solid[] = [];
  const across = (s: number, x: Vector2Tuple, y: Vector2Tuple, z: Vector2Tuple, ink: Solid['ink']) => {
    const [l, r] = x.map((v) => s * v).sort((a, b) => a - b);
    solids.push({ from: [l, y[0], z[0]], to: [r, y[1], z[1]], ink });
  };
  const rubber = [0.13, 0.133, 0.136] as const, white = [0.58, 0.59, 0.56] as const, cherry = [0.4, 0.03, 0.04] as const, dark = [0.12, 0.13, 0.15] as const;
  for (const pivot of spec.bogies) {
    const z = pivot - centres[i];
    if (Math.abs(z) > half) continue;
    solids.push({ from: [-1.07, 0.36, z - 1.3], to: [1.07, 0.5, z + 1.3], ink: rubber });
    for (const s of sides) {
      across(s, [0.272, 1.07], [0.36, STEP], [z - REACH, z + REACH], rubber);
      for (const t of sides) {
        const pair = z + t * 0.825;
        across(s, [0.32, 1.06], [STEP, BOX], [pair - 0.485, pair + 0.485], white);
        across(s, [0.315, 1.065], [BOX, 1.19], [pair - 0.5, pair + 0.5], cherry);
        across(s, [0.33, 1.05], [1.19, 1.76], [pair - 0.13, pair + 0.13], dark);
        across(s, [0.34, 1.04], [1.76, 2.03], [pair - 0.12, pair + 0.12], cherry);
      }
    }
  }
  for (const { section, x, floor, localZ: z, facing } of seats) if (section === i && floor < 0.5 && Math.abs(x) < 0.6 && x) {
    const s = Math.sign(x), wide: Vector2Tuple = [Math.abs(x) - 0.18, Math.abs(x) < 0.4 ? 0.82 : 1.065], b = [z + facing * 0.12, z + facing * 0.25].sort((p, q) => p - q) as Vector2Tuple;
    across(s, wide, [0.36, 0.83], [z - 0.2, z + 0.2], cherry);
    across(s, wide, [0.83, 1.66], b, dark);
  }
  for (const { s, z, count } of bays(i)) across(s, [0.93, 1.07], [0.58, 1.3], [z - (count * PITCH) / 2, z + (count * PITCH) / 2], cherry);
  // The tail is all glass above the waist.
  const tail = sides.map((side) => ({ side, left: 3.3, right: 4.1, base: 1.46, top: 2.6 }));
  return { panes: i === 2 ? [...panes, ...tail] : panes, solids, from: i === 0 ? seam : -half, to: i === 2 ? 4.12 : half, open: [i !== 0, i !== 2 || 'glass'], shape };
}
