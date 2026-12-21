import * as THREE from 'three';
import type { CarSection } from './index.js';
import { smoothNormals } from './pleats.js';

// Loft each pleat between the independently posed section ends, including grade changes.
export function joint(front: CarSection, back: CarSection, material: THREE.Material, low: boolean) {
  const count = low ? 2 : 16;
  const profile: (THREE.Vector2Tuple | null)[] = [
    [-1.124, 0.197],
    [-1.171, 0.53],
    [-1.171, 2.94],
    [-1.072, 3.305],
    [1.072, 3.305],
    [1.171, 2.94],
    [1.171, 0.53],
    [1.124, 0.197],
    [-1.124, 0.197],
  ];
  if (!low)
    profile.push(
      null,
      [-0.834, 0.353],
      [-0.834, 2.117],
      [-0.628, 2.384],
      [0.628, 2.384],
      [0.834, 2.117],
      [0.834, 0.353],
      [-0.834, 0.353],
    );
  const N = profile.length,
    geo = new THREE.BufferGeometry(),
    indices: number[] = [],
    colors: number[] = [];
  const positions = new THREE.BufferAttribute(new Float32Array((count + 1) * N * 3), 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  for (let i = 0; i <= count; i++)
    for (let j = 0; j < N; j++) {
      const k = i * N + j,
        c = j > 9 ? 0.19 : i % 2 ? 0.103 : 0.036;
      colors.push(c, c * 1.1, c * 1.19);
      if (i && profile[j] && profile[j - 1]) indices.push(k - N - 1, k - N, k, k - N - 1, k, k - 1);
    }
  geo.setAttribute('position', positions);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const normals = new THREE.BufferAttribute(new Float32Array(positions.array.length), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('normal', normals);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'Bellows';
  mesh.frustumCulled = false;
  front.group.add(mesh);
  const previous = new THREE.Matrix4(),
    matrix = new THREE.Matrix4(),
    v = new THREE.Vector3(),
    w = new THREE.Vector3();
  let initialized = false;
  return () => {
    front.group.updateMatrix();
    back.group.updateMatrix();
    matrix.copy(front.group.matrix).invert().multiply(back.group.matrix);
    if (initialized && matrix.elements.every((x, j) => Math.abs(x - previous.elements[j]) < 0.00005)) return;
    previous.copy(matrix);
    initialized = true;
    for (let i = 0; i <= count; i++)
      for (let j = 0; j < N; j++) {
        const point = profile[j];
        if (!point) continue;
        const [x, y] = point,
          r = i % 2 ? 0.049 : 0;
        v.set(x + Math.sign(x) * r, y + (y > 2.9 ? r : 0), front.length / 2 - 0.397);
        w.set(v.x, v.y, -back.length / 2 + 0.397).applyMatrix4(matrix);
        v.lerp(w, i / count);
        positions.setXYZ(i * N + j, v.x, v.y, v.z);
      }
    positions.needsUpdate = true;
    smoothNormals(indices, positions.array as Float32Array, normals.array as Float32Array);
    normals.needsUpdate = true;
  };
}
