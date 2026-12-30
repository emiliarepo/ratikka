import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, cameraWorldMatrix, fwidth, normalFlat, varying, vec3, vec4 } from 'three/tsl';
import { modelled } from '../../render/models.js';
import { steady } from '../../render/gpu/nodes.js';
import { initialLevel } from '../../render/levels.js';
import { hubs } from '../../render/optics/cinema.js';
import { tones, windowSun } from '../../render/rainlight/shaders.js';
import { Rounds, needsWipers } from '../../core/rounds.js';
import type { Nose } from '../desk/console.js';
import { CLEAR } from '../saloon/glass.js';
import { follows } from '../saloon/daylit.js';
import { cabWall } from './fittings.js';
import type { VehicleState } from './index.js';
import { sign, type AtlasRegion } from './finishes.js';
import type { Batch, Finish } from './geometry.js';

type Profile = number | ((t: number) => number);

const dark = 0x101923,
  rubber = 0x080f16,
  steel = 0x8996a3,
  silver = 0xd4dfe2;
const sides = [-1, 1];
/** So much brighter is a sign that shines out through a pane. */
export const BEHIND = 2.2;

// Shallow bowed face with a tight return to the straight side at the door.
// Keep the pillar on a constant station as the screen leans aft.
function face(t: number, y: number, out = 0): THREE.Vector3Tuple {
  const u = Math.abs(t),
    across = Math.min(1, u / 0.65),
    turn = Math.max(0, (u - 0.65) / 0.35);
  const rake = Math.max(0, Math.min(y, 3.015) - 0.97) * 0.345 + Math.max(0, y - 3.015) * 0.84;
  const inset = Math.max(0, 0.52 - y) * 0.185 + Math.max(0, y - 3.015) * 0.16;
  const width = 1.207 - inset;
  const shoulder = width - 0.145;
  const x = shoulder * across + 0.145 * turn * (2 - turn);
  const z = rake + 0.221 * across ** 2;
  const depth = z + (1.84 - z) * turn * (0.12 + 0.88 * turn);
  return [Math.sign(t) * (x + out * u), y, depth - out * (1 - turn)];
}
export const x54Nose: Nose = { at: face, panes: [0.65, 0.714, 0.991], foot: 1.345, side: 1.19, top: 2.57, floor: 0.46 };

/** The round lamps of the front, from the middle outwards: how far across the face, and their radius. */
const lamps = [[0.432, 0.047], [0.506, 0.055], [0.598, 0.05]] as const;
/** Where a model of a lamp goes, which looks towards negative Z and is 10 cm in radius, so far out of the face. */
export const lampPlaces = (tip: number, recess: number) => sides.flatMap((s) => lamps.map(([t, r]) => {
  const [x, y, z] = face(t * s, 0.844 + 0.025 * t, recess);
  return new THREE.Matrix4().makeRotationY(-s * Math.atan(0.64 * t)).scale(new THREE.Vector3(1, 1, 1).multiplyScalar(r * 10))
    .setPosition(x, y, tip + z);
}));

/** `inside` takes what still shows when a model stands in for the skin of the cab. */
export function cab(b: Batch, tip: number, white: number, low: boolean, rear: boolean, classic: boolean, inside = b) {
  const { strip, box, rod } = b;
  const lamp = rear ? 'tail' : 'head';
  const n = low ? 12 : 40;
  const point = (t: number, y: number, out = 0): THREE.Vector3Tuple => {
    const [x, h, z] = face(t, y, out);
    return [x, h, tip + z];
  };
  function panel(
    color: number, lo: Profile, hi: Profile, a = -1, z = 1, type: Finish = 'paint',
    out: Profile = 0, upperOut: Profile = out, uv?: AtlasRegion, to = b, shade = 1,
  ) {
    const count = Math.max(2, Math.ceil(n * Math.abs(z - a)));
    const row = (h: Profile, offset: Profile) =>
      Array.from({ length: count + 1 }, (_, i) => {
        const t = a + ((z - a) * i) / count;
        return point(
          t,
          typeof h === 'function' ? h(Math.abs(t)) : h,
          typeof offset === 'function' ? offset(Math.abs(t)) : offset,
        );
      });
    const lower = row(lo, out),
      upper = row(hi, upperOut);
    if (type === 'windscreen' && z > a) {
      lower.reverse();
      upper.reverse();
    }
    to.strip(color, lower, upper, type, uv, shade);
  }
  function cap(y: number, color: number, b = inside, into = 0) {
    const rim = Array.from({ length: n * 2 + 1 }, (_, i) => point(i / n - 1, y, into));
    b.strip(
      color,
      rim,
      rim.map(() => [0, y, tip + 1.84]),
    );
  }
  cap(2.62, dark, b);
  cap(0.17, rubber, b);
  cap(0.46, 0x3c4650, b);
  // The model is a little narrower.
  if (inside !== b) for (const [y, color] of [[2.62, dark], [0.46, 0x3c4650]]) cap(y, color, inside, -0.08);
  // Raised equipment cover sits inboard of the white roof shoulder.
  function cover(y: number, scale: number, retreat: number): THREE.Vector3Tuple[] {
    return Array.from({ length: 2 * n + 1 }, (_, i) => {
      const [x, , z] = point(i / n - 1, 3.305);
      return [x * scale, y, z + retreat * (tip + 1.84 - z)];
    });
  }
  const rim = cover(3.305, 1, 0),
    base = cover(3.32, 0.83, 0.22),
    top = cover(3.455, 0.78, 0.39);
  strip(0xb7c4cc, rim, base);
  strip(0x596777, base, top);
  strip(
    steel,
    top,
    top.map(() => [0, 3.455, tip + 1.84]),
  );
  const smooth = (v: number) => {
    const f = Math.max(0, Math.min(1, v));
    return f * f * (3 - 2 * f);
  };
  const lip = (t: number) => 0.228 + 0.174 * smooth((t - 0.38) / 0.18);
  const brow = (t: number) => 0.834 + 0.078 * smooth((t - 0.282) / 0.135) + 0.023 * t;
  const sill = (t: number) => 0.746 + 0.034 * t;
  panel(rubber, 0.15, 0.19);
  const crease = (t: number) => lip(t) + 0.019;
  panel(0x384554, 0.19, 0.221, -0.56, 0.56);
  panel(0xe0e7e8, 0.221, lip, -0.56, 0.56);
  panel(silver, lip, crease, -0.56, 0.56);
  panel(white, crease, 0.519, -0.56, 0.56);
  panel(rubber, 0.519, 0.543);
  // Bevels return into the recessed lamp band. Keep the recess flush at the seam.
  const recess = (t: number) => -0.024 * (1 - smooth((t - 0.61) / 0.04));
  panel(steel, 0.543, (t) => sill(t) - 0.015, -0.65, 0.65);
  panel(0x546272, (t) => sill(t) - 0.015, sill, -0.65, 0.65, 'paint', 0, recess);
  panel(rubber, sill, brow, -0.65, 0.65, 'paint', recess);
  panel(0xadb8c1, brow, (t) => brow(t) + 0.014, -0.65, 0.65, 'paint', recess, 0);
  panel(white, (t) => brow(t) + 0.014, 0.97, -0.65, 0.65);
  panel(white, 0.97, 1.135, -0.65, 0.65);
  panel(dark, 1.135, 1.345, -0.65, 0.65);
  panel(0x304656, 1.345, 2.57, -0.65, 0.65, 'windscreen');
  panel(dark, 2.57, 3.015, -0.65, 0.65);
  panel(0xffffff, 2.624, 2.942, 0.515, -0.515, 'print', 0.009, 0.009, sign);
  if (inside !== b) {
    // The model has it behind a pane, on a dark board.
    panel(dark, 2.59, 2.98, -0.56, 0.56, 'paint', -0.034, -0.034, undefined, inside);
    panel(0xffffff, 2.624, 2.942, 0.515, -0.515, 'print', -0.026, -0.026, sign, inside, BEHIND);
  }
  const crown = (t: number) => 3.19 - 0.44 * smooth((t - 0.84) / 0.16);
  panel(0x667587, 3.015, 3.19, -0.65, 0.65);
  panel(white, 3.19, 3.305);
  const lampZ = tip + 1.204;
  box(dark, 0, 3.38, lampZ, 0.404, 0.048, 0.036, 'paint', 0.66);
  box(0xfff9df, 0, 3.38, lampZ - 0.019, 0.351, 0.023, 0.024, lamp, 0.66);
  for (const s of sides) {
    panel(white, 0.19, 0.519, s * 0.56, s);
    panel(white, 0.543, 0.97, s * 0.65, s);
    panel(white, 0.97, 1.135, s * 0.65, s);
    panel(dark, 0.19, 0.519, s * 0.648, s * 0.656, 'paint', 0.005);
    panel(dark, 0.543, 0.97, s * 0.647, s * 0.657, 'paint', 0.005);
    panel(dark, 0.97, 1.135, s * 0.647, s * 0.657, 'paint', 0.005);
    panel(white, 1.135, 3.015, s * 0.65, s * 0.714);
    panel(white, 3.015, 3.19, s * 0.65, s * 0.714);
    panel(dark, 1.135, 1.19, s * 0.714, s);
    panel(0x283b49, 1.19, 2.57, s * 0.714, s * 0.991, 'windscreen');
    panel(dark, 1.19, 2.57, s * 0.991, s);
    panel(dark, 2.57, 2.75, s * 0.714, s);
    panel(dark, 2.75, crown, s * 0.714, s);
    panel(white, crown, 3.19, s * 0.84, s);
    const marker = (t: number) => 0.253 + 0.047 * smooth((t - 0.386) / 0.087);
    panel(dark, marker, (t) => marker(t) + 0.061, s * 0.328, s * 0.432, 'paint', 0.008);
    panel(
      0xf17a18,
      (t) => marker(t) + 0.01,
      (t) => marker(t) + 0.049,
      s * 0.338,
      s * 0.421,
      'glow',
      0.014,
    );
    for (const [t, r] of lamps) {
      const lens = (d: number) => {
        const p = point(t * s, 0.844 + 0.025 * t, recess(t));
        p[0] += s * t * 0.64 * d;
        p[2] -= d;
        return p;
      };
      const facets = low ? 8 : 16;
      rod(0x344452, lens(-0.004), lens(0.012), r, 'paint', facets);
      rod(steel, lens(0.011), lens(0.015), r * 0.84, 'paint', facets);
      rod(rubber, lens(0.014), lens(0.019), r * 0.72, 'paint', facets);
      rod(0xffffff, lens(0.018), lens(0.022), r * 0.49, lamp, facets);
    }
    if (!low) {
      panel(0x8a99a6, 0.462, 0.51, s * 0.834, s * 0.925, 'paint', 0.006);
      for (const u of [0.85, 0.884]) panel(silver, 0.47, 0.501, s * u, s * (u + 0.025), 'paint', 0.012);
      panel(0xb2c0c6, 0.885, 1.034, s * 0.804, s * 0.91, 'paint', 0.006);
      panel(white, 0.893, 1.026, s * 0.807, s * 0.907, 'paint', 0.009);
      panel(steel, 0.981, 0.999, s * 0.853, s * 0.886, 'paint', 0.014);
    }
    rod(dark, [s * 1.17, 2.47, tip + 1.58], [s * 1.293, 2.47, tip + 1.58], 0.044);
    box(dark, s * 1.293, 2.47, tip + 1.58, 0.114, 0.121, 0.207);
    rod(steel, [s * 1.293, 2.47, tip + 1.68], [s * 1.293, 2.47, tip + 1.69], 0.038);
  }
  rod(steel, [0, 1.002, tip], [0, 1.002, tip - 0.012], 0.083, 'paint', 24);
  rod(0x43566a, [0, 1.002, tip - 0.012], [0, 1.002, tip - 0.019], 0.066, 'paint', 24);
  rod(silver, [0, 1.002, tip - 0.019], [0, 1.002, tip - 0.022], 0.047, 'paint', 16);
  rod(dark, [0, 0.455, tip + 0.004], [0, 0.455, tip - 0.01], 0.03);
  // Rubber reveal and the return on the inside of the white A pillars.
  panel(rubber, 1.326, 1.36, -0.65, 0.65, 'paint', -0.016);
  panel(dark, 2.54, 2.59, -0.65, 0.65, 'paint', -0.021);
  for (const s of sides) {
    panel(0x48535a, 1.15, 2.59, s * 0.65, s * 0.715, 'paint', -0.037);
    for (const t of [0.65, 0.714]) rod(rubber, point(s * t, 1.18, -0.04), point(s * t, 2.57, -0.04), 0.025);
    const hub = (hubs() / 0.547) * 0.335;
    rod(dark, point(s * hub, 1.32, 0.015), point(s * hub, 1.32, 0.069), 0.032);
    if (low && !rear) {
      const elbow = point(s * (hub + 0.278), 1.437, 0.029);
      rod(rubber, point(s * hub, 1.32, 0.05), elbow, 0.016, 'paint', 6);
      rod(rubber, point(s * (hub + 0.278), 1.342, 0.029), point(s * (hub + 0.278), 2.188, 0.029), 0.017, 'paint', 6);
    }
  }
  if (low) return;
  const { box: room } = inside;
  if (classic && rear) {
    room(0x394550, 0, 0.761, tip + 1.24, 1.996, 0.759, 0.651);
    room(steel, 0, 1.138, tip + 1.24, 2.01, 0.066, 0.671);
    return;
  }
  room(dark, 0, 0.79, tip + 1.69, 2.246, 1.19, 0.079);
  // On Ultra the pane goes up to the ceiling and is clear, so that the lamps of the saloon show from the street ahead.
  const open = modelled(), lintel = open ? 2.55 : 2.35;
  room(dark, 0, (lintel + 2.63) / 2, tip + 1.69, 2.3, 2.63 - lintel, 0.08);
  for (const x of [-1.12, -0.36, 0.36, 1.12]) room(dark, x, (1.32 + lintel + 0.03) / 2, tip + 1.69, open ? 0.045 : 0.062, lintel + 0.03 - 1.32, 0.08);
  if (open && follows() && !classic) cabWall(inside, tip + 1.745, CLEAR);
  else room(open ? CLEAR : 0x244052, 0, (1.36 + lintel + 0.01) / 2, tip + 1.69, 2.22, lintel + 0.01 - 1.36, 0.012, 'glass');
}

/** Strips of black rubber and steel before the glass, two points a row. A pixel has four samples, too few steps between black and a lamp behind it,
 * so on a computer the edges fade over two pixels. */
export function wiperMesh(positions: THREE.BufferAttribute) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions.setUsage(THREE.DynamicDrawUsage));
  const material = steady(new MeshBasicNodeMaterial({ side: THREE.DoubleSide }));
  // Black rubber takes its light from the street, so it is not grey at night.
  const rubber = tones.horizon.mul(0.02);
  if (initialLevel.compact) material.fragmentNode = vec4(rubber, 1);
  else {
    geometry.setAttribute('edge', new THREE.Float32BufferAttribute(Float32Array.from({ length: positions.count }, (_, i) => (i % 2 ? 1 : -1)), 1));
    const across = varying(attribute<'float'>('edge', 'float'));
    const inside = across.abs().oneMinus().div(fwidth(across).max(1e-4)).mul(0.5).min(1);
    material.fragmentNode = vec4(rubber, inside.oneMinus().pow(2.5).oneMinus());
    material.transparent = true;
    material.forceSinglePass = true;
  }
  return new THREE.Mesh(geometry, material);
}

/** The same as bars with sides, for a tram from a model. */
function barMesh(positions: THREE.BufferAttribute) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions.setUsage(THREE.DynamicDrawUsage));
  const material = steady(new MeshBasicNodeMaterial({ side: THREE.DoubleSide }));
  // The sky lies on their upper sides.
  const up = cameraWorldMatrix.mul(vec4(normalFlat, 0)).y;
  material.colorNode = vec3(tones.horizon).add(vec3(0.5, 0.4, 0.3).mul(windowSun)).mul(0.016).mul(up.max(0).mul(2.6).add(up.mul(0.35)).add(0.75));
  return new THREE.Mesh(geometry, material);
}

// Both pantographs share one dynamic mesh. Evaluate the bowed glass at
// each strip edge so even the long blades stay against the raked surface.
export function wipers(parent: THREE.Group, tip: number) {
  // Bars with sides where somebody stands before them.
  const solid = modelled();
  const positions = new THREE.BufferAttribute(new Float32Array(2 * (solid ? 4 * (2 * 7 + 2 * 3 + 2 * 11) : 2 * (2 * 7 + 4 + 8)) * 3), 3);
  const mesh = solid ? barMesh(positions) : wiperMesh(positions), { geometry } = mesh;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.75, tip + 0.35), 1.6);
  mesh.name = 'Wipers';
  mesh.userData.tip = tip;
  parent.add(mesh);
  const indices: number[] = [];
  const rounds = mesh.userData.rounds = new Rounds();
  let previous: number | undefined;
  function refresh({ weather, time, wipers = needsWipers(weather) }: Pick<VehicleState, 'weather' | 'time' | 'wipers'> = {}) {
    const phase = Math.min(1, rounds.step(wipers, weather === 'snow' ? 2.55 : 1.65, time) / 1.52);
    const angle = 0.245 + 1.275 * (1 - Math.cos(phase * 2 * Math.PI));
    if (angle === previous) return;
    previous = angle;
    const dx = 0.483 * Math.cos(angle),
      dy = 0.483 * Math.sin(angle);
    let i = 0;
    function vertex(x: number, y: number, d: number) {
      positions.setXYZ(i++, x, y, tip + 0.345 * (y - 0.97) + 0.221 * (x / 1.062) ** 2 - d);
    }
    function strip(x: number, y: number, u: number, v: number, w: number, d: number, n: number) {
      const k = w / Math.hypot(u, v);
      for (let j = 0; j <= n; j++) {
        if (j && !geometry.index) indices.push(i - 2, i - 1, i, i, i - 1, i + 1);
        const a = x + (u * j) / n,
          b = y + (v * j) / n;
        vertex(a - v * k, b + u * k, d);
        vertex(a + v * k, b - u * k, d);
      }
    }
    /** A bar from one height over the glass to another, open at its ends, `w` wide at the foot and `top` above. */
    function bar(x: number, y: number, u: number, v: number, w: number, top: number, from: number, to: number, n: number) {
      const k = 1 / Math.hypot(u, v);
      for (let j = 0; j <= n; j++) {
        if (j && !geometry.index) for (let e = 0; e < 4; e++) {
          const f = (e + 1) % 4;
          indices.push(i - 4 + e, i - 4 + f, i + e, i + e, i - 4 + f, i + f);
        }
        const a = x + (u * j) / n,
          b = y + (v * j) / n;
        for (const [side, d] of [[-w, from], [-top, to], [top, to], [w, from]]) vertex(a - v * k * side, b + u * k * side, d);
      }
    }
    for (const s of sides) {
      const x = s * (hubs() + dx),
        y = 1.32 + dy;
      if (solid) {
        for (const q of [-0.015, 0.015]) bar(s * (hubs() + q), 1.32, s * dx, dy, 0.0065, 0.004, 0.034, 0.046, 6);
        // The joint that holds the blade, the plate over it, the frame of the blade and its rubber lip.
        bar(x, y - 0.034, 0, 0.09, 0.019, 0.015, 0.02, 0.05, 2);
        bar(x, y + 0.24, 0, 0.12, 0.01, 0.007, 0.018, 0.034, 2);
        bar(x, y - 0.095, 0, 0.846, 0.0095, 0.0055, 0.012, 0.024, 10);
        bar(x, y - 0.095, 0, 0.846, 0.0015, 0.003, 0.0005, 0.013, 10);
        continue;
      }
      for (const q of [-0.015, 0.015]) strip(s * (hubs() + q), 1.32, s * dx, dy, 0.007, 0.044, 6);
      strip(x, y - 0.028, 0, 0.085, 0.023, 0.031, 3);
      strip(x, y - 0.095, 0, 0.846, 0.011, 0.009, 7);
    }
    if (!geometry.index) geometry.setIndex(indices);
    positions.needsUpdate = true;
  }
  return { mesh, refresh, dispose: () => mesh.material.dispose() };
}
