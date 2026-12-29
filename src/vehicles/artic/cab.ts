import { footwell, panels } from '../desk/footwell.js';
import * as THREE from 'three';
import { sign, type AtlasRegion } from './finishes.js';
import { batch, desk, type Batch, type Finish } from './geometry.js';

type Profile = number | ((t: number) => number);

const dark = 0x101923,
  rubber = 0x080f16,
  steel = 0x8996a3,
  silver = 0xd4dfe2;
const sides = [-1, 1];

export { desk } from './geometry.js';

export function cab(b: Batch, tip: number, white: number, low: boolean, rear: boolean, classic: boolean) {
  const { strip, box, rod } = b;
  const lamp = rear ? 'tail' : 'head';
  const n = low ? 12 : 40;
  // Shallow bowed face with a tight return to the straight side at the door.
  // Keep the pillar on a constant station as the screen leans aft.
  function point(t: number, y: number, out = 0): THREE.Vector3Tuple {
    const u = Math.abs(t),
      face = Math.min(1, u / 0.65),
      turn = Math.max(0, (u - 0.65) / 0.35);
    const rake = Math.max(0, Math.min(y, 3.015) - 0.97) * 0.345 + Math.max(0, y - 3.015) * 0.84;
    const inset = Math.max(0, 0.52 - y) * 0.185 + Math.max(0, y - 3.015) * 0.16;
    const width = 1.207 - inset;
    const shoulder = width - 0.145;
    const x = shoulder * face + 0.145 * turn * (2 - turn);
    const z = rake + 0.221 * face ** 2;
    const depth = z + (1.84 - z) * turn * (0.12 + 0.88 * turn);
    return [Math.sign(t) * (x + out * u), y, tip + depth - out * (1 - turn)];
  }
  function panel(
    color: number, lo: Profile, hi: Profile, a = -1, z = 1, type: Finish = 'paint',
    out: Profile = 0, upperOut: Profile = out, uv?: AtlasRegion,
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
    strip(color, lower, upper, type, uv);
  }
  function cap(y: number, color: number) {
    const rim = Array.from({ length: n * 2 + 1 }, (_, i) => point(i / n - 1, y));
    strip(
      color,
      rim,
      rim.map(() => [0, y, tip + 1.84]),
    );
  }
  cap(2.62, dark);
  cap(0.17, rubber);
  cap(0.46, 0x3c4650);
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
    for (const [t, r] of [
      [0.432, 0.047],
      [0.506, 0.055],
      [0.598, 0.05],
    ]) {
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
    rod(dark, point(s * 0.335, 1.32, 0.015), point(s * 0.335, 1.32, 0.069), 0.032);
    if (low && !rear) {
      const elbow = point(s * 0.613, 1.437, 0.029);
      rod(rubber, point(s * 0.335, 1.32, 0.05), elbow, 0.016, 'paint', 6);
      rod(rubber, point(s * 0.613, 1.342, 0.029), point(s * 0.613, 2.188, 0.029), 0.017, 'paint', 6);
    }
  }
  if (low) return;
  if (classic && rear) {
    box(0x394550, 0, 0.761, tip + 1.24, 1.996, 0.759, 0.651);
    box(steel, 0, 1.138, tip + 1.24, 2.01, 0.066, 0.671);
    return;
  }
  // Cockpit, driver partition, instrument binnacle and master controller
  box(dark, 0, 0.79, tip + 1.69, 2.246, 1.19, 0.079);
  box(dark, 0, 2.49, tip + 1.69, 2.3, 0.28, 0.08);
  for (const x of [-1.12, -0.36, 0.36, 1.12]) box(dark, x, 1.85, tip + 1.69, 0.062, 1.06, 0.08);
  box(0x244052, 0, 1.86, tip + 1.69, 2.22, 1, 0.012, 'glass');
  instrumentDesk(b, tip, .46);
}

// A clipped corner of paper looks like a white mark on the bottom of the
// windscreen. Only draw the card when its entire box fits in the frame.
export function shiftCard(parent: THREE.Group, tip: number, paint: THREE.Material) {
  const holder = new THREE.Group();
  parent.add(holder);
  const b = batch(holder, { paint });
  const { box, grid } = b;
  b.surface(3);
  // A shift card under a spring clip on the rubber writing mat. Keep its
  // edges inside the mat and well clear of the two banks of touch controls.
  const card = tip + .814;
  box(0x141d23, -.067, 1.291, card, .208, .004, .088);
  box(0xdedbc8, -.067, 1.294, card, .202, .002, .083);
  function ink(color: number, x: number, z: number, w: number, h: number) {
    grid(color, 2, 2, (i, j) => [x + (i - .5) * w, 1.297, z + (.5 - j) * h, 1]);
  }
  ink(0x286772, -.067, card - .032, .195, .011);
  for (let i = 0; i < 5; i++) {
    const z = card - .019 + .013 * i;
    for (const x of [-.158, -.061]) {
      ink(0x444c4e, x + .009, z, .018, .004);
      ink(0x717672, x + .05, z, .045 + .007 * (i % 3), .003);
    }
  }
  box(steel, -.067, 1.298, card - .038, .046, .005, .012);
  box(rubber, -.067, 1.302, card - .039, .035, .004, .008);
  b.finish();
  const mesh = holder.children[0] as THREE.Mesh<THREE.BufferGeometry>;
  mesh.name = 'Shift card';
  mesh.castShadow = false;
  const clip = new THREE.Matrix4(), bounds = new THREE.Box3();
  const frame = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
  mesh.geometry.computeBoundingBox();
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    bounds.copy(mesh.geometry.boundingBox!).applyMatrix4(clip);
    mesh.geometry.setDrawRange(0, frame.containsBox(bounds) ? Infinity : 0);
  };
}

// The two Helsinki Artic bodies share the control moulding and LCD layout.
export function instrumentDesk(b: Batch, tip: number, floor: number, lever: Batch = b) {
  const { grid, surface, box, rod } = b;
  // End the pedestal 10 mm below the shelf top. Both used to end at
  // y=1.1985, leaving overlapping faces between the first row of keys.
  surface(3);
  box(0x36434d, 0, 0.882, tip + 0.73, 1.25, 0.613, 0.33);
  box(0x222e39, 0, 1.126, tip + 0.65, 1.59, 0.145, 0.496);
  footwell(panels(b.strip, 'paint'), 0, floor, tip + .895, 1.045 - floor, .48);
  // Coordinates on the raked desk, measured from the LCD surface.
  const at = (x: number, y: number, d: number): THREE.Vector3Tuple => [
    x,
    desk.height + y * Math.cos(desk.angle) + d * Math.sin(desk.angle),
    tip + desk.depth - y * Math.sin(desk.angle) + d * Math.cos(desk.angle),
  ];
  const block = (color: number, x: number, y: number, d: number, w: number, h: number, z: number, type?: Finish) =>
    box(color, ...at(x, y, d), w, h, z, type, -desk.angle);
  // One continuous moulding, including the swept cheeks beneath the A pillars.
  // Each cross section runs from the windscreen seal to the driver's knees.
  const stations = [
    -1.135, -1.06, -0.93, -0.824, -0.787, -0.768, -0.57, 0, 0.57, 0.768, 0.787, 0.824, 0.93, 1.06, 1.135,
  ];
  const profile = [
    [0.042, -0.205, 0.34],
    [0.113, -0.095, 0.68],
    [0.133, -0.043, 0.97],
    [0.135, 0.015, 1.29],
    [0.13, 0.028, 1.51],
    [0.118, 0.031, 0.78],
    [0.111, -0.015, 0.42],
    [0.095, -0.015, 1],
    [-0.092, -0.015, 0.79],
    [-0.116, -0.014, 0.36],
    [-0.124, 0.011, 0.44],
    [-0.14, 0.033, 0.88],
    [-0.184, 0.114, 1.03],
    [-0.208, 0.153, 1.27],
    [-0.222, 0.159, 0.91],
    [-0.242, 0.151, 0.57],
    [-0.398, 0.034, 0.31],
  ];
  grid(0x46525b, stations.length, profile.length, (i, j) => {
    const x = stations[i],
      u = Math.max(0, Math.abs(x) - 0.77);
    const [y, d, shade] = profile[j];
    const drop = Math.min(0.138, u * 0.79);
    return [...at(x, y - drop, d + u * 0.88 + drop * 0.52), shade * (1 - 0.83 * u)];
  });
  for (const s of sides) {
    box(0x404c54, s * 1.152, 0.811, tip + 1.12, 0.071, 0.795, 1.08);
    box(0x293841, s * 0.92, 1.03, tip + 1.18, 0.53, 0.321, 0.608);
    // Louvered demister outlets and rubber mat on the writing shelf.
    for (let k = 0; k < 6; k++) {
      const x = s * (0.832 + k * 0.018),
        u = Math.abs(x) - 0.77,
        drop = Math.min(0.138, u * 0.79);
      block(rubber, x, -drop, 0.88 * u + drop * 0.52 - 0.01, 0.009, 0.118, 0.016);
    }
    box(0x2d3942, s * 0.947, 0.845, tip + 0.951, 0.39, 0.641, 0.865);
    box(0x46535d, s * 1.126, 1.185, tip + 1.131, 0.091, 0.087, 1.03);
  }
  const mat = [
    [-0.143, 0.043],
    [-0.149, 0.056],
    [-0.181, 0.114],
    [-0.189, 0.127],
  ];
  grid(0x26323a, 4, 4, (i, j) => {
    const [y, d] = mat[j];
    return [...at([-0.365, -0.36, 0.36, 0.365][i], y, d), i === 0 || i === 3 ? 0.46 : 1];
  });
  block(0x20292e, 0, -0.116, 0.007, 1.55, 0.009, 0.012);
  // Raised radiused rims and a return down to the actual live LCD plane.
  function bezel(cx: number, cy: number, w: number, h: number, steps: THREE.Vector3Tuple[], color: number) {
    grid(
      color,
      16,
      steps.length,
      (i, j) => {
        const [inset, d, shade] = steps[j];
        const q = Math.floor(i / 4),
          angle = (q * Math.PI) / 2 + ((i % 4) * Math.PI) / 6;
        const r = Math.max(0.002, 0.012 - inset * 0.44);
        const x = (q === 0 || q === 3 ? 1 : -1) * (w - inset - r) + r * Math.cos(angle);
        const y = (q < 2 ? 1 : -1) * (h - inset - r) + r * Math.sin(angle);
        return [...at(cx + x, cy + y, d), shade * (1 + (0.24 * y) / h)];
      },
      true,
    );
  }
  for (const x of [-desk.step, 0, desk.step]) {
    block(rubber, x, 0, -0.012, 0.343, 0.215, 0.016);
    bezel(
      x,
      0,
      0.174,
      0.11,
      [
        [0, -0.014, 0.24],
        [0.003, 0.009, 0.72],
        [0.006, 0.014, 1.66],
        [0.009, 0.014, 0.85],
        [0.019, 0.011, 0.63],
        [0.022, -0.001, 0.17],
      ],
      0x434d56,
    );
    for (const a of sides)
      for (const c of sides) {
        const u = x + a * 0.161,
          v = c * 0.097;
        rod(steel, at(u, v, 0.011), at(u, v, 0.014), 0.0035, 'paint', 6);
        block(rubber, u, v, 0.0145, 0.004, 0.001, 0.001);
      }
    block(0x86d7a1, x + 0.131, -0.096, 0.013, 0.009, 0.002, 0.001, 'glow');
  }
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      const x = (s * desk.step) / 2,
        y = 0.078 - i * 0.039;
      block(rubber, x, y, -0.002, 0.041, 0.037, 0.036);
      block([0x87938e, 0x5c6e73, 0xc98e33, 0x577380, 0x459577][i], x, y, 0.017, 0.03, 0.025, 0.01, 'glow');
      // Raised keys with simple engraved plus, minus and paired bars.
      if (i < 2) {
        block(dark, x, y, 0.023, 0.014, 0.003, 0.002);
        if (!i) block(dark, x, y, 0.023, 0.003, 0.014, 0.002);
      } else if (i === 2) {
        for (const offset of [-0.004, 0.004]) block(dark, x + offset, y, 0.023, 0.003, 0.012, 0.002);
      } else {
        for (const a of sides)
          for (const b of sides)
            rod(rubber, at(x + a * 0.003, y, 0.023), at(x + a * 0.009, y + 0.006 * b, 0.023), 0.0014);
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = s * (0.596 + i * 0.063);
      if (i === 2) {
        // Guarded rocker and illuminated telltale at the end of each switch bank.
        block(rubber, x, 0.05, -0.002, 0.052, 0.075, 0.037);
        block(0x5d6a71, x, 0.066, 0.019, 0.042, 0.032, 0.018);
        block(0x34414b, x, 0.034, 0.023, 0.042, 0.03, 0.025);
        block(s === 1 ? 0xffba57 : 0x9fe0c8, x, 0.068, 0.029, 0.019, 0.004, 0.002, 'glow');
        block(silver, x, 0.034, 0.037, 0.012, 0.002, 0.002);
      } else {
        rod(steel, at(x, 0.05, -0.02), at(x, 0.05, 0.002), 0.026, 'paint', 12);
        rod(0x1e272d, at(x, 0.05, 0), at(x, 0.05, 0.024), 0.022, 'paint', 12);
        rod(0x56616a, at(x, 0.05, 0.024), at(x, 0.05, 0.026), 0.019, 'paint', 16);
        const angle = (i - 1) * 0.63 * s;
        const pointer = (r: number) => at(x + r * Math.sin(angle), 0.05 + r * Math.cos(angle), 0.028);
        rod(rubber, pointer(-0.015), pointer(0.015), 0.006);
        // The silver index is set into the raised grip, above its dark core.
        const index = (r: number) => at(x + r * Math.sin(angle), 0.05 + r * Math.cos(angle), 0.034);
        rod(silver, index(0.003), index(0.017), 0.0025);
        for (let j = 0; j < 5; j++) {
          const a = (j - 2) * 0.63;
          block(silver, x + 0.033 * Math.sin(a), 0.05 + 0.033 * Math.cos(a), -0.014, 0.003, 0.004, 0.003);
        }
      }
      rod(rubber, at(x, -0.038, -0.02), at(x, -0.038, 0.005), 0.027, 'paint', 12);
      rod(steel, at(x, -0.038, 0.005), at(x, -0.038, 0.008), 0.024, 'paint', 12);
      rod([0x288765, 0xb27921, 0x9e3432][i], at(x, -0.038, 0.008), at(x, -0.038, 0.015), 0.02, 'glow', 16);
      rod([0x5cd5a5, 0xffcd6a, 0xe05a48][i], at(x, -0.038, 0.015), at(x, -0.038, 0.019), 0.017, 'glow', 16);
      if (i === 1) {
        block(rubber, x, -0.038, 0.022, 0.016, 0.004, 0.002);
      } else {
        for (const a of sides)
          for (const b of sides) {
            const dx = a * (i === 0 ? 0.011 : 0.003);
            rod(rubber, at(x + dx, -0.038, 0.020), at(x + a * 0.007, -0.038 + b * 0.006, 0.020), 0.0016);
          }
      }
    }
  }
  // Wing consoles, rubber switch boots and the slotted master controller.
  for (const s of sides) {
    box(0x394550, s * 0.49, 0.969, tip + 1.17, 0.326, 0.409, 0.591);
    box(0x59646c, s * 0.49, 1.17, tip + 1.17, 0.322, 0.036, 0.574);
    box(0x1e272e, s * 0.49, 1.187, tip + 1.163, 0.298, 0.012, 0.516);
    box(dark, s * 0.292, 1.007, tip + 1.395, 0.065, 0.09, 0.375);
    for (let i = 0; i < 8; i++) {
      const x = s * (0.365 + i * 0.032);
      box(rubber, x, 1.202, tip + 0.908, 0.014, 0.008, 0.072);
    }
    for (let j = 0; j < (s < 0 ? 1 : 3); j++)
      for (let k = 0; k < 4; k++) {
        const x = s * (0.387 + k * 0.068),
          p = tip + 0.99 + j * 0.075;
        box(rubber, x, 1.198, p, 0.061, 0.018, 0.062);
        box(0x6a7377, x, 1.209, p, 0.052, 0.018, 0.051);
        box([0x323d47, 0x414f55, 0xad6a24, 0x384551][(j + k) % 4], x, 1.218, p, 0.047, 0.01, 0.046);
        // Sink the inlay into the cap without moving its top or the pick envelope.
        box(j === 0 && k === 1 ? 0x91f7b2 : silver, x, 1.2235, p - 0.009, 0.021, 0.003, 0.004, 'glow');
      }
    box(0x252f35, s * 0.49, 1.204, tip + 1.37, 0.29, 0.04, 0.109);
  }
  box(0x59646b, -0.477, 1.198, tip + 1.177, 0.122, 0.01, 0.282);
  box(rubber, -0.477, 1.204, tip + 1.176, 0.068, 0.008, 0.26);
  for (let i = -4; i <= 4; i++)
    box(i ? steel : 0xebb144, -0.403, 1.196, tip + 1.175 + i * 0.029, i ? 0.017 : 0.031, 0.007, 0.004);
  masterController(lever, tip);
  surface(2);
  // Keep the seat back fixed and leave 35 cm for the driver’s knees.
  box(dark, 0, 0.923, tip + 1.427, 0.54, 0.161, 0.362);
  box(0x253342, 0, 1.393, tip + 1.593, 0.52, 0.893, 0.111);
  box(dark, 0, 1.892, tip + 1.593, 0.366, 0.201, 0.12);
  surface(0);
}

function masterController({ rod, surface, grid }: Batch, tip: number) {
  surface(3);
  for (let i = 0; i < 4; i++)
    rod(
      0x222931,
      [-0.477, 1.206 + i * 0.012, tip + 1.161],
      [-0.477, 1.219 + i * 0.012, tip + 1.161],
      0.05 - i * 0.006,
    );
  surface(4);
  rod(steel, [-0.477, 1.235, tip + 1.161], [-0.447, 1.362, tip + 1.086], 0.022);
  surface(3);
  const grip = [
    [-0.548, 0.003],
    [-0.543, 0.036],
    [-0.53, 0.048],
    [-0.506, 0.051],
    [-0.483, 0.045],
    [-0.41, 0.039],
    [-0.385, 0.045],
    [-0.368, 0.042],
    [-0.358, 0.028],
    [-0.356, 0.002],
  ];
  grid(
    0x34414b,
    12,
    grip.length,
    (i, j) => {
      const [x, r] = grip[j],
        a = (i * Math.PI) / 6;
      return [x, 1.362 + r * Math.cos(a), tip + 1.086 + r * 1.23 * Math.sin(a), 1 + 0.45 * Math.cos(a)];
    },
    true,
  );
  for (let i = 0; i < 5; i++) {
    const x = -0.48 + i * 0.014;
    rod(0x192631, [x, 1.362, tip + 1.086], [x + 0.004, 1.362, tip + 1.086], 0.048 - i * 0.001, 'paint', 12);
  }
  rod(steel, [-0.381, 1.362, tip + 1.086], [-0.376, 1.362, tip + 1.086], 0.046);
  rod(0xcb8125, [-0.362, 1.362, tip + 1.086], [-0.352, 1.362, tip + 1.086], 0.023);
  surface(0);
}

// Both pantographs share one dynamic mesh. Evaluate the bowed glass at
// each strip edge so even the long blades stay against the raked surface.
export function wipers(parent: THREE.Group, tip: number) {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(2 * (2 * 7 + 4 + 8) * 2 * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.75, tip + 0.35), 1.6);
  const material = new THREE.MeshBasicMaterial({ color: 0x10161b, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Wipers';
  mesh.userData.tip = tip;
  parent.add(mesh);
  const indices: number[] = [];
  let previous: number | undefined;
  function refresh(weather?: string, time = 0) {
    const cycle = weather === 'rain' ? 1.65 : weather === 'snow' ? 2.55 : 0;
    const phase = cycle ? Math.min(1, (time % cycle) / 1.52) : 0;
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
    for (const s of sides) {
      const x = s * (0.547 + dx),
        y = 1.32 + dy;
      for (const q of [-0.015, 0.015]) strip(s * (0.547 + q), 1.32, s * dx, dy, 0.007, 0.044, 6);
      strip(x, y - 0.028, 0, 0.085, 0.023, 0.031, 3);
      strip(x, y - 0.095, 0, 0.846, 0.011, 0.009, 7);
    }
    if (!geometry.index) geometry.setIndex(indices);
    positions.needsUpdate = true;
  }
  return { mesh, refresh, dispose: () => material.dispose() };
}
