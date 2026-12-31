import { smoothNormals } from '../artic/pleats.js';
import { follows } from '../saloon/daylit.js';
import { jointHalf } from './interior.js';
import type { CarSection, Materials } from './panels.js';
import * as T from 'three';
import { batch, type Batch } from '../artic/geometry.js';
import { dark, seal, steel } from './panels.js';
import { wheel } from '../wheel.js';

export function truck(parent: T.Group, materials: Materials, z: number, low: boolean) {
  const g = new T.Group(),
    b = batch(g, materials);
  g.name = 'Bogie';
  parent.add(g);
  g.position.z = z;
  b.box(seal, 0, 0.427, 0, 1.42, 0.253, 2.33);
  for (const s of [-1, 1]) {
    b.box(dark, s * 0.757, 0.34, 0, 0.192, 0.204, 2.24);
    for (const t of [-1, 1]) {
      const p = t * 0.9;
      wheel(b, s, 0.36, p, low);
      if (low) continue;
      b.rod(dark, [s * 0.564, 0.36, p], [s * 0.611, 0.36, p], 0.309, 'paint', 20);
      b.rod(steel, [s * 0.598, 0.36, p], [s * 0.887, 0.36, p], 0.154, 'paint', 12);
      b.rod(seal, [s * 0.882, 0.36, p], [s * 0.919, 0.36, p], 0.099);
      for (let i = 0; i < 5; i++)
        b.rod(
          steel,
          [s * 0.769, 0.3 + i * 0.039, t * 0.507],
          [s * 0.769, 0.321 + i * 0.039, t * 0.507],
          0.136,
        );
      b.box(steel, s * 0.799, 0.19, p, 0.223, 0.139, 0.264);
    }
    b.box(dark, s * 0.5, 0.097, 0, 0.146, 0.11, 0.909);
  }
  b.finish();
  return g;
}

/** What hangs below the floor of an end car, or one would look right through under it. `t` is the end with a cab. */
export function underframe(b: Batch, t: -1 | 1, low: boolean) {
  const box = (colour: number, x: number, y: number, from: number, to: number, w: number, h: number) =>
    b.box(colour, x, y, (t * (from + to)) / 2, w, h, to - from);
  // The crossbeam behind the guard bar, and the apron that hangs from it.
  box(seal, 0, 0.45, 4.1, 4.62, 1.72, 0.36);
  box(seal, 0, 0.49, 2.76, 4.1, 1.3, 0.24);
  box(seal, 0, 0.5, -3.4, 0, 0.62, 0.22);
  if (low) return;
  // Between the step wells hang the boxes of the motors, the air tank and the sand.
  for (const s of [-1, 1]) {
    box(0x2b3436, s * 0.68, 0.42, -1.2, -0.08, 0.6, 0.38);
    box(dark, s * 0.68, 0.45, -1.96, -1.34, 0.56, 0.31);
    for (const z of [-1.02, -0.64, -0.26]) box(seal, s * 0.986, 0.42, z - 0.13, z + 0.13, 0.014, 0.27);
    b.rod(seal, [s * 0.36, 0.33, t * -2.1], [s * 0.36, 0.33, t * -3.3], 0.11, 'paint', 12);
    b.rod(steel, [s * 0.5, 0.3, t * 2.9], [s * 0.5, 0.3, t * 4.1], 0.02);
  }
}

export function roof(b: Batch, index: number, a: number, c: number, low: boolean) {
  const z = (a + c) * 0.5,
    d = c - a;
  b.box(0xc5c2ae, 0, 3.193, z, 2.208, 0.171, d);
  b.box(0x727975, 0, 3.294, z, 2.054, 0.049, d - 0.09);
  const centre = index === 0 ? 1.505 : z,
    len = index === 0 ? 5.39 : d - 0.68;
  b.box(dark, 0, 3.405, centre, 1.56, 0.214, len);
  b.box(0x818682, 0, 3.519, centre, 1.478, 0.041, len - 0.135);
  if (index === 0) b.box(dark, 0, 3.39, -2.433, 1.255, 0.165, 2.751);
  if (low) return;
  for (const s of [-1, 1]) {
    b.rod(seal, [s * 0.882, 3.347, a + 0.1], [s * 0.882, 3.347, c - 0.1], 0.026);
    for (let i = 0; i < 6; i++)
      b.box(steel, s * 0.789, 3.408, centre + (len * (i - 2.5)) / 6, 0.025, 0.195, 0.037);
    for (let i = 0; i < 4; i++)
      b.box(0x1e2b30, s * 0.7815, 3.36 + i * 0.041, centre, 0.018, 0.017, len - 0.204);
    for (const t of [-1, 1]) {
      const p = centre + t * len * 0.265;
      b.rod(seal, [s * 0.383, 3.546, p], [s * 0.383, 3.577, p], 0.315, 'paint', 24);
      for (let k = -4; k <= 4; k++)
        b.box(steel, s * 0.383, 3.582, p + k * 0.06, Math.sqrt(0.39 - k * k * 0.0144), 0.012, 0.013);
    }
  }
}

export function joint(a: CarSection, b: CarSection, materials: Materials, low: boolean) {
  const n = low ? 2 : 16;
  const profile: (T.Vector2Tuple | null)[] = [
    [-1.077, 0.59],
    [-1.077, 3.087],
    [-0.966, 3.2],
    [0.966, 3.2],
    [1.077, 3.087],
    [1.077, 0.59],
    [-1.077, 0.59],
  ];
  if (!low)
    profile.push(
      null,
      [-0.819, 0.91],
      [-0.819, 2.755],
      [-0.683, 2.909],
      [0.683, 2.909],
      [0.819, 2.755],
      [0.819, 0.91],
      [-0.819, 0.91],
    );
  // On Ultra the light of the saloon falls on folds of dark rubber and on the plate between the cars.
  const lit = !low && follows();
  if (lit) profile.push(null, [-0.78, 0.9145], [0.78, 0.9145]);
  const m = profile.length,
    geo = new T.BufferGeometry(),
    indices: number[] = [],
    colors: number[] = [];
  const xyz = new T.BufferAttribute(new Float32Array((n + 1) * m * 3), 3).setUsage(T.DynamicDrawUsage);
  for (let i = 0; i <= n; i++)
    for (let j = 0; j < m; j++) {
      const k = i * m + j,
        c = lit && j >= 8 ? (j > 15 ? 0.035 : i % 2 ? 0.04 : 0.15) : j >= 8 ? 0.235 : i % 2 ? 0.103 : 0.023;
      colors.push(c, c * 1.04, c * 1.06);
      if (i && j && profile[j] && profile[j - 1]) indices.push(k - m - 1, k - m, k, k - m - 1, k, k - 1);
    }
  geo.setAttribute('position', xyz);
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  if (lit) geo.setAttribute('surfaceId', new T.Uint8BufferAttribute(Array.from({ length: (n + 1) * m }, (_, k) => (k % m > 7 ? 5 : 0)), 1));
  geo.setIndex(indices);
  const normals = new T.BufferAttribute(new Float32Array(xyz.array.length), 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('normal', normals);
  geo.boundingSphere = new T.Sphere(new T.Vector3(0, 1.9, a.length / 2), 2.6);
  const mesh = new T.Mesh(geo, lit ? materials.paint : materials.rubber);
  mesh.name = 'Bellows';
  // With paint and no shadows, the paint of the whole tram would be built once more for the bellows alone.
  mesh.receiveShadow = lit;
  a.group.add(mesh);
  const matrix = new T.Matrix4(),
    previous = new T.Matrix4(),
    v = new T.Vector3(),
    w = new T.Vector3();
  return () => {
    a.group.updateMatrix();
    b.group.updateMatrix();
    matrix.copy(a.group.matrix).invert().multiply(b.group.matrix);
    if (matrix.elements.every((x, j) => Math.abs(x - previous.elements[j]) < 0.00005)) return;
    previous.copy(matrix);
    for (let i = 0; i <= n; i++)
      for (let j = 0; j < m; j++) {
        const point = profile[j];
        if (!point) continue;
        const [x, y] = point,
          r = i % 2 && (j < 7 || (lit && j < 16)) ? 0.044 : 0;
        v.set(x + Math.sign(x) * r, y + (y > 3 ? r : 0), a.length / 2 - jointHalf);
        w.set(v.x, v.y, -b.length / 2 + jointHalf).applyMatrix4(matrix);
        v.lerp(w, i / n);
        xyz.setXYZ(i * m + j, v.x, v.y, v.z);
      }
    xyz.needsUpdate = true;
    smoothNormals(indices, xyz.array as Float32Array, normals.array as Float32Array);
    normals.needsUpdate = true;
  };
}
