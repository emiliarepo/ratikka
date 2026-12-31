import * as T from 'three';
import { fleet, sign, type AtlasRegion } from '../artic/finishes.js';
import type { Batch, Finish } from '../artic/geometry.js';
import { loosen, quiver } from '../shiver.js';
import { Wipers, barPoints, bladePoints, turnedPoints, type Glass } from '../wiper.js';
import { initialLevel } from '../../render/levels.js';
import { Rounds, needsWipers } from '../../core/rounds.js';
import type { VehicleState } from '../artic/index.js';
import type { Nose } from '../desk/console.js';

export const green = 0x008349,
  yellow = 0xffc239,
  seal = 0x11191f,
  steel = 0x9ca9ad;
export const tip = -4.575,
  seam = tip + 1.39;
const glass = 0x2c4551;
const rake = (y: number) => 0.32 + 0.107 * (y - 1.16);
const bow = (x: number) => 0.156 * x * x;

function face(t: number, y: number, d = 0): T.Vector3Tuple {
  const turn = Math.max(0, (Math.abs(t) - 1) / 0.4);
  const x = Math.min(1, Math.abs(t)) + 0.2 * turn * (2 - turn);
  const depth = y < 1.16 ? Math.max(0.042, 0.32 + (y - 1.16) * 0.8) + Math.max(0, 0.49 - y) * 0.39 : rake(y);
  const z = depth + bow(x);
  return [Math.sign(t) * (x * (1 - Math.max(0, y - 3.18) * 0.29) + d * turn), y, z + (1.39 - z) * turn * turn - d * (1 - turn)];
}
export const x34Nose: Nose = { at: face, panes: [0.966, 1.102, 1.38], foot: 1.45, side: 1.45, top: 2.64, floor: 0.36 };

// The front crash beam stands proud of the bowed glass. A black waist
// carries the headlight clusters around the corner into the quarter lights.
export function end(b: Batch, front: boolean, low: boolean) {
  const dir = front ? 1 : -1;
  const lamp = front ? 'head' : 'tail';
  const p = (t: number, y: number, d = 0): T.Vector3Tuple => {
    const [x, h, z] = face(t, y, d);
    return [x, h, dir * (tip + z)];
  };
  function band(
    color: number,
    y: number,
    h: number,
    start = -1.4,
    stop = 1.4,
    type: Finish = 'paint',
    out = 0,
    uv?: AtlasRegion,
  ) {
    const n = Math.max(2, Math.ceil(Math.abs(stop - start) * (low ? 6 : 20)));
    const edge = (v: number) =>
      Array.from({ length: n + 1 }, (_, i) => p(-dir * (start + ((stop - start) * i) / n), v, out));
    b.strip(color, edge(y), edge(h), type, uv);
  }
  function cap(y: number, color: number) {
    const n = low ? 14 : 56;
    const edge = Array.from({ length: n + 1 }, (_, i) => p(-1.4 + (2.8 * i) / n, y));
    b.strip(
      color,
      edge,
      edge.map(([x]) => [x, y, dir * seam]),
    );
  }
  cap(0.17, seal);
  cap(0.36, 0x353c3e);
  cap(2.64, seal);
  cap(3.55, 0xd1d7d9);
  band(seal, 0.17, 0.23);
  band(green, 0.23, 0.49);
  band(green, 0.49, 0.82);
  band(green, 0.82, 1.055);
  band(yellow, 1.055, 1.16);
  band(seal, 1.16, 1.45);
  band(glass, 1.45, 2.64, -0.966, 0.966, 'windscreen');
  band(seal, 2.64, 3.015);
  band(0xdce1df, 3.015, 3.18);
  band(0xc5cdd1, 3.18, 3.43);
  band(0xe4e6e2, 3.43, 3.55);
  band(0xfffaf0, 2.684, 2.969, -0.784, 0.784, 'print', 0.014, sign);
  band(0x1d272c, 0.5, 0.819, -1.035, 1.035, 'paint', 0.029);
  band(0x091218, 0.532, 0.773, -1.03, 1.03, 'paint', 0.042);
  band(0xffffff, 0.318, 0.477, -0.156, 0.156, 'print', 0.012, fleet);
  for (const s of [-1, 1]) {
    const side = (c: number, y: number, h: number, u: number, v: number, t: Finish = 'paint', d = 0) =>
      band(c, y, h, s < 0 ? -v : u, s < 0 ? -u : v, t, d);
    side(seal, 1.45, 2.64, 0.966, 1.102);
    side(glass, 1.45, 2.64, 1.102, 1.38, 'windscreen');
    side(seal, 1.45, 2.64, 1.38, 1.4);
    side(0x46525b, 1.196, 1.364, 0.315, 1.114, 'paint', 0.012);
    side(0x0b1217, 1.214, 1.346, 0.335, 1.095, 'paint', 0.021);
    for (const x of [0.46, 0.62, 0.768]) {
      const pt = (d: number) => p(x * s, 1.28, d);
      b.rod(steel, pt(0.014), pt(0.05), 0.067, 'paint', low ? 8 : 16);
      b.rod(0xffffff, pt(0.05), pt(0.064), x === 0.46 ? 0.054 : 0.041, lamp, low ? 8 : 16);
    }
    side(0xffa637, 1.248, 1.303, 0.92, 1.044, 'glow', 0.032);
    side(0xf88824, 0.61, 0.669, 1.273, 1.324, 'glow', 0.014);
    b.rod(0x35444b, p(s * 0.968, 1.44, -0.027), p(s * 0.968, 2.645, -0.027), 0.032);
    for (const y of [0.44, 1.003]) side(seal, y, y + 0.015, 1.08, 1.39, 'paint', 0.009);
    if (front) {
      b.rod(seal, p(s * 1.35, 2.68), [s * 1.245, 2.55, tip + 1.02], 0.029);
      b.box(seal, s * 1.245, 2.55, tip + 0.98, 0.106, 0.08, 0.19);
      b.box(steel, s * 1.245, 2.55, tip + 1.08, 0.063, 0.048, 0.016);
    }
  }
  if (low && front) {
    // At rest on the curved screen, in the same batch as the pillars.
    for (const x of [-0.018, 0.018]) {
      const knee = p(x + 0.33, 1.723, 0.048);
      b.rod(seal, p(x, 1.375, 0.048), knee, 0.011, 'paint', 5);
      b.rod(seal, knee, p(x + 0.66, 2.071, 0.048), 0.011, 'paint', 5);
    }
    b.rod(seal, p(0.66, 1.451, 0.028), p(0.66, 2.361, 0.028), 0.016, 'paint', 6);
  }
  if (!low) {
    b.rod(steel, p(0, 1.276), p(0, 1.276, 0.03), 0.088, 'paint', 20);
    b.rod(0x253438, p(0, 1.276, 0.03), p(0, 1.276, 0.04), 0.064, 'paint', 20);
  }
}

const solidPoints = 3 * barPoints(8) + barPoints(2) + turnedPoints(9) + 2 * turnedPoints(4) + bladePoints;

/** One parallelogram in the middle of the glass, instead of the pair on the longer car. */
export function wiper(parent: T.Group) {
  const glass: Glass = (at, x, y, off) => at.set(x, y, tip + rake(y) + bow(x) - off);
  const blades = new Wipers(glass, initialLevel.compact ? 54 : solidPoints), { mesh } = blades;
  mesh.name = 'Wiper';
  loosen(mesh, 'wiper');
  mesh.userData.tip = tip + rake(0.97);
  mesh.frustumCulled = false;
  parent.add(mesh);
  const rounds = (mesh.userData.rounds = new Rounds());
  let previous: number | undefined;
  function shapes(dx: number, dy: number) {
    const y = 1.375 + dy;
    if (blades.flat) {
      for (const off of [-0.018, 0.018]) blades.strip(off, 1.375, dx, dy, 0.008, 0.047, 8);
      blades.strip(dx, y - 0.62, 0, 0.91, 0.014, 0.024, 8);
      return;
    }
    const bar = (q: number, wide: number, thick: number, off: number) =>
      blades.bar({ x: q, y: 1.375, u: dx, v: dy, rows: 8, wide: (t) => wide * (1 - 0.3 * t), thick: () => thick, off: () => off });
    bar(-0.026, 0.02, 0.01, 0.049);
    bar(0.026, 0.011, 0.007, 0.047);
    bar(-0.024, 0.006, 0.006, 0.0575);
    blades.turned(0, 1.375, [[0.0001, 0], [0.052, 0.0005], [0.052, 0.022], [0.046, 0.032], [0.026, 0.036], [0.026, 0.057], [0.014, 0.0585], [0.014, 0.066], [0.0001, 0.0675]]);
    blades.bar({ x: dx, y: y - 0.045, u: 0, v: 0.09, rows: 2, wide: () => 0.074, thick: () => 0.012, off: () => 0.0425 });
    for (const q of [-0.026, 0.026]) blades.turned(dx + q, y, [[0.0115, 0.042], [0.0115, 0.0575], [0.008, 0.0595], [0.0001, 0.06]]);
    blades.blade(dx, y - 0.62, y + 0.29);
  }
  return ({ weather, time, wipers = needsWipers(weather) }: Pick<VehicleState, 'weather' | 'time' | 'wipers'>) => {
    const angle = 0.76 * Math.cos(Math.min(1, rounds.step(wipers, weather === 'snow' ? 2.45 : 1.68, time) / 1.6) * Math.PI * 2) + quiver(mesh);
    if (angle === previous) return;
    previous = angle;
    blades.draw(() => shapes(0.96 * Math.sin(angle), 0.96 * Math.cos(angle)));
  };
}
