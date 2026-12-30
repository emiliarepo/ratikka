import type { Vector2Tuple, Vector3Tuple } from 'three';
import type { Opening, Row } from '../saloon/layout.js';
import type { Batch } from './geometry.js';
import { map, notice, plain, button } from './prints.js';

const steel = 0xb3bbbf, pale = 0xc5cfd1, black = 0x0a0c0e, dark = 0x15181b, yellow = 0xf0aa14;
const sides = [-1, 1];

/** A round bar along points of one cross-section of the car. Bends are shared, so the light runs around them. */
export function tube({ grid }: Batch, z: number, line: readonly Vector2Tuple[], radius: number, colour = steel, closed = false) {
  const n = 14, last = line.length - 1;
  grid(colour, n, line.length + (closed ? 1 : 0), (i, k) => {
    const j = closed ? k % line.length : k,
      [ax, ay] = line[closed ? (j + last) % line.length : Math.max(0, j - 1)],
      [bx, by] = line[closed ? (j + 1) % line.length : Math.min(last, j + 1)],
      long = Math.hypot(bx - ax, by - ay), a = (i / n) * 2 * Math.PI, out = radius * Math.cos(a);
    return [line[j][0] - (out * (by - ay)) / long, line[j][1] + (out * (bx - ax)) / long, z + radius * Math.sin(a)];
  }, true);
}
/** Round off the corner `b` of a line. */
export const bend = (a: Vector2Tuple, b: Vector2Tuple, c: Vector2Tuple, r: number, n = 8): Vector2Tuple[] => {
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

/** The hoop beside a door: how far its two legs are from the middle of the car, its ends, and the heights of the bars that hold it. */
export const HOOP = { inner: 0.62, outer: 0.9, foot: 0.41, top: 2, bars: [0.62, 1.13, 1.7], radius: 0.02 } as const;
export function hoop(b: Batch, s: number, z: number) {
  const { inner, outer, foot, top, bars, radius } = HOOP, r = (outer - inner) / 2, middle = (inner + outer) / 2;
  const line: Vector2Tuple[] = [];
  for (const [y, from] of [[top - r, 0], [foot + r, Math.PI]] as const)
    for (let i = 0; i <= 12; i++) line.push([s * (middle + r * Math.cos(from + (i * Math.PI) / 12)), y + r * Math.sin(from + (i * Math.PI) / 12)]);
  b.surface(4);
  tube(b, z, line, radius, steel, true);
  for (const y of bars) {
    b.rod(steel, [s * outer, y, z], [s * 1.076, y, z], 0.013, 'paint', 14);
    b.rod(steel, [s * 1.058, y, z], [s * 1.076, y, z], 0.028, 'paint', 16);
  }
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

/** What stands and hangs beside the doors, the poles between two seats back to back, and the floor below the seats. */
export function fittings(b: Batch, start: number, stop: number, rows: Record<number, Row[]>, openings: Record<number, Opening[]>, press: (x: number, y: number, z: number, d: number) => void) {
  const { box, strip, surface } = b;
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
        hoop(b, s, z);
        surface(3);
        press(s * HOOP.inner, 1.45, z, -t);
      }
    }
    const row = [...rows[s]].sort((a, b) => a[0] - b[0]);
    for (const [i, [z, facing]] of row.entries()) {
      const next = row[i + 1];
      if (!next || facing !== 1 || next[1] !== -1 || next[0] - z > 1) continue;
      const at = (z + next[0]) / 2, foot: Vector2Tuple = [s * 0.5, 0.4], knee: Vector2Tuple = [s * 0.5, 2.12], top: Vector2Tuple = [s * 0.33, 2.688];
      // One plinth carries both seats, over the wheel below them.
      surface(5);
      box(0xabb7bb, s * 0.711, 0.59, at, 0.781, 0.265, next[0] - z);
      box(0x08090b, s * 0.711, 0.418, at, 0.713, 0.115, next[0] - z);
      surface(4);
      tube(b, at, [foot, ...bend(foot, knee, top, 0.16), top], 0.0175);
      b.rod(steel, [s * 0.336, 2.662, at], [s * 0.336, 2.69, at], 0.036, 'paint', 20);
      surface(3);
      press(s * 0.5, 1.79, at, 1);
    }
    if (row.length) {
      const from = Math.max(start, row[0][0] - 0.36), to = Math.min(stop, row[row.length - 1][0] + 0.36), middle = (from + to) / 2;
      surface(5);
      box(black, s * 0.69, 0.368, middle, 0.8, 0.022, to - from);
      surface(4);
      box(steel, s * 0.288, 0.369, middle, 0.01, 0.024, to - from);
      for (const z of [from, to]) box(steel, s * 0.69, 0.369, z, 0.81, 0.024, 0.01);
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
