import type { Vector3Tuple } from 'three';
import type { Batch } from '../artic/geometry.js';
import type { Bench } from '../saloon/sunlight.js';
import { inside } from '../artic/finishes.js';
import { centres, floorHeight, x34Spec as spec } from './spec.js';
import { seats, jointHalf } from './interior.js';
import { steel, seal, seam } from './ends.js';

const red = 0xd7273c,
  cloth = 0x465262,
  ivory = 0xe6e9e6,
  trim = 0x7d8a91;

/** What shades of a seat, whatever it stands on. */
export const bench: Bench = { half: 0.19, base: 0.25, pan: 0.41, deep: 0.16, top: 1.28, back: [0.15, 0.22] };
function chair(b: Batch, x: number, y: number, z: number, f: number) {
  const pos = (u: number, h: number, v: number): Vector3Tuple => [x + u, y + h, z + f * v];
  b.surface(5);
  // The pan stays inside the drooping corners of the cushion.
  b.box(trim, ...pos(0, 0.372, 0.012), 0.386, 0.056, 0.376);
  b.box(0x34454e, ...pos(0, 0.721, 0.201), 0.41, 0.701, 0.065, 'paint', f * 0.074);
  b.surface(2);
  // Wrapped cushion and textile insert, with a separate red head bolster.
  const cross = [-0.209, -0.197, -0.156, 0, 0.156, 0.197, 0.209];
  const cushion = [
    [-0.225, 0.409],
    [-0.208, 0.45],
    [-0.177, 0.465],
    [0.13, 0.439],
    [0.199, 0.415],
  ];
  b.grid(red, cross.length, cushion.length, (i, j) => {
    const u = cross[i],
      [v, h] = cushion[j],
      edge = Math.pow(u / 0.209, 8);
    return [...pos(u, h - 0.037 * edge, v + 0.018 * edge), 1 - 0.26 * edge];
  });
  const back = [
    [0.41, 0.148],
    [0.53, 0.129],
    [0.686, 0.118],
    [0.844, 0.15],
    [1.041, 0.183],
  ];
  b.grid(cloth, cross.length, back.length, (i, j) => {
    const u = cross[i],
      [h, v] = back[j],
      edge = Math.pow(u / 0.209, 6);
    return [...pos(u, h, v + 0.04 * edge), 1 - 0.32 * edge];
  });
  // Narrow the top and radius the corners of the red vinyl cap.
  const profile = [
    [1.023, 0.166],
    [1.046, 0.137],
    [1.248, 0.159],
    [1.29, 0.182],
    [1.303, 0.215],
    [1.294, 0.256],
    [1.264, 0.267],
    [1.038, 0.248],
    [1.023, 0.166],
  ];
  b.grid(red, cross.length, profile.length, (i, j) => {
    const u = cross[i],
      [h, v] = profile[j],
      round = Math.pow(u / 0.209, 8);
    return [
      ...pos(u * (1 - 0.16 * (h - 1)), h + round * (1.15 - h) * 0.15, v + round * (0.211 - v) * 0.58),
      1 - 0.4 * round,
    ];
  });
  for (const side of [-1, 1]) {
    const rim: Vector3Tuple[] = profile.map(([h, v]) =>
      pos(side * 0.209 * (1 - 0.16 * (h - 1)), h + (1.15 - h) * 0.15, v + (0.211 - v) * 0.58),
    );
    b.strip(
      red,
      rim,
      rim.map(() => pos(side * 0.208, 1.15, 0.211)),
    );
  }
  b.surface(4);
  if (Math.abs(x) < 0.6) {
    const s = Math.sign(x);
    b.rod(steel, pos(-s * 0.168, 0.915, 0.238), pos(-s * 0.168, 1.224, 0.27), 0.017);
    b.rod(steel, pos(-s * 0.168, 1.224, 0.27), pos(-s * 0.068, 1.26, 0.257), 0.017);
    b.rod(steel, pos(-s * 0.068, 1.26, 0.257), pos(-s * 0.068, 1.21, 0.216), 0.017);
  }
  b.surface(0);
}

function partition(b: Batch) {
  // Diagonal bulkhead leaves the single front door free on the right.
  const points = [
    [-1.073, -2.36],
    [-0.21, -2.36],
    [0.637, -3.102],
    [1.1, -3.102],
  ];
  const edge = (y: number): Vector3Tuple[] => points.map(([x, z]) => [x, y, z]);
  b.strip(0x505c63, edge(0.36), edge(1.295));
  b.strip(0x30414d, edge(1.295), edge(2.36), 'glass');
  b.strip(0x58656a, edge(2.36), edge(2.68));
  for (const [x, z] of points) b.rod(seal, [x, 0.36, z], [x, 2.652, z], 0.036);
  for (const y of [1.29, 2.36])
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i];
      b.rod(steel, [x, y, z], [u, y, v], 0.021);
    }
}

export function saloon(b: Batch, i: number) {
  const half = spec.lengths[i] / 2 - jointHalf;
  const start = i === 0 ? seam : -half,
    stop = i === 2 ? -seam : half;
  if (i === 0) partition(b);
  if (i === 2) b.box(0x536069, 0, 0.738, 3.868, 1.746, 0.749, 0.394);
  for (const pivot of spec.bogies) {
    const z = pivot - centres[i];
    if (Math.abs(z) > half) continue;
    for (const s of [-1, 1]) {
      b.surface(5);
      b.box(0x253139, s * 0.705, 0.517, z, 0.821, 0.266, 3.256);
      b.box(ivory, s * 0.697, 0.858, z, 0.862, 0.445, 3.19);
      b.box(trim, s * 0.7, 0.657, z, 0.868, 0.043, 3.199);
      b.box(0x25333b, s * 0.7, 1.08, z, 0.84, 0.026, 3.176);
      b.surface(4);
      b.rod(steel, [s * 1.044, 1.107, z], [s * 1.044, 2.55, z], 0.02);
      b.rod(steel, [s * 0.26, 1.075, z - 0.826], [s * 0.26, 2.262, z - 0.826], 0.018);
      b.rod(steel, [s * 0.26, 2.262, z - 0.826], [s * 0.511, 2.45, z - 0.826], 0.019);
      b.rod(steel, [s * 0.511, 2.45, z - 0.826], [s * 0.511, 2.66, z - 0.826], 0.019);
      b.surface(3);
      b.box(0xf6bd33, s * 0.26, 1.467, z - 0.826, 0.06, 0.133, 0.061);
      b.box(red, s * 0.26, 1.472, z - 0.791, 0.041, 0.046, 0.017);
      b.surface(0);
    }
  }
  for (const seat of seats)
    if (seat.section === i) {
      const { x, floor, localZ: z, facing } = seat;
      if (floor < 0.5) b.box(ivory, x, 0.543, z, 0.403, 0.366, 0.36);
      chair(b, x, floor, z, facing);
    }
  // Stowed tip-ups leave the accessible bays open.
  const bays = [
    [0, -1, -6.573, 6],
    [0, 1, -5.796, 2],
    [1, -1, 0, 3],
    [2, -1, 7.53, 3],
  ];
  for (const [section, s, at, count] of bays)
    if (i === section) {
      const z = at - centres[i];
      b.rod(steel, [s * 0.94, 1.41, z - count * 0.212], [s * 0.94, 1.41, z + count * 0.212], 0.019);
      for (let k = 0; k < count; k++) {
        const u = z + (k - (count - 1) / 2) * 0.429;
        b.box(trim, s * 1.014, 0.82, u, 0.092, 0.464, 0.415);
        b.box(cloth, s * 0.954, 0.829, u, 0.064, 0.405, 0.392);
        b.box(0x465964, s * 1.02, 0.542, u, 0.073, 0.208, 0.088);
        b.rod(red, [s * 0.445, 2.35, u], [s * 0.427, 2.135, u - 0.053], 0.012);
        b.rod(red, [s * 0.445, 2.35, u], [s * 0.427, 2.135, u + 0.053], 0.012);
        b.rod(red, [s * 0.427, 2.135, u - 0.053], [s * 0.427, 2.135, u + 0.053], 0.014);
      }
    }
  for (const s of [-1, 1]) {
    const a = i === 0 ? -2.197 : start + 0.098,
      c = stop - 0.098,
      mid = (a + c) / 2,
      len = c - a;
    b.surface(5);
    b.box(ivory, s * 0.826, 2.596, mid, 0.527, 0.109, len);
    b.box(0xd0d8da, s * 0.542, 2.591, mid, 0.038, 0.132, len);
    b.box(0xeee1cc, s * 0.479, 2.622, mid, 0.082, 0.022, len, 'glow');
    b.box(0xfdfdf7, s * 0.372, 2.634, mid, 0.031, 0.023, len);
    b.surface(4);
    b.rod(steel, [s * 0.445, 2.35, a], [s * 0.445, 2.35, c], 0.019);
    for (let z = a; z <= c; z += 1.56) b.rod(steel, [s * 0.445, 2.35, z], [s * 0.599, 2.571, z], 0.017);
    b.surface(0);
  }
  for (const d of spec.doors)
    if (d.section === i) {
      const dir = d.z < 0 ? 1 : -1,
        z = d.z + dir * (d.width / 2 + 0.065);
      b.rod(steel, [0.894, floorHeight(i, 0.894, z), z], [0.894, 2.547, z], 0.024);
      b.box(0x304a57, 0.872, 1.39, z, 0.093, 0.303, 0.174);
      b.box(0x77c8ed, 0.822, 1.457, z, 0.014, 0.091, 0.143, 'glow');
      b.box(0x58ab81, 0.82, 1.332, z, 0.01, 0.095, 0.102);
    }
  const face = i === 2 ? 1 : -1,
    z = face > 0 ? stop - 0.55 : start + (i === 0 ? 1.13 : 0.55);
  b.box(seal, 0, 2.446, z, 1.004, 0.306, 0.098);
  const row = (y: number): Vector3Tuple[] => [
    [0.47 * face, y, z - face * 0.053],
    [-0.47 * face, y, z - face * 0.053],
  ];
  b.strip(0xffffff, row(2.33), row(2.557), 'print', inside);
  b.surface(0);
}
