import type { Batch } from '../artic/geometry.js';
import type { Vector3Tuple } from 'three';
import { steel, dark, seal, yellow, lining } from './panels.js';
import { inside } from '../artic/finishes.js';
import { seats as layout } from './interior.js';
import { valmetSpec } from './spec.js';

export type ValmetSeat = Omit<typeof layout[number], 'localZ'>;

function deck(b: Batch, x: number, z: number, w: number, d: number, y: number) {
  b.box(0x454947, x, y - 0.057, z, w, 0.114, d);
}
export function floor(b: Batch, index: number, start: number, end: number) {
  b.surface(5);
  if (index === 1) {
    deck(b, 0, 0, 2.214, 3.06, 0.39);
    for (const s of [-1, 1]) {
      for (const [a, d, y] of [
        [1.53, 0.26, 0.56],
        [1.79, 0.26, 0.735],
        [2.05, end - 2.05, 0.91],
      ]) {
        deck(b, 0, (a + d / 2) * s, 2.216, d, y);
        b.box(steel, 0, y - 0.095, (a + 0.012) * s, 2.203, 0.177, 0.031);
        b.box(yellow, 0, y + 0.004, (a + 0.035) * s, 2.202, 0.008, 0.035);
      }
    }
  } else {
    let a = start;
    for (const { z, width } of valmetSpec.doors.filter((d) => d.section === index)) {
      const until = z - width / 2;
      if (until > a) deck(b, 0, (a + until) / 2, 2.215, until - a, 0.91);
      deck(b, -0.36, z, 1.5, width, 0.91);
      for (const [x, y] of [
        [0.515, 0.73],
        [0.765, 0.545],
        [1.015, 0.36],
      ]) {
        deck(b, x, z, 0.25, width, y);
        b.box(steel, x - 0.14, y + 0.086, z, 0.026, 0.172, width);
        // The door threshold carries the lowest yellow edge.
        if (y > 0.36) b.box(yellow, x + 0.086, y + 0.004, z, 0.048, 0.008, width);
      }
      for (const s of [-1, 1]) {
        b.box(dark, 0.752, 0.632, z + (s * width) / 2, 0.718, 0.553, 0.027);
        b.surface(4);
        b.rod(steel, [0.51, 0.91, z + s * 0.825], [0.51, 2.966, z + s * 0.825], 0.021);
        b.rod(steel, [0.51, 1.85, z + s * 0.825], [1.056, 1.38, z + s * 0.825], 0.021);
        b.surface(5);
      }
      a = z + width / 2;
    }
    if (end > a) deck(b, 0, (end + a) / 2, 2.215, end - a, 0.91);
  }
  b.surface(0);
}

export function saloon(b: Batch, index: number, start: number, end: number, seats: ValmetSeat[], up = false) {
  const mid = index === 1;
  for (const {localZ, ...place} of layout) {
    if (place.section !== index) continue;
    const {x, facing, fold, floor:y} = place, z = localZ;
    seats.push({...place,z});
    const p = (u: number, v: number, w: number): Vector3Tuple => (fold ? [x - w, y + v, z + u] : [x + u, y + v, z + w * facing]);
    const block = (color: number, u: number, v: number, w: number, width: number, height: number, depth: number) =>
      b.box(color, ...p(u, v, w), fold ? depth : width, height, fold ? width : depth);
    b.surface(3);
    block(dark, 0, 0.24, 0.064, 0.089, 0.42, 0.094);
    b.surface(4);
    const raised = fold && up;
    if (raised) block(steel, 0, 0.64, 0.003, 0.414, 0.42, 0.048);
    else block(steel, 0, 0.386, 0, 0.414, 0.048, 0.42);
    b.surface(3);
    block(dark, 0, 0.714, 0.216, 0.42, 0.622, 0.058);
    b.surface(2);
    if (raised) {
      // The cushion leans against the backrest, with its frame outwards.
      block(0x167969, 0, 0.64, 0.07, 0.405, 0.374, 0.086);
      b.rod(0x167969, p(-0.201, 0.827, 0.07), p(0.201, 0.827, 0.07), 0.043, 'paint', 10);
    } else {
      block(0x167969, 0, 0.441, -0.006, 0.405, 0.086, 0.374);
      b.rod(0x167969, p(-0.201, 0.441, -0.193), p(0.201, 0.441, -0.193), 0.043, 'paint', 10);
    }
    block(0x106758, 0, 0.735, 0.155, 0.396, 0.543, 0.081);
    b.rod(0x106758, p(-0.197, 1.006, 0.155), p(0.197, 1.006, 0.155), 0.041, 'paint', 10);
    for (const s of [-1, 1]) {
      b.rod(0x135b50, p(s * 0.185, 0.508, 0.121), p(s * 0.185, 0.979, 0.121), 0.013);
      b.rod(steel, p(s * 0.202, 0.412, 0.234), p(s * 0.202, 0.982, 0.234), 0.011);
    }
    for (const s of [-1, 1]) b.rod(0x00594b, p(s * 0.17, 0.95, 0.214), p(s * 0.17, 1.124, 0.214), 0.022);
    b.rod(0x00725b, p(-0.185, 1.124, 0.214), p(0.185, 1.124, 0.214), 0.028);
    b.surface(0);
  }
  const len = end - start,
    centre = (start + end) / 2;
  b.surface(5);
  b.box(lining, 0, 3.012, centre, 2.177, 0.074, len);
  b.box(steel, 0, 2.945, centre, 0.225, 0.064, len);
  for (let z = start + 0.06; z < end - 0.1; z += 1.36) {
    const d = Math.min(end - 0.04 - z, 1.324);
    b.box(0xfff3d9, 0, 2.909, z + d / 2, 0.151, 0.02, d, 'glow');
    b.box(steel, 0, 2.969, z, 2.136, 0.012, 0.018);
  }
  for (const s of [-1, 1]) {
    const x = s < 0 ? -0.188 : 0.59;
    b.surface(4);
    b.rod(steel, [x, 2.743, start], [x, 2.743, end], 0.019);
    const poles = mid
      ? [-1.535, 1.535]
      : index === 0
        ? [-2.537, -1.053, 0.431, 1.915]
        : [-2.086, -0.602, 0.882, 2.366];
    for (const z of poles) {
      const base = mid ? 0.39 : 0.91;
      b.rod(steel, [x, base, z], [x, 2.972, z], 0.019);
      b.rod(steel, [x, base, z], [x, base + 0.073, z], 0.047);
      b.surface(3);
      b.box(0xffc333, x, base + 1.22, z, 0.062, 0.141, 0.073);
      b.box(0xcd2527, x - s * 0.034, base + 1.221, z, 0.024, 0.047, 0.045);
      b.surface(4);
    }
    if (mid)
      for (const t of [-1, 1]) {
        b.rod(steel, [x, 1.41, 1.535 * t], [x, 1.98, 2.502 * t], 0.021);
        b.rod(steel, [x, 0.91, 2.502 * t], [x, 1.98, 2.502 * t], 0.021);
      }
  }
  b.surface(5);
  if (index !== 2) {
    b.box(seal, 0, 2.733, start + 0.212, 0.933, 0.156, 0.085);
    b.strip(
      0xffb851,
      [
        [-0.446, 2.676, start + 0.257],
        [0.446, 2.676, start + 0.257],
      ],
      [
        [-0.446, 2.791, start + 0.257],
        [0.446, 2.791, start + 0.257],
      ],
      'print',
      inside,
    );
  }
  const z = mid ? 0.868 : index === 0 ? -2.523 : -2.082;
  b.box(seal, 0.521, 1.785, z, 0.162, 0.291, 0.124);
  b.box(0x3d92bd, 0.521, 1.83, z + 0.065, 0.133, 0.122, 0.01, 'glow');
  b.box(0xb9cd39, 0.521, 1.72, z + 0.065, 0.098, 0.039, 0.01);
  b.surface(0);
}
