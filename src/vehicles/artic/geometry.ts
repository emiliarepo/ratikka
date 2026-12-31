import { initialLevel } from '../../render/levels.js';
import { panelSteps, spend } from '../../render/panels.js';
import { complete, type Work } from '../../core/works.js';
import * as THREE from 'three';
import type { AtlasRegion, Materials } from './finishes.js';
import { PANE, WINDSCREEN } from '../saloon/glass.js';
import { PANEL, PANELS } from './polish.js';

export type Batch = ReturnType<typeof batch>;
export type Finish = keyof Materials | 'windscreen';
type Sample = (column: number, row: number) => [x: number, y: number, z: number, shade?: number];
type Surface = 0 | 1 | 2 | 3 | 4 | 5 | typeof PANE | typeof WINDSCREEN;
interface Buffer {
  p: number[];
  c: number[];
  i: number[];
  /** Triangles that are drawn after all the others. */
  last: number[];
  uv: number[];
  /** Points that know their normal, and that normal or its opposite. */
  bent: [at: number, normal: THREE.Vector3Tuple][];
  color: THREE.Color;
  hasLivery: boolean;
}

const Y = new THREE.Vector3(0, 1, 0);
const vertex = new THREE.Vector3(),
  start = new THREE.Vector3();
const rotation = new THREE.Quaternion(),
  matrix = new THREE.Matrix4();
const cube = new THREE.BoxGeometry();
const cylinders = new Map<number, THREE.CylinderGeometry>(),
  colors = new Map<number, THREE.Color>();

function rgb(hex: number) {
  let color = colors.get(hex);
  if (!color) {
    color = new THREE.Color(hex);
    colors.set(hex, color);
  }
  return color;
}

/** Counts the points of a part that moves by itself from the middle of the body, `x`, `y` and `z` away, and leaves the part where it is. The paint takes
 * the height over the street from them: slush and salt covered a wiper whose points were counted from its own middle. */
export function fromBody(part: THREE.Object3D, x: number, y: number, z: number) {
  for (const mesh of part.children) if (mesh instanceof THREE.Mesh) {
    mesh.geometry.translate(x, y, z);
    mesh.position.set(-x, -y, -z);
  }
}
// Accumulate indexed triangles by finish, so a whole saloon costs one opaque draw.
export function batch(parent: THREE.Group, finishes: Partial<Record<Finish, THREE.Material>>) {
  const panels: number[] = [];
  const buffers = new Map<Finish, Buffer>();
  const surface: number[] = [];
  // Paint shader codes: 0 standard, 1 livery, 2 upholstery, 3 moulded plastic, 4 metal, 5 lining, 6 saloon glass, 7 cab glass.
  let finishId: Surface = 0,
    pane: Surface = 0,
    sheet = 0;
  function buffer(color: number, type: Finish) {
    const plain = finishes.glass === finishes.paint;
    pane = plain ? (type === 'windscreen' ? WINDSCREEN : type === 'glass' ? PANE : 0) : 0;
    if (type === 'windscreen') type = 'glass';
    if (plain && (type === 'glass' || type === 'glow')) type = 'paint';
    let b = buffers.get(type);
    if (!b) {
      b = { p: [], c: [], i: [], last: [], uv: [], bent: [], color: rgb(color), hasLivery: false };
      buffers.set(type, b);
    } else b.color = rgb(color);
    return b;
  }
  function point(b: Buffer, x: number, y: number, z: number, u = 0, v = 0, shade = 1) {
    b.p.push(x, y, z);
    const ao = shade * (b === buffers.get('paint') ? Math.min(1, 0.46 + Math.max(0, y - 0.12) * 0.97) : 1);
    b.c.push(b.color.r * ao, b.color.g * ao, b.color.b * ao);
    if (b === buffers.get('print') || b === buffers.get('chart')) b.uv.push(u, v);
    if (b === buffers.get('paint')) surface.push((pane || (b.hasLivery ? 1 : finishId)) + sheet);
  }
  function solid(g: THREE.BufferGeometry, color: number, type: Finish) {
    if (!g.index) throw Error('Tram solids require indexed geometry');
    const b = buffer(color, type),
      offset = b.p.length / 3;
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      vertex.fromBufferAttribute(pos, k).applyMatrix4(matrix);
      point(b, vertex.x, vertex.y, vertex.z);
    }
    for (const i of g.index.array) b.i.push(offset + i);
    return b.i.length;
  }
  function box(
    color: number, x: number, y: number, z: number, w: number, h: number, d: number,
    type: Finish = 'paint', pitch = 0,
  ) {
    matrix
      .makeRotationX(pitch)
      .scale(vertex.set(w, h, d))
      .setPosition(x, y, z);
    const end = solid(cube, color, type);
    if (type === 'paint' && (surface.at(-1) ?? 0) % PANEL !== 1) {
      for (let j = end - 36; j < end; j += 6) panels.push(j);
    }
  }
  function rod(color: number, a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, r: number, type: Finish = 'paint', n = 8) {
    let cylinder = cylinders.get(n);
    if (!cylinder) {
      cylinder = new THREE.CylinderGeometry(1, 1, 1, n);
      cylinders.set(n, cylinder);
    }
    start.fromArray(a);
    vertex.fromArray(b).sub(start);
    const length = vertex.length();
    rotation.setFromUnitVectors(Y, vertex.normalize());
    start.addScaledVector(vertex, length / 2);
    matrix.compose(start, rotation, vertex.set(r, length, r));
    solid(cylinder, color, type);
  }
  function strip(
    color: number, lower: THREE.Vector3Tuple[], upper: THREE.Vector3Tuple[],
    type: Finish = 'paint', uv: AtlasRegion = [0, 0, 1, 1], shade = 1,
  ) {
    const b = buffer(color, type),
      base = b.p.length / 3,
      // The windscreen shows the driver, so the partition behind them goes before it.
      order = type === 'windscreen' && !pane ? b.last : b.i;
    for (let i = 0; i < lower.length; i++) {
      const u = THREE.MathUtils.lerp(uv[0], uv[2], i / (lower.length - 1));
      point(b, ...lower[i], u, uv[1], shade);
      point(b, ...upper[i], u, uv[3], shade);
      const j = base + 2 * i;
      if (i) order.push(j - 2, j, j - 1, j - 1, j, j + 1);
    }
  }
  // Shared grid vertices give rounded forms continuous normals within the paint batch. A ring of a `loop` that closes to a line
  // shares them across that line too, or a hard edge would run down the middle of a cushion. Where long and short triangles meet
  // on a curve, their mean is off and shows as a fold: `bend` gives the normal of the curve itself.
  function grid(
    color: number, columns: number, rows: number, sample: Sample, loop = false,
    bend?: (column: number, row: number) => THREE.Vector3Tuple | undefined,
  ) {
    const b = buffer(color, 'paint');
    let below: number[] = [];
    for (let j = 0; j < rows; j++) {
      const met = new Map<string, number>(), row: number[] = [];
      for (let i = 0; i < columns; i++) {
        const [x, y, z, shade] = sample(i, j), spot = loop ? [x, y, z].map(v => Math.round(v * 1e5)).join() : String(i);
        let at = met.get(spot);
        if (at === undefined) {
          met.set(spot, (at = b.p.length / 3));
          point(b, x, y, z, 0, 0, shade);
          const normal = bend?.(i, j);
          if (normal) b.bent.push([at, normal]);
        }
        row.push(at);
      }
      if (j) for (let i = loop ? 0 : 1; i < columns; i++) {
        const last = (i || columns) - 1;
        b.i.push(below[last], below[i], row[last], row[last], below[i], row[i]);
      }
      below = row;
    }
  }
  function finish() {
    complete(finishing());
  }
  /** The same meshes, made in steps. */
  function* finishing(): Work {
    for (const [type, b] of buffers) {
      yield;
      const material = finishes[type];
      if (!material) throw Error('Missing tram finish ' + type);
      let g = type === 'paint' ? yield* panelSteps({ ...b, surface }, panels, material) : undefined;
      if (!g) {
        g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
        if (type === 'paint') g.setAttribute('surfaceId', new THREE.Uint8BufferAttribute(surface, 1));
        if (b.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
        g.setIndex(b.last.length ? [...b.i, ...b.last] : b.i);
      }
      yield;
      g.computeVertexNormals();
      const { normal } = g.attributes;
      for (const [at, bent] of b.bent) {
        const way = vertex.fromBufferAttribute(normal, at).dot(start.fromArray(bent).normalize()) < 0 ? -1 : 1;
        normal.setXYZ(at, way * start.x, way * start.y, way * start.z);
      }
      const mesh = new THREE.Mesh(g, material);
      mesh.name = type;
      // The opaque cab and body hide much of the street. Write their
      // depth before the building shells at -1. Glass keeps its own pass.
      if (type === 'paint') mesh.renderOrder = -2;
      mesh.castShadow = mesh.receiveShadow = type === 'paint';
      parent.add(mesh);
    }
    buffers.clear();
    spend(surface, panels);
  }
  return {
    box,
    rod,
    strip,
    grid,
    finish,
    finishing,
    surface(id: Surface) {
      finishId = id;
    },
    /** What follows belongs to the sheet with this number, which hangs a little askew. 0 ends that. */
    sheet(number: number) {
      sheet = number && PANEL * (1 + number % PANELS);
    },
    livery(active: boolean) {
      buffer(0, 'paint').hasLivery = active;
    },
  };
}

/** Recessed door control. The press face and its opposed arrows travel with the leaf. */
export function doorButton(b: Batch, side: number, x: number, y: number, z: number, low: boolean) {
  const count = low || initialLevel.compact ? 10 : 24;
  const point = (r: number, depth: number, i: number): THREE.Vector3Tuple => {
    const a = ((i + 0.5) * 2 * Math.PI) / count;
    return [side * (x + depth), y + r * Math.cos(a), z + side * r * Math.sin(a)];
  };
  const ring = (r: number, depth: number) => Array.from({ length: count + 1 }, (_, i) => point(r, depth, i % count));
  const lip = ring(0.074, 0.018);
  b.strip(0x101b20, ring(0.084, 0), lip);
  b.strip(0xf6c346, lip, ring(0.051, 0.014));
  const half = (r: number, depth: number, side: number) =>
    Array.from({ length: count / 2 }, (_, i) => point(r, depth, side > 0 ? i : count - 1 - i));
  b.strip(0x142126, half(0.084, 0, -1), half(0.084, 0, 1));
  b.strip(0x70ed9d, half(0.051, 0.014, 1), half(0.051, 0.014, -1), low ? 'paint' : 'glow');
  for (const t of [-1, 1]) {
    const arrow = (u: number): THREE.Vector3Tuple[] => [-1, 0, 1].map((v) =>
      [side * (x + 0.017), y + v * 0.022, z + t * (u + (1 - Math.abs(v)) * 0.018)]);
    b.strip(0x092e28, arrow(t === side ? 0.008 : 0.02), arrow(t === side ? 0.02 : 0.008));
  }
}

/** From the underside up to the rubbed metal nose and back over the yellow edge. */
export function threshold(b: Batch, side: number, x: number, y: number, z: number, width: number, back: number) {
  const edge = (u: number, v: number): THREE.Vector3Tuple[] => [
    [side * u, v, z + side * width / 2], [side * u, v, z - side * width / 2],
  ];
  const base = edge(x - 0.014, y - 0.08), groove = edge(x - 0.014, y - 0.054);
  const nose = edge(x, y - 0.042), lip = edge(x, y - 0.029), top = edge(x - 0.01, y);
  b.strip(0x212c32, edge(back, y - 0.08), base);
  b.strip(0x18272c, base, groove);
  b.strip(0x637177, groove, nose);
  b.strip(0xe4e6df, nose, lip);
  b.strip(0xffbf22, lip, top);
  b.strip(0xffda58, top, edge(back, y));
}

/** A rubber lip rolls from the square body opening into the inset glass.
 * The two strips share the paint batch, including on moving door leaves. */
export function gasket(
  strip: Batch['strip'], side: number, x: number, z: number, width: number, bottom: number, top: number, depth: number, simple = false,
) {
  if (width < 0.24 || top - bottom < 0.24) return;
  // A passenger looks at these corners from half a metre.
  const turns = simple || initialLevel.compact ? 2 : 8, each = turns + 1;
  const ring = (inset: number, radius: number, out: number): THREE.Vector3Tuple[] =>
    Array.from({ length: 4 * each + 1 }, (_, j) => {
      const corner = Math.floor(j / each) % 4, a = ((corner + (j % each) / turns) * Math.PI) / 2;
      const along = (corner % 3 ? -1 : 1) * (width / 2 - inset - radius) + radius * Math.cos(a);
      const y = (corner < 2 ? top - radius - inset : bottom + radius + inset) + radius * Math.sin(a);
      return [side * (x + out), y, z - side * along];
    });
  // Passing stock shares one curved return with the detailed rubber lip.
  // Leave the opening clear, even on the narrow panes of the double doors.
  if (simple) {
    strip(0x101c24, ring(0, 0.003, depth), ring(0.047, 0.064, 0.001));
    return;
  }
  const shoulder = ring(0.012, 0.076, depth);
  strip(0x46525b, ring(0, 0.002, depth * 0.63), shoulder);
  strip(0x0d141b, shoulder, ring(0.046, 0.061, 0.001));
}
