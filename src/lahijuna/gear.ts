import type { Batch, Vertex } from './batch.js';
import { rubber, steel, slate } from './cab.js';

export function bogie({ box, rod }: Batch, z: number, motor: boolean, high: boolean) {
  const r = motor ? 0.43 : 0.4,
    d = motor ? 1.35 : 1.375;
  box(0, 0.52, z, 2.1, 0.38, 3.3, rubber);
  for (const s of [-1, 1]) {
    box(1.05 * s, 0.44, z, 0.24, 0.21, 3.22, 0x353942);
    for (const a of [-1, 1]) {
      const at = z + a * d;
      rod([s * 0.696, r, at], [s * 0.828, r, at], r, 0x434750, high ? 16 : 8);
      if (!high) continue;
      rod([s * 0.83, r, at], [s * 0.86, r, at], r - 0.037, rubber, 14);
      rod([s * 1.14, r, at], [s * 1.24, r, at], 0.145, 0x626671, 10);
      rod([s * 1.23, r, at], [s * 1.255, r, at], 0.086, rubber, 8);
      rod([s * 1.14, 0.35, at], [s * 1.14, 0.69, z + a * 0.74], 0.047, steel);
      for (let i = 0; i < 4; i++)
        rod([s, 0.39 + i * 0.068, z + 0.55 * a], [s, 0.44 + i * 0.068, z + 0.55 * a], 0.169, 0x4d5053, 8);
    }
  }
}

export function roof({ box, rod }: Batch, s: number, high: boolean) {
  for (const [z, len] of [
    [26, 6.8],
    [8, 3.4],
    [32, 2.6],
  ]) {
    box(0, 4.14, z * s, 2.29, 0.35, len, slate);
    box(0, 4.34, z * s, 2.19, 0.1, len - 0.09, steel);
    for (const side of [-1, 1]) {
      box(1.16 * side, 4.16, z * s, 0.05, 0.29, len - 0.21, rubber);
      if (high)
        for (let i = 0; i < 4; i++)
          box(1.19 * side, 4.055 + 0.064 * i, z * s, 0.025, 0.02, len - 0.19, steel);
    }
    if (high)
      for (const d of [-1, 1]) {
        let at = (z + d * len * 0.21) * s;
        rod([0, 4.387, at], [0, 4.4, at], 0.47, rubber, 16);
        for (let i = -3; i <= 3; i++) box(i * 0.116, 4.405, at, 0.036, 0.014, 0.87, steel);
      }
  }
  // The collector on the B half is raised. The opposite knuckle folds flat.
  const h = s > 0 ? 5.98 : 4.54,
    knee = s > 0 ? 4.99 : 4.35;
  const elbow: Vertex = [0, knee, -s * 15.05];
  box(0, 4.29, -s * 16.35, 1.58, 0.066, 2.7, rubber);
  for (let d of [-1, 1]) {
    for (const z of [15.46, 17.29]) rod([d * 0.57, 4.32, -s * z], [d * 0.57, 4.395, -s * z], 0.1, 0x8e5147);
    rod([d * 0.57, 4.395, -s * 17.27], elbow, 0.045, 0x743c3d);
    rod(elbow, [d * 0.47, h - 0.19, -s * 17.22], 0.031, slate);
    rod([d * 0.47, h - 0.19, -s * 17.22], [d * 0.64, h - 0.032, -s * 17.22], 0.03, rubber);
    rod(
      [-0.78, h - 0.024, -s * 17.22 + d * 0.12],
      [0.78, h - 0.024, -s * 17.22 + d * 0.12],
      0.024,
      rubber,
      8,
    );
    rod([d * 0.7, h - 0.024, -s * 17.22 - 0.12], [d * 0.7, h - 0.024, -s * 17.22 + 0.12], 0.023, steel);
    rod([d * 0.7, h - 0.024, -s * 17.22], [d * 0.955, h - 0.18, -s * 17.22], 0.026, steel);
  }
}
