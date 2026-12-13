import { sign } from './finishes.js';

const dark = 0x101923,
  rubber = 0x080f16,
  steel = 0x8996a3,
  silver = 0xd4dfe2;
const sides = [-1, 1];

export function cab(b, tip, white, low, rear, classic) {
  const { strip, box, rod } = b;
  const lamp = rear ? 'tail' : 'head';
  const n = low ? 10 : 32;
  // Rings tighten toward the crown. Each quarter transitions from a gently
  // bowed windscreen through the A pillar to the tangent of the door frame.
  function point(t, y, out = 0) {
    const rake = Math.min(2.03, Math.max(0, y - 0.96)) * 0.188 + Math.max(0, y - 3.02) * 0.58;
    const inset = Math.max(0, 0.52 - y) * 0.17 + Math.max(0, y - 2.95) * (0.32 - 0.23 * Math.abs(t) ** 5);
    const angle = (Math.abs(t) * Math.PI) / 2;
    const q = 1 - Math.pow(Math.max(0, Math.cos(angle)), 0.63);
    return [(1.21 - inset + out) * Math.sin((t * Math.PI) / 2), y, tip + rake + (1.84 - rake) * q - out * (1 - q)];
  }
  function panel(color, lo, hi, a = -1, z = 1, type = 'paint', out = 0, uv) {
    const count = Math.max(2, Math.ceil(n * Math.abs(z - a)));
    const row = (h) =>
      Array.from({ length: count + 1 }, (_, i) => {
        const t = a + ((z - a) * i) / count;
        return point(t, typeof h === 'function' ? h(Math.abs(t)) : h, out);
      });
    const lower = row(lo),
      upper = row(hi);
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
  cap(3.43, steel);
  panel(rubber, 0.15, 0.205);
  panel(white, 0.205, 0.52);
  const lip = (t) => 0.235 + 0.125 * Math.min(1, Math.max(0, (t - 0.495) * 8));
  panel(0x323d49, 0.167, lip, -0.61, 0.61, 'paint', 0.009);
  panel(0xb9c6cb, lip, (t) => lip(t) + 0.018, -0.61, 0.61, 'paint', 0.014);
  panel(0xebf1f3, 0.534, 0.551, -0.653, 0.653, 'paint', 0.007);
  panel(rubber, 0.52, 0.546);
  panel(steel, 0.546, 0.744, -0.665, 0.665);
  panel(white, 0.546, 0.744, -1, -0.665);
  panel(white, 0.546, 0.744, 0.665, 1);
  const brow = (t) => 0.826 + 0.095 * Math.min(1, Math.max(0, (t - 0.29) * 10));
  panel(rubber, 0.744, brow, -0.665, 0.665);
  panel(white, brow, 1.135, -0.665, 0.665);
  panel(white, 0.744, 1.135, -1, -0.665);
  panel(white, 0.744, 1.135, 0.665, 1);
  panel(dark, 1.135, 1.22);
  panel(dark, 1.22, 1.4, -0.61, 0.61);
  panel(0x304656, 1.4, 2.52, -0.61, 0.61, 'glass');
  panel(dark, 2.52, 2.995);
  panel(0xffffff, 2.583, 2.929, 0.46, -0.46, 'print', 0.012, sign);
  panel(steel, 2.995, 3.17);
  panel(white, 3.17, 3.32);
  panel(steel, 3.32, 3.43);
  panel(dark, 3.327, 3.368, -0.14, 0.14, 'paint', 0.01);
  panel(0xfff9df, 3.336, 3.358, -0.12, 0.12, lamp, 0.015);
  for (const s of sides) {
    panel(white, 1.135, 3.17, s * 0.61, s * 0.65, 'paint', 0.009);
    panel(0x283b49, 1.22, 2.52, s * 0.65, s, 'glass');
    panel(dark, 1.22, 2.52, s * 0.978, s);
    panel(white, 2.51, 2.984, s * 0.611, s * 0.646, 'paint', 0.022);
    panel(dark, 2.984, 3.12, s * 0.69, s, 'paint', 0.015);
    panel(0xff912e, 0.296, 0.345, s * 0.365, s * 0.487, 'glow', 0.01);
    panel(dark, 0.282, 0.357, s * 0.35, s * 0.498, 'paint', 0.005);
    for (const [t, r] of [
      [0.375, 0.046],
      [0.455, 0.062],
      [0.555, 0.057],
    ]) {
      const a = point(t * s, 0.826, 0.009),
        p = point(t * s, 0.826, 0.026);
      rod(steel, a, p, r, 'paint', 16);
      rod(rubber, p, point(t * s, 0.826, 0.036), r * 0.84, 'paint', 16);
      rod(0xffffff, point(t * s, 0.826, 0.037), point(t * s, 0.826, 0.044), r * 0.71, lamp, 16);
    }
    if (!low) {
      panel(0xb2c0c6, 0.885, 1.034, s * 0.804, s * 0.91, 'paint', 0.006);
      panel(white, 0.893, 1.026, s * 0.807, s * 0.907, 'paint', 0.009);
      panel(steel, 0.981, 0.999, s * 0.853, s * 0.886, 'paint', 0.014);
      const hinge = point(0.18 * s, 1.36, 0.055);
      for (const dt of [0, 0.026])
        rod(rubber, point((0.18 + dt) * s, 1.36, 0.058), point(0.51 * s, 1.88 + dt, 0.065), 0.012);
      rod(rubber, point(0.505 * s, 1.54, 0.063), point(0.548 * s, 2.405, 0.063), 0.017);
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
  box(dark, 0, 0.79, tip + 1.69, 2.32, 1.19, 0.079);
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
