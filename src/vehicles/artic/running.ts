import * as THREE from 'three';
import { batch, type Batch } from './geometry.js';
import type { Materials } from './finishes.js';
import { wheel } from '../wheel.js';
import { follows } from '../saloon/daylit.js';

const steel = 0x697786,
  dark = 0x252f39,
  alloy = 0xbfcbd0;
export function bogie(b: Batch, z: number, low: boolean) {
  const { box, rod, strip, surface } = b;
  // Keep the 132.5 mm underside. The structural floor starts at 218.5 mm,
  // so the hidden top of the frame can stop below the passenger deck.
  box(dark, 0, 0.2375, z, 1.82, 0.21, 2.421);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      const p = z + 0.87 * t;
      wheel(b, s, 0.302, p, low);
      if (low) {
        box(steel, 0.86 * s, 0.23, p, 0.218, 0.153, 0.269);
        rod(dark, [0.888 * s, 0.23, p], [0.987 * s, 0.23, p], 0.069, 'paint', 8);
        continue;
      }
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
      strip(follows() ? 0x1b1f22 : 0x687782, edge(0.403), edge(0.624));
      for (const x of [0.403, 0.624]) {
        const side = edge(x);
        strip(
          follows() ? 0x1b1f22 : 0x88949a,
          side.map(([x, , z]) => [x, 0.356, z]),
          side,
        );
      }
      surface(0);
      rod(dark, [0.566 * s, 0.302, p], [0.582 * s, 0.302, p], 0.251, 'paint', 16);
      rod(steel, [0.583 * s, 0.302, p], [0.802 * s, 0.302, p], 0.127);
      box(steel, 0.86 * s, 0.23, p, 0.218, 0.153, 0.269);
      rod(dark, [0.888 * s, 0.23, p], [0.987 * s, 0.23, p], 0.069);
      rod(steel, [0.895 * s, 0.182, p], [0.895 * s, 0.302, z], 0.05);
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
/** Metres from the foot of the pantograph to its knee, and nearly as far from there to the head. */
const REACH = 1.67;
/** A pantograph with round tubes and all its joints, as [lower arm, upper arms, head, foot]. An arm lies along Y from its foot. */
const fineParts = (b: Batch) => {
  const { box, rod } = b;
  const tube = (color: number, path: THREE.Vector3Tuple[], r: number, n = 12) => {
    for (let i = 1; i < path.length; i++) rod(color, path[i - 1], path[i], r, 'paint', n);
  };
  const ends = [-1, 1];
  const lower = () => {
    tube(dark, [[0, 0, 0], [0, 0.34, 0]], 0.062, 18);
    tube(dark, [[0, 0.34, 0], [0, REACH - 0.06, 0]], 0.05, 18);
    // The knee turns on a shaft across, and a thin rod beside the arm leads the upper one.
    tube(steel, [[-0.13, REACH, 0], [0.13, REACH, 0]], 0.046, 18);
    for (const s of ends) tube(alloy, [[s * 0.13, REACH, 0], [s * 0.152, REACH, 0]], 0.034, 12);
    tube(alloy, [[0.105, 0.16, -0.075], [0.105, REACH - 0.04, -0.085]], 0.012, 8);
    tube(dark, [[0.105, 0.1, -0.075], [0.105, 0.24, -0.075]], 0.021, 10);
  };
  const upper = () => {
    tube(alloy, [[0, 0.02, 0], [0, 0.5, 0]], 0.034, 16);
    tube(alloy, [[0, 0.5, 0], [0, REACH, 0]], 0.027, 16);
  };
  const head = () => {
    for (const t of ends) {
      const w = t * 0.154;
      // A strip of carbon in its metal shoe, and a horn that bends down at each end.
      box(0x15181b, 0, -0.012, w, 1.18, 0.024, 0.042);
      box(alloy, 0, -0.034, w, 1.24, 0.02, 0.05);
      box(steel, 0, -0.056, w, 1.1, 0.026, 0.03);
      for (const s of ends) {
        const horn = Array.from({ length: 9 }, (_, i): THREE.Vector3Tuple => {
          const a = (i / 8) * 1.05;
          return [s * (0.6 + 0.37 * Math.sin(a)), -0.03 - 0.42 * (1 - Math.cos(a)), w];
        });
        tube(alloy, horn, 0.0135, 10);
        tube(steel, [[s * 0.32, -0.06, w], [s * 0.32, -0.13, w * 0.55], [s * 0.32, -0.16, 0]], 0.013, 8);
        tube(dark, [[s * 0.32, -0.075, w * 0.92], [s * 0.32, -0.128, w * 0.58]], 0.022, 10);
      }
    }
    for (const s of ends) tube(steel, [[s * 0.53, -0.05, -0.154], [s * 0.53, -0.05, 0.154]], 0.011, 8);
    tube(steel, [[-0.412, -0.16, 0], [0.412, -0.16, 0]], 0.026, 14);
  };
  const foot = () => {
    for (const s of ends) {
      tube(steel, [[s * 0.36, 0.045, -0.4], [s * 0.36, 0.045, 0.4]], 0.026);
      tube(steel, [[-0.36, 0.045, s * 0.4], [0.36, 0.045, s * 0.4]], 0.026);
      box(steel, s * 0.12, 0.05, 0, 0.035, 0.13, 0.15);
      // Two springs pull the arm up.
      tube(0x3b444c, [[s * 0.2, 0.075, -0.36], [s * 0.2, 0.095, -0.06]], 0.03);
      tube(alloy, [[s * 0.2, 0.095, -0.06], [s * 0.2, 0.1, 0.02]], 0.011, 8);
      for (const t of ends) for (let i = 0; i < 3; i++)
        tube(i % 2 ? 0x4a2a24 : 0x5c342c, [[s * 0.36, -0.03 + i * 0.018, t * 0.4], [s * 0.36, -0.012 + i * 0.018, t * 0.4]], i % 2 ? 0.034 : 0.048, 14);
    }
    tube(steel, [[-0.38, 0.05, 0], [0.38, 0.05, 0]], 0.03, 14);
    box(dark, 0, 0.06, 0.4, 0.2, 0.09, 0.14);
  };
  return [lower, upper, upper, head, foot];
};
export function collector(parent: THREE.Group, materials: Materials, z: number, folded: boolean, fine = false) {
  interface Part {
    pos: Float32Array;
    norm: Float32Array;
    offset: number;
    count: number;
  }
  const templates: { pos: Float32Array; norm: Float32Array; col: Float32Array; surf: Uint8Array; idx: ArrayLike<number> }[] = [];
  const capture = (build: (b: Batch) => void) => {
    const tmp = new THREE.Group(),
      b = batch(tmp, materials);
    build(b);
    b.finish();
    const mesh = tmp.children[0];
    if (!(mesh instanceof THREE.Mesh) || !(mesh.geometry instanceof THREE.BufferGeometry) || !mesh.geometry.index)
      throw Error('Expected collector mesh');
    const g = mesh.geometry,
      index = g.index;
    if (!index) throw Error('Expected indexed collector mesh');
    templates.push({
      pos: new Float32Array(g.attributes.position.array),
      norm: new Float32Array(g.attributes.normal.array),
      col: new Float32Array(g.attributes.color.array),
      surf: new Uint8Array(g.attributes.surfaceId.array),
      idx: Array.from(index.array),
    });
    g.dispose();
  };
  if (fine) for (let i = 0; i < 5; i++) {
    capture(b => fineParts(b)[i]());
    // An arm is stretched to its length later.
    if (i < 3) for (let j = 1, { pos } = templates[i]; j < pos.length; j += 3) pos[j] /= REACH;
  } else {
    capture(b => b.rod(dark, [0, 0, 0], [0, 1, 0], 0.062));
    for (let i = 0; i < 2; i++) capture(b => b.rod(alloy, [0, 0, 0], [0, 1, 0], 0.032));
    capture(b => {
      for (const t of [-1, 1]) {
        b.rod(dark, [-0.65, -0.022, t * 0.154], [0.65, -0.022, t * 0.154], 0.022);
        b.rod(steel, [-0.71, -0.063, t * 0.154], [0.71, -0.063, t * 0.154], 0.025);
        for (const s of [-1, 1]) {
          b.rod(steel, [s * 0.66, -0.057, t * 0.154], [s * 0.918, -0.236, t * 0.154], 0.019);
          b.rod(steel, [s * 0.32, -0.081, t * 0.154], [s * 0.32, -0.169, 0], 0.024);
        }
      }
      b.rod(steel, [-0.412, -0.16, 0], [0.412, -0.16, 0], 0.032);
    });
  }
  const total = templates.reduce((n, t) => n + t.pos.length / 3, 0);
  const pos = new Float32Array(total * 3),
    norm = new Float32Array(total * 3),
    col = new Float32Array(total * 3),
    surf = new Uint8Array(total),
    indices: number[] = [];
  const parts: Part[] = [];
  let offset = 0;
  for (const t of templates) {
    const count = t.pos.length / 3;
    col.set(t.col, offset * 3);
    surf.set(t.surf, offset);
    norm.set(t.norm, offset * 3);
    for (let i = 0; i < t.idx.length; i++) indices.push(offset + t.idx[i]);
    parts.push({ pos: t.pos, norm: t.norm, offset, count });
    offset += count;
  }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  const normAttr = new THREE.BufferAttribute(norm, 3);
  if (!folded) {
    posAttr.setUsage(THREE.DynamicDrawUsage);
    normAttr.setUsage(THREE.DynamicDrawUsage);
  }
  geo.setAttribute('position', posAttr);
  geo.setAttribute('normal', normAttr);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('surfaceId', new THREE.BufferAttribute(surf, 1));
  geo.setIndex(indices);
  const holder = new THREE.Group();
  holder.name = 'Collector';
  // Where the shoe meets the wire.
  if (!folded) Object.assign(holder.userData, { shoe: z, height: 5.5 });
  const mesh = new THREE.Mesh(geo, materials.paint);
  mesh.name = 'paint';
  mesh.castShadow = mesh.receiveShadow = true;
  holder.add(mesh);
  parent.add(holder);
  const axis = new THREE.Vector3(0, 1, 0),
    v = new THREE.Vector3(),
    p = new THREE.Vector3(),
    q = new THREE.Quaternion();
  let last: number | undefined;
  return (height: number) => {
    if (folded) height = 3.96;
    if (last === height) return;
    last = height;
    if (!folded) holder.userData.height = height;
    const dy = (height - 0.16 - 3.49) / 2;
    const elbow = z - Math.sqrt(Math.max(0.04, 1.67 ** 2 - dy ** 2));
    for (let i = 0; i < 3; i++) {
      const part = parts[i];
      const x = i === 0 ? 0 : i === 1 ? 0.311 : -0.311;
      const ox = 0,
        oy = 3.49 + (i ? dy : 0),
        oz = i ? elbow : z;
      v.set(x, dy, i ? z - elbow : elbow - z);
      const len = v.length();
      q.setFromUnitVectors(axis, v.normalize());
      const srcP = part.pos,
        srcN = part.norm;
      for (let j = 0; j < part.count; j++) {
        const k = j * 3,
          d = (part.offset + j) * 3;
        p.set(srcP[k], srcP[k + 1] * len, srcP[k + 2]).applyQuaternion(q);
        pos[d] = p.x + ox;
        pos[d + 1] = p.y + oy;
        pos[d + 2] = p.z + oz;
        p.set(srcN[k], srcN[k + 1], srcN[k + 2]).applyQuaternion(q);
        norm[d] = p.x;
        norm[d + 1] = p.y;
        norm[d + 2] = p.z;
      }
    }
    // The head follows the wire, and the foot stands on the roof.
    for (const [i, y] of [[3, height], [4, 3.506]]) {
      const part = parts.at(i);
      if (!part) continue;
      for (let j = 0; j < part.count; j++) {
        const k = j * 3,
          d = (part.offset + j) * 3;
        pos[d] = part.pos[k];
        pos[d + 1] = part.pos[k + 1] + y;
        pos[d + 2] = part.pos[k + 2] + z;
      }
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    geo.computeBoundingSphere();
  };
}
