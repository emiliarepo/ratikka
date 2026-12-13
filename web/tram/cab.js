import * as THREE from 'three';
import { sign } from './finishes.js';

const dark = 0x101923,
  rubber = 0x080f16,
  steel = 0x8996a3,
  silver = 0xd4dfe2;
const sides = [-1, 1];

export const desk = { height: 1.393, depth: 0.66, angle: 0.49, step: 0.39 };

export function cab(b, tip, white, low, rear, classic) {
  const { strip, box, rod } = b;
  const lamp = rear ? 'tail' : 'head';
  const n = low ? 12 : 40;
  // Shallow bowed face with a tight return to the straight side at the door.
  // Keep the pillar on a constant station as the screen leans aft.
  function point(t, y, out = 0) {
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
  function panel(color, lo, hi, a = -1, z = 1, type = 'paint', out = 0, upperOut = out, uv) {
    const count = Math.max(2, Math.ceil(n * Math.abs(z - a)));
    const row = (h, offset) =>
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
    if (type === 'glass' && z > a) {
      lower.reverse();
      upper.reverse();
    }
    strip(color, lower, upper, type, uv);
  }
  function cap(y, color) {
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
  function cover(y, scale, retreat) {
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
  const smooth = (v) => {
    const f = Math.max(0, Math.min(1, v));
    return f * f * (3 - 2 * f);
  };
  const lip = (t) => 0.228 + 0.174 * smooth((t - 0.38) / 0.18);
  const brow = (t) => 0.834 + 0.078 * smooth((t - 0.282) / 0.135) + 0.023 * t;
  const sill = (t) => 0.746 + 0.034 * t;
  panel(rubber, 0.15, 0.19);
  const crease = (t) => lip(t) + 0.019;
  panel(0x384554, 0.19, 0.221, -0.56, 0.56);
  panel(0xe0e7e8, 0.221, lip, -0.56, 0.56);
  panel(silver, lip, crease, -0.56, 0.56);
  panel(white, crease, 0.519, -0.56, 0.56);
  panel(rubber, 0.519, 0.543);
  // Bevels return into the recessed lamp band. Keep the recess flush at the seam.
  const recess = (t) => -0.024 * (1 - smooth((t - 0.61) / 0.04));
  panel(steel, 0.543, (t) => sill(t) - 0.015, -0.65, 0.65);
  panel(0x546272, (t) => sill(t) - 0.015, sill, -0.65, 0.65, 'paint', 0, recess);
  panel(rubber, sill, brow, -0.65, 0.65, 'paint', recess);
  panel(0xadb8c1, brow, (t) => brow(t) + 0.014, -0.65, 0.65, 'paint', recess, 0);
  panel(white, (t) => brow(t) + 0.014, 0.97, -0.65, 0.65);
  panel(white, 0.97, 1.135, -0.65, 0.65);
  panel(dark, 1.135, 1.345, -0.65, 0.65);
  panel(0x304656, 1.345, 2.57, -0.65, 0.65, 'glass');
  panel(dark, 2.57, 3.015, -0.65, 0.65);
  panel(0xffffff, 2.624, 2.942, 0.515, -0.515, 'print', 0.009, 0.009, sign);
  const crown = (t) => 3.19 - 0.44 * smooth((t - 0.84) / 0.16);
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
    panel(0x283b49, 1.19, 2.57, s * 0.714, s * 0.991, 'glass');
    panel(dark, 1.19, 2.57, s * 0.991, s);
    panel(dark, 2.57, 2.75, s * 0.714, s);
    panel(dark, 2.75, crown, s * 0.714, s);
    panel(white, crown, 3.19, s * 0.84, s);
    const marker = (t) => 0.253 + 0.047 * smooth((t - 0.386) / 0.087);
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
      const lens = (d) => {
        const p = point(t * s, 0.844 + 0.025 * t, recess(t));
        p[0] += s * t * 0.64 * d;
        p[2] -= d;
        return p;
      };
      const facets = low ? 8 : 16;
      rod(0x344452, lens(0), lens(0.012), r, 'paint', facets);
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
      rod(dark, [s * 1.17, 2.47, tip + 1.58], [s * 1.293, 2.47, tip + 1.58], 0.044);
      box(dark, s * 1.293, 2.47, tip + 1.58, 0.114, 0.121, 0.207);
      rod(steel, [s * 1.293, 2.47, tip + 1.68], [s * 1.293, 2.47, tip + 1.69], 0.038);
    }
  }
  rod(steel, [0, 1.002, tip], [0, 1.002, tip - 0.012], 0.083, 'paint', 24);
  rod(0x43566a, [0, 1.002, tip - 0.012], [0, 1.002, tip - 0.019], 0.066, 'paint', 24);
  rod(silver, [0, 1.002, tip - 0.019], [0, 1.002, tip - 0.022], 0.047, 'paint', 16);
  rod(dark, [0, 0.455, tip], [0, 0.455, tip - 0.01], 0.03);
  if (low) return;
  // Rubber reveal and the return on the inside of the white A pillars.
  panel(rubber, 1.326, 1.36, -0.65, 0.65, 'paint', -0.016);
  panel(dark, 2.54, 2.59, -0.65, 0.65, 'paint', -0.021);
  for (const s of sides) {
    panel(0x48535a, 1.15, 2.59, s * 0.65, s * 0.715, 'paint', -0.037);
    for (const t of [0.65, 0.714]) rod(rubber, point(s * t, 1.18, -0.04), point(s * t, 2.57, -0.04), 0.025);
    rod(dark, point(s * 0.335, 1.32, 0.015), point(s * 0.335, 1.32, 0.069), 0.032);
  }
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
  box(0x36434d, 0, 0.887, tip + 0.8, 1.25, 0.623, 0.47);
  box(0x222e39, 0, 1.126, tip + 0.717, 1.59, 0.145, 0.63);
  // Coordinates on the raked desk, measured from the LCD surface.
  const at = (x, y, d) => [
    x,
    desk.height + y * Math.cos(desk.angle) + d * Math.sin(desk.angle),
    tip + desk.depth - y * Math.sin(desk.angle) + d * Math.cos(desk.angle),
  ];
  const block = (color, x, y, d, w, h, z, type) => box(color, ...at(x, y, d), w, h, z, type, -desk.angle);
  block(0x39454e, 0, 0, -0.092, 1.56, 0.252, 0.155);
  block(dark, 0, 0.119, -0.047, 1.572, 0.018, 0.139);
  rod(0x52606a, at(-0.783, 0.119, 0.022), at(0.783, 0.119, 0.022), 0.009);
  for (const x of [-desk.step, 0, desk.step]) {
    block(0x545e65, x, 0, -0.011, 0.336, 0.212, 0.014);
    block(rubber, x, 0, -0.009, 0.332, 0.208, 0.014);
    block(0x182028, x, 0, -0.002, 0.31, 0.18, 0.003);
    for (const a of sides)
      for (const b of sides)
        rod(steel, at(x + a * 0.157, b * 0.094, 0.003), at(x + a * 0.157, b * 0.094, 0.005), 0.003);
  }
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      const x = (s * desk.step) / 2,
        y = 0.078 - i * 0.039;
      block(rubber, x, y, 0, 0.041, 0.037, 0.032);
      block([0xbec9c8, 0x697984, 0xe4a032, 0x5597b6, 0x3cba84][i], x, y, 0.017, 0.03, 0.025, 0.01, 'glow');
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
      rod(steel, at(x, 0.05, -0.016), at(x, 0.05, 0.002), 0.026, 'paint', 16);
      rod(0x1e272d, at(x, 0.05, 0), at(x, 0.05, 0.024), 0.022, 'paint', 16);
      rod(0x56616a, at(x, 0.05, 0.024), at(x, 0.05, 0.026), 0.019, 'paint', 16);
      block(silver, x, 0.061, 0.027, 0.004, 0.016, 0.002);
      for (let j = 0; j < 5; j++) {
        const a = (j - 2) * 0.63;
        block(silver, x + 0.033 * Math.sin(a), 0.05 + 0.033 * Math.cos(a), -0.014, 0.003, 0.004, 0.003);
      }
      rod(rubber, at(x, -0.038, -0.016), at(x, -0.038, 0.005), 0.027, 'paint', 16);
      rod(steel, at(x, -0.038, 0.005), at(x, -0.038, 0.008), 0.024, 'paint', 16);
      rod([0x288765, 0xb27921, 0x9e3432][i], at(x, -0.038, 0.008), at(x, -0.038, 0.015), 0.02, 'glow', 16);
      rod([0x5cd5a5, 0xffcd6a, 0xe05a48][i], at(x, -0.038, 0.015), at(x, -0.038, 0.016), 0.017, 'glow', 16);
      if (i === 1) {
        block(rubber, x, -0.038, 0.017, 0.016, 0.004, 0.002);
      } else {
        for (const a of sides)
          for (const b of sides) {
            const dx = a * (i === 0 ? 0.011 : 0.003);
            rod(rubber, at(x + dx, -0.038, 0.017), at(x + a * 0.007, -0.038 + b * 0.006, 0.017), 0.0016);
          }
      }
    }
  }
  for (const s of sides) {
    box(0x35414b, s * 0.47, 1.03, tip + 1.16, 0.268, 0.24, 0.455);
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 3; k++) {
        if (s === -1 && j > 1) continue;
        box(
          [0x16b59a, 0xe9aa53, 0xe3e9ee, 0xc63834][j],
          s * (0.401 + k * 0.067),
          1.164,
          tip + 0.995 + j * 0.063,
          0.044,
          0.024,
          0.044,
          'glow',
        );
      }
    box(dark, s * 0.292, 1.007, tip + 1.395, 0.065, 0.09, 0.375);
  }
  rod(steel, [-0.47, 1.139, tip + 1.28], [-0.47, 1.308, tip + 1.22], 0.027);
  rod(dark, [-0.531, 1.308, tip + 1.22], [-0.406, 1.308, tip + 1.22], 0.043);
  box(dark, 0, 0.923, tip + 1.348, 0.54, 0.161, 0.52);
  box(0x253342, 0, 1.393, tip + 1.593, 0.52, 0.893, 0.111);
  box(dark, 0, 1.892, tip + 1.593, 0.366, 0.201, 0.12);
}

// Both pantographs share one dynamic mesh. Evaluate the bowed glass at
// each strip edge so even the long blades stay against the raked surface.
export function wipers(parent, tip) {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(2 * (2 * 7 + 4 + 8) * 2 * 3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', positions);
  const material = new THREE.MeshBasicMaterial({ color: 0x10161b, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Wipers';
  mesh.frustumCulled = false;
  parent.add(mesh);
  const indices = [];
  let previous;
  function refresh(weather, time = 0) {
    const cycle = weather === 'rain' ? 1.65 : weather === 'snow' ? 2.55 : 0;
    const phase = cycle ? Math.min(1, (time % cycle) / 1.52) : 0;
    const angle = 0.245 + 1.275 * (1 - Math.cos(phase * 2 * Math.PI));
    if (angle === previous) return;
    previous = angle;
    const dx = 0.483 * Math.cos(angle),
      dy = 0.483 * Math.sin(angle);
    let i = 0;
    function vertex(x, y, d) {
      positions.setXYZ(i++, x, y, tip + 0.345 * (y - 0.97) + 0.221 * (x / 1.062) ** 2 - d);
    }
    function strip(x, y, u, v, w, d, n) {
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
