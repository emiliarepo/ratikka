import type { valmetSpec } from './spec.js';
import type { CarSection } from '../artic/index.js';
import type { Materials as TramMaterials } from '../artic/finishes.js';
import * as T from 'three';
import { batch, threshold, type Batch } from '../artic/geometry.js';
import type { Opening } from '../saloon/sunlight.js';
import { follows } from '../saloon/daylit.js';
import { modelled } from '../../render/models.js';
import { drawMarks, marksOn } from '../marks.js';
import { loosen, quiver } from '../shiver.js';

export type { CarSection };
export type Materials = TramMaterials & {
  rubber: T.MeshLambertMaterial;
  instruments?: T.MeshBasicMaterial;
  spill?: T.MeshBasicMaterial;
};
export type Move = (fraction: number) => void;
type Door = typeof valmetSpec.doors[number];
type Point = (u: number, y: number) => T.Vector3Tuple;

export const green = 0x007245,
  yellow = 0xffd264,
  seal = 0x192528,
  steel = 0xa9b6b8,
  dark = 0x364146,
  lining = 0xd2d8d2,
  glass = 0x395661;
/** Forty years of sun have turned the rubber of the doors and windows grey. In a joint it is still black. */
const aged = 0x4d5557, hollow = 0x070c0e;
/** The laminate inside, which is a light grey on Ultra. */
export const lined = () => follows() ? 0x92938a : lining;

// Tile one opening with a painted surround and radiused rubber gasket.
// u runs to the viewer's right when looking at the exterior.
export function pane(
  b: Batch, point: Point, width: number, bottom: number, top: number, low: boolean,
  margin = 0.05, r = 0.105, paint = yellow, glazing: 'glass' | 'windscreen' | undefined = 'glass',
) {
  const w = width / 2;
  const contour = (inset: number, radius: number) => {
    const row: T.Vector3Tuple[] = [];
    for (const [x, y, a] of [
      [1, 1, 0],
      [-1, 1, 1],
      [-1, -1, 2],
      [1, -1, 3],
    ]) {
      const n = low ? 1 : 4;
      for (let j = 0; j <= n; j++) {
        const angle = ((a + j / n) * Math.PI) / 2;
        row.push(
          point(
            x * (w - inset - radius) + radius * Math.cos(angle),
            (y > 0 ? top - inset - radius : bottom + inset + radius) + radius * Math.sin(angle),
          ),
        );
      }
    }
    row.push(row[0]);
    return row;
  };
  const lip = contour(margin, r),
    inner = contour(margin + 0.028, Math.max(0.01, r - 0.024));
  b.strip(paint, contour(0, 0), lip);
  if (low || !modelled()) b.strip(seal, lip, inner);
  else {
    const groove = contour(margin + 0.018, Math.max(0.01, r - 0.015));
    b.strip(aged, lip, groove);
    b.strip(hollow, groove, inner);
  }
  if (!glazing) return inner;
  const mid = point(0, (bottom + top) / 2);
  b.strip(
    glass,
    inner,
    inner.map(() => mid),
    glazing,
  );
  return inner;
}

export function doors(
  section: CarSection, d: Door, b: Batch, materials: Materials, low: boolean, moves?: Move[],
) {
  const { z, width, sill, kind } = d,
    plug = kind === 'plug',
    h = plug ? 2.54 : 2.67;
  const jambWidth = 0.025, jambCentre = 0.009, solid = !low && modelled(), rubber = solid ? aged : seal;
  const n = plug ? 2 : 4,
    w = width / n;
  b.box(yellow, 1.119, (h + 3.03) / 2, z, 0.06, 3.03 - h, width);
  if (!low && follows()) {
    b.surface(5);
    b.box(lined(), 1.08, (h + 3.03) / 2, z, 0.016, 3.03 - h, width);
    b.surface(0);
  }
  for (const t of [-1, 1]) {
    b.box(rubber, 1.123, (h + sill) / 2, z + t * (width / 2 + jambCentre), 0.064, h - sill, jambWidth);
    if (!low && Math.abs(z + (t * width) / 2) < 4) {
      b.box(steel, 1.151, 1.29, z + t * (width / 2 + 0.115), 0.025, 0.18, 0.15);
      b.rod(
        0xe63026,
        [1.16, 1.29, z + t * (width / 2 + 0.115)],
        [1.187, 1.29, z + t * (width / 2 + 0.115)],
        0.057,
      );
      if (solid) {
        const from = z + t * (width / 2 + 0.025), near: [number, number] = t > 0 ? [from, from + 0.26] : [from - 0.26, from];
        drawMarks(b, marksOn([{ z: near, y: [0.72, 1.24], count: 16, long: 0.18, half: 0.004, strong: 0.9, lean: 0.25 }], Math.round((from + 20) * 100)), 1.1511, green, 2, [1, 2]);
      }
    }
    for (let i = 0; i < n / 2; i++) {
      const centre = z + t * (width / 2 - w * (i + 0.5));
      const g = low || !moves ? null : new T.Group(),
        leaf = g ? batch(g, materials) : b;
      const x = g ? 0 : 1.146,
        p = g ? 0 : centre;
      const base = plug ? 0.57 : 1.02;
      leaf.box(green, x - 0.018, (base + sill) / 2, p, 0.033, base - sill, w - 0.011);
      const inset = i === 0 ? jambWidth / 2 - jambCentre : 0;
      const sealWidth = 0.018 - inset;
      leaf.box(rubber, x, (h + sill) / 2, p + t * (w / 2 - inset - sealWidth / 2), 0.023, h - sill, sealWidth);
      if (!plug && i === 1 && solid) {
        // Two soft lips meet here, with a dark gap between them.
        leaf.box(rubber, x, (h + sill) / 2, p - t * (w / 2 - 0.0195), 0.02, h - sill, 0.025);
        leaf.box(hollow, x - 0.004, (h + sill) / 2, p - t * (w / 2 - 0.0035), 0.012, h - sill, 0.007);
      } else if (!plug && i === 1) leaf.box(seal, x, (h + sill) / 2, p - t * (w / 2 - 0.016), 0.02, h - sill, 0.032);
      pane(leaf, (u, y) => [x, y, p - u], w, base, h, low, 0.049, 0.062);
      if (solid) {
        const wide: [number, number] = [p - w / 2 + 0.034, p + w / 2 - 0.034], seed = Math.round((centre + 20) * 100);
        // Shoes and prams reach the foot of a leaf, and hands push at its yellow frame.
        drawMarks(leaf, marksOn([
          { z: wide, y: [sill + 0.01, sill + 0.3], count: 15, long: 0.2, half: 0.0048, strong: 1, lean: 0.35 },
          { z: wide, y: [sill + 0.25, base - 0.02], count: 8, long: 0.16, half: 0.0038, strong: 0.7, lean: 0.3 },
        ], seed), x - 0.0004, green, 2, [sill, base]);
        for (const way of [-1, 1]) {
          const from = p + way * (w / 2 - 0.036);
          drawMarks(leaf, marksOn([{ z: [from - 0.012, from + 0.012], y: [base + 0.08, 1.9], count: 6, long: 0.14, half: 0.0036, strong: 0.85, up: true, lean: 0.1 }],
            seed + way), x + 0.0009, yellow, 0.35, [1, 2]);
        }
      }
      if (!g) continue;
      if (!plug && i === 0 && modelled()) {
        // The hinge between two leaves: a rubber lip, and on it a narrow rail of brushed metal that forty years have dulled.
        const at = (-t * w) / 2, middle = (h + sill) / 2, long = h - sill - 0.05;
        leaf.box(aged, 0.008, middle, at, 0.03, long, 0.036);
        leaf.box(0x59636a, 0.0245, middle, at, 0.005, long - 0.02, 0.016);
        leaf.box(0x8d979a, 0.0275, middle, at - 0.0035, 0.003, long - 0.02, 0.004);
      } else if (!plug && i === 0)
        leaf.rod(steel, [0.016, sill + 0.04, (-t * w) / 2], [0.016, h - 0.03, (-t * w) / 2], 0.013);
      if (plug) leaf.box(seal, 0, 2.28, 0, 0.028, 0.034, w);
      leaf.finish();
      section.group.add(g);
      g.name = plug ? 'Sliding leaf' : 'Folding leaf';
      moves?.push((f) => {
        if (plug)
          g.position.set(
            1.146 + 0.098 * Math.min(1, f * 6),
            0,
            centre + t * w * Math.max(0, (f - 0.16) / 0.84),
          );
        else {
          const a = f * 1.445;
          g.rotation.y = (i === 0 ? 1 : -1) * t * a;
          g.position.set(1.146 - w * 0.5 * Math.sin(a), 0, z + t * (width / 2 - w * (i + 0.5) * Math.cos(a)));
        }
      });
    }
  }
  threshold(b, 1, 1.16, sill + 0.003, z, width - (plug ? 0 : 0.027), 1.081);
}

export function wall(
  b: Batch, section: CarSection, index: number, side: number, start: number, end: number,
  entries: readonly (Door | number)[], materials: Materials, low: boolean, moves?: Move[], lights: Opening[] = [],
) {
  const mid = index === 1;
  let a = start;
  for (const entry of entries) {
    if (typeof entry === 'object') {
      doors(section, entry, b, materials, low, moves);
      const n = entry.kind === 'plug' ? 2 : 4, w = entry.width / n;
      for (let i = 0; i < n; i++) {
        const left = entry.z - entry.width / 2 + i * w;
        lights.push({ side, left: left + 0.077, right: left + w - 0.077, base: n === 2 ? 0.647 : 1.097, top: n === 2 ? 2.463 : 2.593 });
      }
      a = entry.z + entry.width / 2;
      continue;
    }
    const z = (a + entry) / 2,
      d = entry - a;
    const deep = mid && Math.abs(z) < 1.86;
    const sill = deep ? 1.29 : 1.76;
    const base = mid && Math.abs(z) < 1.86 ? 0.27 : Math.abs(z) > 3.92 ? 0.61 : 0.535;
    const x = 1.15 * side;
    const worn = !low && modelled();
    if (worn) b.sheet(1 + ((index * 17 + (side > 0 ? 5 : 0) + Math.round((z + 9) * 7)) % 23));
    b.box(green, 1.118 * side, (sill + base) / 2, z, 0.064, sill - base, d);
    if (worn) {
      b.sheet(0);
      // The gap to the next sheet, and the screws that hold this one beside it and along its foot.
      if (a !== start) b.box(0x04190f, side * 1.1478, (sill + base) / 2, a, 0.006, sill - base - 0.02, 0.0045);
      const screw = (y: number, p: number) => b.rod(0x0b4a30, [side * 1.1495, y, p], [side * 1.1522, y, p], 0.0055, 'paint', 6);
      for (const p of [a + 0.03, entry - 0.03]) for (let y = base + 0.16; y < sill - 0.05; y += 0.24) screw(y, p);
      for (let p = a + 0.27; p < entry - 0.2; p += 0.24) screw(base + 0.085, p);
    }
    const lift = (p: number) =>
      deep && Math.abs(z) > 1 ? (0.47 * (Math.abs(p) - Math.min(Math.abs(a), Math.abs(entry)))) / d : 0;
    const point: Point = (u, y) => {
      const p = z - side * u;
      return [x, y + (lift(p) * (3.015 - y)) / (3.015 - sill), p];
    };
    if (deep && Math.abs(z) > 1) {
      const ps = [a, entry];
      b.strip(
        green,
        ps.map((p) => [x, sill, p]),
        ps.map((p) => [x, sill + lift(p), p]),
      );
    }
    pane(b, point, d, sill, 3.015, low, 0.052, 0.118);
    lights.push({ side, left: a + 0.08, right: entry - 0.08, base: sill + 0.08, top: 2.935 });
    if (!low) {
      b.surface(5);
      if (follows()) {
        // From inside, the panel around a window and the rubber that runs back to its glass.
        const near: Point = (u, y) => { const [, h, p] = point(u, y); return [side * 1.098, h, p]; };
        const edge = pane(b, near, d, sill, 3.015, low, 0.052, 0.118, 0x85877f, undefined);
        b.strip(seal, edge, edge.map(([, h, p]): T.Vector3Tuple => [side * 1.149, h, p]));
      }
      b.box(lined(), side * 1.076, (sill + 0.91) / 2, z, 0.028, sill - 0.91, d);
      b.surface(follows() ? 3 : 0);
      b.box(dark, side * 1.072, sill + 0.017, z, 0.081, 0.042, d);
      if (deep) b.rod(dark, [1.077 * side, 1.72, a], [1.077 * side, 1.72, entry], 0.021);
      b.surface(0);
      if (!deep && d > 1.3 && Math.abs(z) > 0.8 && !(index === 0 && z < -1)) {
        b.box(steel, side * 1.151, 2.767, z, 0.018, 0.036, d - 0.146);
        b.box(seal, side * 1.154, 2.812, z, 0.023, 0.039, 0.127);
      }
      b.box(0x075737, 1.152 * side, base + 0.048, z, 0.008, 0.015, d);
      if (d < 1) {
        b.box(dark, 1.157 * side, 1.62, z, 0.016, 0.089, 0.115);
        b.box(0xff9229, 1.168 * side, 1.62, z, 0.018, 0.06, 0.076, 'glow');
      }
    }
    a = entry;
  }
  const len = end - start,
    centre = (start + end) / 2;
  b.box(yellow, side * 1.112, 3.1085, centre, 0.076, 0.187, len);
  b.box(0xd69e3b, side * 1.151, 3.025, centre, 0.027, 0.027, len);
  if (!low) {
    b.box(lined(), side * 1.06, 3.014, centre, 0.105, 0.099, len);
    b.box(steel, side * 1.149, 3.18, centre, 0.014, 0.013, len);
  }
}

// Keep folding and plug leaves in two draws per section, including glazing.
// Only rewrite the small dynamic vertex ranges while a door is moving.
export function combineLeaves(section: CarSection, materials: Materials, moves: Move[]): Move {
  const leaves = section.group.children.filter((o) => o.name.endsWith('leaf'));
  const writers: (() => void)[] = [], leavesOf: T.Mesh[] = [];
  for (const name of ['paint', 'glass'] satisfies (keyof Materials)[]) {
    const geo = new T.BufferGeometry(),
      indices: number[] = [];
    const parts = leaves.map((g): T.BufferGeometry => {
      const mesh = g.getObjectByName(name);
      if (!(mesh instanceof T.Mesh) || !(mesh.geometry instanceof T.BufferGeometry))
        throw Error('Missing door mesh for ' + name);
      return mesh.geometry;
    });
    const count = parts.reduce((sum, p) => sum + p.attributes.position.count, 0);
    for (const key of ['position', 'normal', 'color', 'surfaceId']) {
      const source = parts[0].attributes[key];
      if (!source) continue;
      const ArrayType = source.array instanceof Uint8Array ? Uint8Array : Float32Array;
      const attr = new T.BufferAttribute(new ArrayType(count * source.itemSize), source.itemSize);
      if (key === 'position' || key === 'normal') attr.setUsage(T.DynamicDrawUsage);
      geo.setAttribute(key, attr);
    }
    let base = 0;
    for (const p of parts) {
      if (!p.index) throw Error('Expected indexed door geometry');
      for (const index of p.index.array) indices.push(index + base);
      for (const key of ['color', 'surfaceId']) {
        const attr = geo.attributes[key];
        if (attr) attr.array.set(p.attributes[key].array, base * attr.itemSize);
      }
      base += p.attributes.position.count;
    }
    geo.setIndex(indices);
    const mesh = new T.Mesh(geo, materials[name]);
    mesh.name = name;
    mesh.userData.door = true;
    leavesOf.push(loosen(mesh, 'door'));
    mesh.castShadow = mesh.receiveShadow = name === 'paint';
    mesh.frustumCulled = false;
    section.group.add(mesh);
    const { position, normal } = geo.attributes,
      v = new T.Vector3();
    writers.push(() => {
      let k = 0;
      for (let i = 0; i < parts.length; i++) {
        const g = leaves[i],
          src = parts[i].attributes;
        for (let j = 0; j < src.position.count; j++, k++) {
          v.fromBufferAttribute(src.position, j).applyQuaternion(g.quaternion).add(g.position);
          position.setXYZ(k, v.x, v.y, v.z);
          v.fromBufferAttribute(src.normal, j).applyQuaternion(g.quaternion);
          normal.setXYZ(k, v.x, v.y, v.z);
        }
      }
      position.needsUpdate = normal.needsUpdate = true;
    });
  }
  for (const g of leaves) g.removeFromParent();
  let last: number | undefined;
  return (f) => {
    // Paint and glass are one door.
    for (const mesh of leavesOf) mesh.position.x = quiver(leavesOf[0]);
    if (last === f) return;
    for (const move of moves) move(f);
    for (const write of writers) write();
    last = f;
  };
}
