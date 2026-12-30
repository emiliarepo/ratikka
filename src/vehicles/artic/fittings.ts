import type { Vector2Tuple, Vector3Tuple } from 'three';
import type { Opening, Row } from '../saloon/layout.js';
import type { Batch } from './geometry.js';
import { map, notice, plain, button, zone, poster, give, camera } from './prints.js';
import { follows } from '../saloon/daylit.js';

const steel = 0xb3bbbf, pale = 0xc9cac5, black = follows() ? 0x2b2e31 : 0x0a0c0e, dark = 0x15181b, yellow = 0xf0aa14;
const sides = [-1, 1];

/** As many sides as a bar needs that somebody holds before their eyes. */
export const round = (n: number) => follows() ? Math.max(n, 28) : n;

/** A round bar along points of one cross-section of the car. Bends are shared, so the light runs around them. */
export function tube({ grid }: Batch, z: number, line: readonly Vector2Tuple[], radius: number, colour = steel, closed = false) {
  const n = round(14), last = line.length - 1;
  grid(colour, n, line.length + (closed ? 1 : 0), (i, k) => {
    const j = closed ? k % line.length : k,
      [ax, ay] = line[closed ? (j + last) % line.length : Math.max(0, j - 1)],
      [bx, by] = line[closed ? (j + 1) % line.length : Math.min(last, j + 1)],
      long = Math.hypot(bx - ax, by - ay), a = (i / n) * 2 * Math.PI, out = radius * Math.cos(a);
    return [line[j][0] - (out * (by - ay)) / long, line[j][1] + (out * (bx - ax)) / long, z + radius * Math.sin(a)];
  }, true);
}
/** Round off the corner `b` of a line. */
export const bend = (a: Vector2Tuple, b: Vector2Tuple, c: Vector2Tuple, r: number, n = follows() ? 20 : 8): Vector2Tuple[] => {
  const to = ([x, y]: Vector2Tuple): Vector2Tuple => {
    const d = Math.hypot(x - b[0], y - b[1]);
    return [b[0] + ((x - b[0]) * r) / d, b[1] + ((y - b[1]) * r) / d];
  };
  const [p, q] = [to(a), to(c)];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return [u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]];
  });
};

/** Where a bar meets a wall: a collar, a round plate and three screws in it. `out` is the way into the room, across the car. */
export function flange(b: Batch, [x, y, z]: Vector3Tuple, out: number, radius: number) {
  b.surface(4);
  b.rod(steel, [x, y, z], [x + out * 0.0045, y, z], radius, 'paint', 32);
  b.rod(steel, [x + out * 0.0045, y, z], [x + out * 0.017, y, z], radius * 0.62, 'paint', 28);
  for (let k = 0; k < 3; k++) {
    const a = ((k + 0.25) * 2 * Math.PI) / 3, h = y + radius * 0.8 * Math.sin(a), l = z + radius * 0.8 * Math.cos(a);
    b.rod(0x4b5154, [x + out * 0.0045, h, l], [x + out * 0.0056, h, l], radius * 0.13, 'paint', 10);
  }
}
/** The hoop beside a door: how far its two legs are from the middle of the car, its ends, and the heights of the bars that hold it. */
export const HOOP = { inner: 0.62, outer: 0.9, foot: 0.41, top: 1.6, bars: [0.55, 0.96, 1.39], radius: 0.0172 } as const;
export function hoop(b: Batch, s: number, z: number) {
  const { inner, outer, foot, top, bars, radius } = HOOP, r = (outer - inner) / 2, middle = (inner + outer) / 2;
  const line: Vector2Tuple[] = [];
  for (const [y, from] of [[top - r, 0], [foot + r, Math.PI]] as const)
    for (let i = 0; i <= 28; i++) line.push([s * (middle + r * Math.cos(from + (i * Math.PI) / 28)), y + r * Math.sin(from + (i * Math.PI) / 28)]);
  b.surface(4);
  tube(b, z, line, radius, steel, true);
  for (const y of bars) {
    b.rod(steel, [s * outer, y, z], [s * 1.076, y, z], 0.0115, 'paint', 24);
    flange(b, [s * 1.0745, y, z], -s, 0.026);
  }
}

/** Two round buttons that open a door, one above the other on a dark plate `x` metres from the middle, with a small green light in each. */
export function doorButtons(b: Batch, s: number, x: number, y: number, z: number, gap = 0.125) {
  const at = (h: number, out: number): Vector3Tuple => [s * (x - out), h, z];
  b.surface(3);
  b.box(dark, s * (x - 0.004), y, z, 0.008, 0.27, 0.088);
  for (const h of [y - gap / 2, y + gap / 2]) {
    b.surface(3);
    b.rod(yellow, at(h, 0.006), at(h, 0.017), 0.036, 'paint', 28);
    b.rod(0x1a1e20, at(h, 0.015), at(h, 0.0185), 0.0265, 'paint', 28);
    // A ring of light around the face of the button.
    b.rod(0x49d884, at(h, 0.017), at(h, 0.0192), 0.0205, 'glow', 24);
    b.rod(0x2b3234, at(h, 0.018), at(h, 0.0205), 0.0165, 'paint', 24);
  }
}
/** Cut the corners of a line twice, for a bar that bends. */
export function curved(line: readonly Vector3Tuple[], turns = follows() ? 4 : 2) {
  let own = [...line];
  for (let turn = 0; turn < turns; turn++) own = own.flatMap((a, i) => {
    const b = own[i + 1], at = (t: number): Vector3Tuple => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    return !b ? [a] : i ? [at(0.25), at(0.75)] : [a, at(0.75)];
  });
  return own;
}

/** A round bar along points anywhere in the car. */
export function pipe({ grid }: Batch, line: readonly Vector3Tuple[], radius: number, colour = steel, sidesOf = 12) {
  const n = radius > 0.009 ? round(sidesOf) : sidesOf;
  const last = line.length - 1, minus = (a: Vector3Tuple, b: Vector3Tuple): Vector3Tuple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: Vector3Tuple, b: Vector3Tuple): Vector3Tuple => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a: Vector3Tuple): Vector3Tuple => { const d = Math.hypot(...a) || 1; return [a[0] / d, a[1] / d, a[2] / d]; };
  // The ring turns with the bar and never about it.
  let side: Vector3Tuple | undefined;
  const rings = line.map((at, j) => {
    const way = unit(minus(line[Math.min(last, j + 1)], line[Math.max(0, j - 1)]));
    if (!side) side = unit(cross(way, Math.abs(way[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const up = unit(cross(side, way));
    side = unit(cross(way, up));
    return { at, side, up };
  });
  grid(colour, n, line.length, (i, j) => {
    const { at, side, up } = rings[j], a = (i / n) * 2 * Math.PI, c = radius * Math.cos(a), s = radius * Math.sin(a);
    return [at[0] + c * side[0] + s * up[0], at[1] + c * side[1] + s * up[1], at[2] + c * side[2] + s * up[2]];
  }, true);
}

/** The curved panel above a door from its upper edge to the lower one. A wide door has the map of the line on it. */
const cover = (t: number): Vector2Tuple => [0.79 * (1 - t) ** 2 + 2 * 0.845 * t * (1 - t) + 1.075 * t * t, 2.5 * (1 - t) ** 2 + 2 * 2.31 * t * (1 - t) + 2.195 * t * t];
function doorPanel(b: Batch, s: number, { z, width }: Opening) {
  const half = width / 2 + 0.12, rows = 10, region = width > 1 ? map : plain;
  for (let j = 0; j < rows; j++) {
    const edge = (t: number): Vector3Tuple[] => {
      const [x, y] = cover(t);
      return [[s * x, y, z - s * half], [s * x, y, z + s * half]];
    };
    const [u, v, U, V] = region, up = (t: number) => V + (v - V) * t;
    b.strip(0xffffff, edge((j + 1) / rows), edge(j / rows), 'chart', [u, up((j + 1) / rows), U, up(j / rows)]);
  }
  b.surface(5);
  for (const t of sides) b.grid(pale, rows + 1, 2, (i, j) => {
    const [x, y] = cover(i / rows);
    return [s * (j ? 1.1 : x), y, z + t * half];
  });
}

/** A closed line around a rectangle with round corners, across and along the car. */
export function rounded([x, z]: Vector2Tuple, [across, along]: Vector2Tuple, r: number, steps = 7) {
  const line: Vector2Tuple[] = [];
  for (let k = 0; k < 4; k++) for (let i = 0; i <= steps; i++) {
    const a = ((k + i / steps) * Math.PI) / 2;
    line.push([x + (k % 3 ? -1 : 1) * (across - r) + r * Math.cos(a), z + (k < 2 ? 1 : -1) * (along - r) + r * Math.sin(a)]);
  }
  return [...line, line[0]];
}
/** What seats stand on: a smooth box that widens a little towards the cushions, over a black foot that steps back. */
function plinth(b: Batch, s: number, from: number, to: number) {
  const centre: Vector2Tuple = [s * 0.7, (from + to) / 2], half = (to - from) / 2;
  const ring = (inset: number) => rounded(centre, [0.392 - inset, half - inset], 0.05);
  const [foot, low, high, rim] = [0.05, 0.024, 0, 0.012].map(ring);
  b.grid(0x303336, foot.length, 2, (i, j) => [foot[i][0], j ? 0.5 : 0.375, foot[i][1]]);
  const rows = [[low, 0.488], [low, 0.5], [high, 0.77], [rim, 0.786], [rim, 0.79]] as const;
  b.grid(0xa6a8a5, low.length, rows.length + 1, (i, j) => {
    if (j === rows.length) return [centre[0], 0.79, centre[1]];
    const [line, y] = rows[j];
    return [line[i][0], y, line[i][1]];
  });
}

/** What stands and hangs beside the doors, the poles between two seats back to back, and the floor below the seats. */
export function fittings(b: Batch, start: number, stop: number, rows: Record<number, Row[]>, openings: Record<number, Opening[]>, press: (x: number, y: number, z: number, d: number) => void) {
  const { box, strip, surface } = b;
  // A smoke detector looks down from the middle of the ceiling.
  surface(3);
  const middle = (start + stop) / 2 + 0.45;
  b.rod(0xe8e8e2, [0, 2.668, middle], [0, 2.688, middle], 0.056, 'paint', 24);
  b.rod(0xd9d9d2, [0, 2.645, middle], [0, 2.668, middle], 0.036, 'paint', 24);
  for (const s of sides) {
    for (const door of openings[s]) {
      doorPanel(b, s, door);
      for (const t of sides) {
        const z = door.z + t * (door.width / 2 + 0.085), wide = 0.155;
        if (z - wide / 2 < start || z + wide / 2 > stop) continue;
        surface(5);
        box(pale, s * 1.1, 1.75, z, 0.052, 1.23, wide);
        surface(3);
        box(dark, s * 1.069, 1.93, z, 0.014, 0.36, 0.078);
        const [u, v, U, V] = button;
        strip(0xffffff, [[s * 1.0605, 1.76, z - s * 0.035], [s * 1.0605, 1.76, z + s * 0.035]], [[s * 1.0605, 2.1, z - s * 0.035], [s * 1.0605, 2.1, z + s * 0.035]], 'chart', [u, v, U, V]);
        const [l, m, L, M] = zone;
        strip(0xffffff, [[s * 1.0725, 1.42, z - s * 0.046], [s * 1.0725, 1.42, z + s * 0.046]], [[s * 1.0725, 1.594, z - s * 0.046], [s * 1.0725, 1.594, z + s * 0.046]], 'chart', [l, m, L, M]);
        hoop(b, s, z);
        surface(3);
        press(s * HOOP.inner, 1.19, z, -t);
        doorButtons(b, s, 1.0735, 1.135, z);
      }
    }
    const row = [...rows[s]].sort((a, b) => a[0] - b[0]);
    for (const [i, [z, facing]] of row.entries()) {
      const next = row[i + 1];
      if (!next || facing !== 1 || next[1] !== -1 || next[0] - z > 1) continue;
      const at = (z + next[0]) / 2, foot: Vector2Tuple = [s * 0.5, 0.4], knee: Vector2Tuple = [s * 0.5, 2.12], top: Vector2Tuple = [s * 0.33, 2.688];
      surface(4);
      tube(b, at, [foot, ...bend(foot, knee, top, 0.16), top], 0.0175);
      b.rod(steel, [s * 0.336, 2.68, at], [s * 0.336, 2.69, at], 0.036, 'paint', 32);
      b.rod(steel, [s * 0.337, 2.655, at], [s * 0.336, 2.682, at], 0.0235, 'paint', 28);
      b.rod(steel, [s * 0.5, 0.379, at], [s * 0.5, 0.388, at], 0.038, 'paint', 32);
      b.rod(steel, [s * 0.5, 0.388, at], [s * 0.5, 0.42, at], 0.0235, 'paint', 28);
      surface(3);
      press(s * 0.5, 1.42, at, 1);
    }
    // One plinth carries two seats back to back, over the wheel below them.
    surface(5);
    for (let i = 0; i < row.length; i++) {
      const [z, facing] = row[i], next = row[i + 1], pair = !!next && facing === 1 && next[1] === -1 && next[0] - z < 1;
      plinth(b, s, z - 0.205, (pair ? next[0] : z) + 0.205);
      if (pair) i++;
    }
    if (row.length) {
      const from = Math.max(start, row[0][0] - 0.36), to = Math.min(stop, row[row.length - 1][0] + 0.36), middle = (from + to) / 2;
      surface(5);
      // The floor below the seats is a little higher, with round corners and an edge of steel.
      const ring = (inset: number) => rounded([s * 0.69, middle], [0.4 - inset, (to - from) / 2 - inset], 0.13 - inset);
      const rim = ring(0), lip = ring(0.012);
      b.grid(black, rim.length, 2, (i, j) => (j ? [s * 0.69, 0.379, middle] : [lip[i][0], 0.379, lip[i][1]]));
      surface(4);
      b.grid(steel, rim.length, 3, (i, j) => (j < 2 ? [rim[i][0], j ? 0.381 : 0.36, rim[i][1]] : [lip[i][0], 0.381, lip[i][1]]));
    }
  }
}

/** What is screwed and glued to the walls around a joint: a rubber edge, a lid with a grille over the heater, and prints in both languages. */
export function notices(b: Batch, start: number, stop: number, end: boolean) {
  for (const t of end ? [1] : sides) for (const s of sides) {
    // The side of the wall that looks into this body.
    const z = (t > 0 ? stop : start) - t * 0.0855, print = (region: typeof poster, x: number, y: number, wide: number, high: number) => {
      const [u, v, U, V] = region, l = x + (t * wide) / 2, r = x - (t * wide) / 2, at = z - t * 0.0012;
      b.strip(0xffffff, [[l, y - high / 2, at], [r, y - high / 2, at]], [[l, y + high / 2, at], [r, y + high / 2, at]], 'chart', [u, v, U, V]);
    };
    b.surface(3);
    b.box(0x25292b, s * 0.8375, 1.42, z - t * 0.001, 0.009, 2.08, 0.008);
    // A lid with a grille, a dark joint around it and a screw in each corner.
    b.box(0x54595a, s * 0.962, 0.72, z - t * 0.0006, 0.2, 0.44, 0.0012);
    b.surface(5);
    b.box(pale, s * 0.962, 0.72, z - t * 0.002, 0.194, 0.434, 0.004);
    b.surface(3);
    for (let k = 0; k < 9; k++) b.box(0x1b1e20, s * 0.962, 0.585 + k * 0.0165, z - t * 0.0042, 0.142, 0.0065, 0.001);
    for (const u of sides) for (const v of sides) b.rod(0x5a6062, [s * 0.962 + u * 0.083, 0.72 + v * 0.203, z - t * 0.003], [s * 0.962 + u * 0.083, 0.72 + v * 0.203, z - t * 0.0052], 0.0052, 'paint', 12);
    if (s * t > 0) print(poster, s * 0.965, 1.73, 0.21, 0.309);
    else {
      print(give, s * 0.965, 1.62, 0.15, 0.15);
      print(camera, s * 0.965, 1.83, 0.15, 0.11);
    }
  }
}

/** The wall to the cab, as the saloon sees it: one sheet of black glass with a door in it. */
export function cabWall(b: Batch, z: number, clear: number) {
  const { strip, box, surface } = b;
  strip(clear, [[1.13, 0.37, z], [-1.13, 0.37, z]], [[1.13, 2.62, z], [-1.13, 2.62, z]], 'glass');
  surface(3);
  // The back of the driver's seat, up to their shoulders.
  const wide = Array.from({ length: 17 }, (_, i) => (i / 8 - 1) * 0.225);
  strip(0x15181b, wide.map((x) => [x, 1.2, z - 0.035]), wide.map((x) => [x, 1.6 - 0.1 * (1 - Math.sqrt(1 - Math.max(0, (Math.abs(x) - 0.125) / 0.1) ** 2)), z - 0.035]));
  for (const x of [-0.375, 0.375]) box(0x1c2023, x, 1.48, z + 0.002, 0.006, 2.2, 0.006);
  surface(4);
  b.rod(steel, [0.3, 0.98, z + 0.045], [0.3, 1.24, z + 0.045], 0.011, 'paint', 14);
  for (const y of [1.0, 1.22]) b.rod(steel, [0.3, y, z], [0.3, y, z + 0.045], 0.009, 'paint', 12);
  b.rod(steel, [0.3, 0.88, z], [0.3, 0.88, z + 0.012], 0.024, 'paint', 18);
  const [u, v, U, V] = notice;
  strip(0xffffff, [[-0.115, 1.27, z + 0.006], [0.115, 1.27, z + 0.006]], [[-0.115, 1.54, z + 0.006], [0.115, 1.54, z + 0.006]], 'chart', [u, v, U, V]);
}
