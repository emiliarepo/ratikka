import * as THREE from 'three';
import type { CarSection } from './index.js';
import { smoothNormals } from './pleats.js';
import { modelled } from '../../render/models.js';
import { follows } from '../saloon/daylit.js';

/** Folds of the bellows, and the points along each where they are round. */
const FOLDS = 9, ROUND = 6;
/** The round shoulder between side and roof, from the outside in. */
const shoulder = [[1.171, 2.9], [1.158, 3.07], [1.123, 3.19], [1.062, 3.27], [0.97, 3.305]] as const;

// Loft each pleat between the independently posed section ends, including grade changes.
export function joint(front: CarSection & { shell?: THREE.Group }, back: CarSection, material: THREE.Material, low: boolean) {
  const round = !low && modelled(),
    count = low ? 2 : round ? FOLDS * ROUND : 16;
  const top: readonly (readonly [number, number])[] = round ? shoulder : [[1.171, 2.94], [1.072, 3.305]];
  const profile: (THREE.Vector2Tuple | null)[] = [
    [-1.124, 0.197],
    [-1.171, 0.53],
    ...top.map(([x, y]): THREE.Vector2Tuple => [-x, y]),
    ...top.toReversed().map(([x, y]): THREE.Vector2Tuple => [x, y]),
    [1.171, 0.53],
    [1.124, 0.197],
    [-1.124, 0.197],
  ];
  const outside = profile.length;
  /** On Ultra the daylight of the saloon reaches the tunnel, between folds of rubber and over a plate of its own on the floor. */
  const lit = !low && follows(), plate = 9;
  /** How far a fold has risen, from its groove to its back. */
  const risen = (i: number) => round ? Math.sin((Math.PI * (i % ROUND)) / ROUND) ** 0.6 : i % 2;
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
  if (lit) profile.push(null, [-0.79, 0.3545], [0.79, 0.3545]);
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
        c = !lit || j < outside ? (j > outside ? 0.19 : 0.036 + 0.067 * risen(i)) : j >= outside + plate ? 0.03 : 0.17 - 0.125 * risen(i);
      colors.push(c, c * 1.1, c * 1.19);
      if (i && profile[j] && profile[j - 1]) indices.push(k - N - 1, k - N, k, k - N - 1, k, k - 1);
    }
  geo.setAttribute('position', positions);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('surfaceId', new THREE.Uint8BufferAttribute(Array.from({ length: (count + 1) * N }, (_, k) => (lit && k % N > outside ? 5 : 0)), 1));
  geo.setIndex(indices);
  const normals = new THREE.BufferAttribute(new Float32Array(positions.array.length), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('normal', normals);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.75, front.length / 2), 2.6);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'Bellows';
  // The same corners and the same shade as the painted body, or the largest shader of all is built a second time for these folds.
  mesh.receiveShadow = true;
  front.group.add(mesh);
  if (lit) Object.assign(mesh.userData, front.shell?.userData ?? {});
  const previous = new THREE.Matrix4(),
    matrix = new THREE.Matrix4(),
    v = new THREE.Vector3(),
    w = new THREE.Vector3();
  let initialized = false;
  // The farthest that any point of the rear frame lies from the middle of its car.
  const wide = Math.max(...profile.map((p) => (p ? Math.abs(p[0]) : 0))) + 0.049,
    high = Math.max(...profile.map((p) => (p ? Math.abs(p[1]) : 0))) + 0.049,
    long = Math.abs(back.length / 2 - 0.397);
  /** Whether a point of the bellows can have moved by a millimetre along an axis since they were last shaped. */
  function moved() {
    const a = matrix.elements,
      b = previous.elements;
    for (let i = 0; i < 3; i++)
      if (
        Math.abs(a[i] - b[i]) * wide + Math.abs(a[i + 4] - b[i + 4]) * high +
          Math.abs(a[i + 8] - b[i + 8]) * long + Math.abs(a[i + 12] - b[i + 12]) >= 0.001
      )
        return true;
    return false;
  }
  return () => {
    front.group.updateMatrix();
    back.group.updateMatrix();
    matrix.copy(front.group.matrix).invert().multiply(back.group.matrix);
    if (initialized && !moved()) return;
    previous.copy(matrix);
    initialized = true;
    for (let i = 0; i <= count; i++)
      for (let j = 0; j < N; j++) {
        const point = profile[j];
        if (!point) continue;
        const [x, y] = point,
          r = 0.049 * risen(i);
        v.set(x + Math.sign(x) * r, y + (y >= 2.9 ? r * (round ? Math.min(1, (y - 2.9) / 0.3) : 1) : 0), front.length / 2 - 0.397);
        w.set(v.x, v.y, -back.length / 2 + 0.397).applyMatrix4(matrix);
        v.lerp(w, i / count);
        positions.setXYZ(i * N + j, v.x, v.y, v.z);
      }
    positions.needsUpdate = true;
    smoothNormals(indices, positions.array as Float32Array, normals.array as Float32Array);
    normals.needsUpdate = true;
  };
}
