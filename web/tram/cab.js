import { sign } from './finishes.js';

const dark = 0x101923,
  rubber = 0x080f16,
  steel = 0x8996a3,
  silver = 0xd4dfe2;
const sides = [-1, 1];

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
      const hinge = point(0.18 * s, 1.36, 0.055);
      for (const dt of [0, 0.026])
        rod(rubber, point((0.18 + dt) * s, 1.36, 0.058), point(0.393 * s, 1.88 + dt, 0.042), 0.012);
      rod(rubber, point(0.326 * s, 1.54, 0.035), point(0.493 * s, 2.405, 0.035), 0.017);
      rod(rubber, hinge, point(0.18 * s, 1.36, 0.09), 0.043);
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
  box(dark, 0, 1.274, tip + 0.637, 1.211, 0.244, 0.173, 'paint', -0.612);
  if (rear)
    for (const x of [-0.454, 0, 0.454]) {
      box(0x07121b, x, 1.364, tip + 0.943, 0.398, 0.181, 0.019, 'paint', -0.35);
      box(0x12354c, x, 1.364, tip + 0.954, 0.357, 0.154, 0.009, 'glow', -0.35);
      for (let i = 0; i < 8; i++)
        box(i < 5 ? 0x65e5c4 : 0xf7a850, x - 0.14 + 0.04 * i, 1.319, tip + 0.986, 0.03, 0.01, 0.004, 'glow');
      for (let j = 0; j < 4; j++)
        box(
          0x9bc7df,
          x - 0.05 + j * 0.014,
          1.35 + j * 0.021,
          tip + 0.971 - j * 0.007,
          0.177 + j * 0.029,
          0.007,
          0.004,
          'glow',
        );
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
