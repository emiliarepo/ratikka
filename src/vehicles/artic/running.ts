import * as THREE from 'three';
import { batch, type Batch } from './geometry.js';
import type { Materials } from './finishes.js';

const steel = 0x697786,
  dark = 0x252f39,
  alloy = 0xbfcbd0;
export function bogie({ box, rod, strip, surface }: Batch, z: number, low: boolean) {
  // Keep the 132.5 mm underside. The structural floor starts at 218.5 mm,
  // so the hidden top of the frame can stop below the passenger deck.
  box(dark, 0, 0.2375, z, 1.82, 0.21, 2.421);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      const p = z + 0.87 * t;
      rod(steel, [0.434 * s, 0.302, p], [0.565 * s, 0.302, p], 0.302, 'paint', low ? 10 : 24);
      if (low) continue;
      // Carry the plinth finish over the exposed wheel arc beneath the seats.
      surface(5);
      const arch = [
        [-0.334, 0.359],
        [-0.295, 0.458],
        [-0.214, 0.563],
        [-0.125, 0.61],
        [0.125, 0.61],
        [0.214, 0.563],
        [0.295, 0.458],
        [0.334, 0.359],
      ];
      const edge = (x: number): THREE.Vector3Tuple[] => arch.map(([u, y]) => [s * x, y, p + u]);
      strip(0x687782, edge(0.403), edge(0.624));
      for (const x of [0.403, 0.624]) {
        const side = edge(x);
        strip(
          0x88949a,
          side.map(([x, , z]) => [x, 0.356, z]),
          side,
        );
      }
      surface(0);
      rod(dark, [0.566 * s, 0.302, p], [0.582 * s, 0.302, p], 0.251, 'paint', 16);
      rod(steel, [0.583 * s, 0.302, p], [0.802 * s, 0.302, p], 0.127);
      box(steel, 0.86 * s, 0.23, p, 0.218, 0.153, 0.269);
      rod(dark, [0.888 * s, 0.23, p], [0.987 * s, 0.23, p], 0.069);
      rod(steel, [0.895 * s, 0.182, p], [0.895 * s, 0.327, z], 0.05);
    }
    box(dark, 0.73 * s, 0.114, z, 0.154, 0.118, 0.954);
  }
}
export function equipment({ box, rod }: Batch, a: number, b: number, low: boolean) {
  const z = (a + b) / 2,
    d = b - a;
  box(steel, 0, 3.015, z, 2.205, 0.34, d);
  box(dark, 0, 3.223, z, 1.76, 0.115, d - 0.15);
  box(0x9caab2, 0, 3.299, z, 1.657, 0.172, d - 0.244);
  if (low) return;
  for (const s of [-1, 1]) {
    rod(dark, [s * 0.936, 3.211, a + 0.035], [s * 0.936, 3.211, b - 0.035], 0.044);
    for (let i = 0; i < 3; i++) {
      const p = z + ((i - 1) * d) / 3;
      box(alloy, s * 0.411, 3.406, p, 0.787, 0.085, d / 3 - 0.17);
      if (i !== 1) {
        rod(steel, [s * 0.411, 3.445, p], [s * 0.411, 3.471, p], 0.306, 'paint', 20);
        for (let j = -4; j <= 4; j++)
          box(dark, s * 0.411, 3.481, p + j * 0.057, Math.sqrt(0.33 - j * j * 0.012), 0.018, 0.027);
      }
    }
  }
}
export function collector(parent: THREE.Group, materials: Materials, z: number, folded: boolean) {
  const links: THREE.Group[] = [];
  const pole = (color: number, r: number) => {
    const g = new THREE.Group(),
      b = batch(g, materials);
    b.rod(color, [0, 0, 0], [0, 1, 0], r);
    b.finish();
    parent.add(g);
    links.push(g);
  };
  pole(dark, 0.062);
  for (let i = 0; i < 2; i++) pole(alloy, 0.032);
  const carriage = new THREE.Group(),
    b = batch(carriage, materials);
  for (const t of [-1, 1]) {
    b.rod(dark, [-0.65, -0.022, t * 0.154], [0.65, -0.022, t * 0.154], 0.022);
    b.rod(steel, [-0.71, -0.063, t * 0.154], [0.71, -0.063, t * 0.154], 0.025);
    for (const s of [-1, 1]) {
      b.rod(steel, [s * 0.66, -0.057, t * 0.154], [s * 0.918, -0.236, t * 0.154], 0.019);
      b.rod(steel, [s * 0.32, -0.081, t * 0.154], [s * 0.32, -0.169, 0], 0.024);
    }
  }
  b.rod(steel, [-0.412, -0.16, 0], [0.412, -0.16, 0], 0.032);
  b.finish();
  parent.add(carriage);
  const axis = new THREE.Vector3(0, 1, 0),
    v = new THREE.Vector3();
  let last: number | undefined;
  return (height: number) => {
    if (folded) height = 3.96;
    if (last === height) return;
    last = height;
    const dy = (height - 0.16 - 3.49) / 2;
    const elbow = z - Math.sqrt(Math.max(0.04, 1.67 ** 2 - dy ** 2));
    carriage.position.set(0, height, z);
    links.forEach((g, i) => {
      const x = i === 0 ? 0 : i === 1 ? 0.311 : -0.311;
      g.position.set(0, 3.49, i ? elbow : z);
      if (i) g.position.y += dy;
      v.set(x, dy, i ? z - elbow : elbow - z);
      g.scale.y = v.length();
      g.quaternion.setFromUnitVectors(axis, v.normalize());
    });
  };
}
