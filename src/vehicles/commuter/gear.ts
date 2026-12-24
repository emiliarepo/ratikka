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

/** A collector on the half behind end s, further out than on the Sm5 by `out`. */
export function pantograph({ box, rod }: Pick<Batch, 'box' | 'rod'>, s: number, raised: boolean, out = 0) {
  const h = raised ? 5.98 : 4.54,
    knee = raised ? 4.99 : 4.35;
  const elbow: Vertex = [0, knee, -s * (15.05 + out)];
  box(0, 4.29, -s * (16.35 + out), 1.58, 0.066, 2.7, rubber);
  for (let d of [-1, 1]) {
    for (const z of [15.46, 17.29]) rod([d * 0.57, 4.32, -s * (z + out)], [d * 0.57, 4.395, -s * (z + out)], 0.1, 0x8e5147);
    rod([d * 0.57, 4.395, -s * (17.27 + out)], elbow, 0.045, 0x743c3d);
    rod(elbow, [d * 0.47, h - 0.19, -s * (17.22 + out)], 0.034, slate);
    rod([d * 0.47, h - 0.19, -s * (17.22 + out)], [d * 0.64, h - 0.032, -s * (17.22 + out)], 0.03, rubber);
    rod(
      [-0.78, h - 0.024, -s * (17.22 + out) + d * 0.12],
      [0.78, h - 0.024, -s * (17.22 + out) + d * 0.12],
      0.024,
      rubber,
      8,
    );
    rod([d * 0.7, h - 0.024, -s * (17.22 + out) - 0.12], [d * 0.7, h - 0.024, -s * (17.22 + out) + 0.12], 0.023, steel);
    rod([d * 0.7, h - 0.024, -s * (17.22 + out)], [d * 0.955, h - 0.18, -s * (17.22 + out)], 0.026, steel);
  }
}
