import type { Batch } from '../artic/geometry.js';
import type { Vector3Tuple } from 'three';
import { steel, dark, seal, yellow, lining } from './panels.js';
import { inside } from '../artic/finishes.js';
import { seats as layout } from './interior.js';
import { valmetSpec } from './spec.js';
import { follows } from '../saloon/daylit.js';

export type ValmetSeat = Omit<typeof layout[number], 'localZ'>;

function deck(b: Batch, x: number, z: number, w: number, d: number, y: number) {
  b.box(follows() ? 0x484c4e : 0x454947, x, y - 0.057, z, w, 0.114, d);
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
    for (const { z, width, entryOffset } of valmetSpec.doors.filter((d) => d.section === index)) {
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
        // The cab bulkhead closes the forward half of the first doorway.
        if (entryOffset && s < 0) continue;
        b.surface(4);
        b.rod(follows() ? 0x7c8282 : steel, [0.51, 0.91, z + s * 0.825], [0.51, 2.966, z + s * 0.825], 0.021);
        // Higher at the wall on Ultra, clear of the knees of whoever sits there.
        b.rod(follows() ? 0x7c8282 : steel, [0.51, follows() ? 1.95 : 1.85, z + s * 0.825], [1.056, follows() ? 1.65 : 1.38, z + s * 0.825], 0.021);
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
    block(dark, 0, 0.635, 0.216, 0.42, 0.464, 0.058);
    b.surface(2);
    if (raised) {
      // The cushion leans against the backrest, with its frame outwards.
      block(0x167969, 0, 0.64, 0.07, 0.405, 0.374, 0.086);
      b.rod(0x167969, p(-0.201, 0.827, 0.07), p(0.201, 0.827, 0.07), 0.043, 'paint', 10);
    } else {
      block(0x167969, 0, 0.441, -0.006, 0.405, 0.086, 0.374);
      b.rod(0x167969, p(-0.201, 0.441, -0.193), p(0.201, 0.441, -0.193), 0.043, 'paint', 10);
    }
    // The cover rolls over the crown and meets the rear shell at
    // a welt. The last two close rows turn the seam back under it.
    const wrap = [
      [0.457, 0.195, 0.114, 0.58], [0.58, 0.2, 0.102, 0.94],
      [0.949, 0.2, 0.117, 1], [1.009, 0.195, 0.133, 1.08],
      [1.036, 0.188, 0.158, 1.19], [1.046, 0.178, 0.19, 1.16],
      [1.034, 0.19, 0.225, 1.06], [1.01, 0.198, 0.247, 0.96],
      [0.884, 0.202, 0.249, 0.82], [0.879, 0.202, 0.251, 0.47],
      [0.875, 0.202, 0.254, 1.23], [0.87, 0.202, 0.252, 0.73],
      [0.862, 0.199, 0.241, 0.46],
    ];
    const cross = [-1, -0.89, 0, 0.89, 1];
    b.grid(0x106758, cross.length, wrap.length, (i, j) => {
      const [h, width, d, tone] = wrap[j], u = cross[i], round = u ** 12;
      return [...p(u * width, h - Math.max(0, h - .95) * round * .24, d + (.19 - d) * round * .31),
        tone * (1 - .24 * round)];
    });
    for (const sign of [-1, 1]) {
      b.strip(0x115e52, wrap.map(([h, w, d]) => p(sign * w, h - Math.max(0, h - .95) * .24, d + (.19 - d) * .31)),
        wrap.map(([h, w]) => p(sign * w, h - Math.max(0, h - .95) * .24, .19)));
      b.surface(4);
      // Both ends disappear into the frame. Spend the cap vertices on the grip.
      b.grid(steel, 6, 2, (i, j) => {
        const a = i * Math.PI / 3;
        return [...p(sign * .202 + .011 * Math.cos(a), j ? .86 : .392, .234 - .011 * Math.sin(a)), 1];
      }, true);
      b.surface(2);
    }
    b.surface(3);
    // Sweep each quarter circle with the cross section normal to the bend.
    b.grid(0x166d5d, 8, 12, (i, j) => {
      const side = j < 6 ? -1 : 1, end = j === 0 || j === 11;
      const a = Math.max(0, Math.min(4, side < 0 ? 5 - j : j - 6)) * Math.PI / 8;
      const t = i * Math.PI / 4, radius = .049 + .022 * Math.cos(t);
      const u = side * (.121 + radius * Math.sin(a));
      const h = end ? .995 : 1.075 + radius * Math.cos(a);
      return [...p(u, h, .195 + .024 * Math.sin(t)), end ? .42 : 1 + .26 * Math.cos(t)];
    }, true);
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
