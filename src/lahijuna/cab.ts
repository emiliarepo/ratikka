import type { Batch, Rect, Vertex } from './batch.js';
type Level = number | ((f: number) => number);
import { Vector3 } from 'three';
import { GLASS, LED, WHITE, RED, sign, fleetA, fleetB } from './finish.js';

export const pearl = 0xf5f4f1,
  violet = 0x9b358a,
  lilac = 0xc36cb6,
  slate = 0x475462,
  rubber = 0x181e26,
  steel = 0x88939c;
const white = 0xffffff;
export const join = 34.1;

export function cab({ quad, rod, box }: Batch, end: number, high: boolean) {
  // Horizontal stations run from the centreline over the shoulder to
  // the car seam. The crown falls away across the last 28 cm of roof.
  function surface(t: number, y: number, offset = 0): Vertex {
    const a = Math.abs(t),
      angle = (Math.max(0, a - 1) * Math.PI) / 2;
    const rake = 0.29 * Math.max(0, y - 1.6) ** 2 + 0.13 * Math.max(0, 1.42 - y);
    const taper = Math.max(0, y - 3.85) ** 2 * 1.12 + Math.max(0, 1 - y) * 0.17;
    const width = 0.85 + 0.16 * Math.min(1, Math.max(0, y - 1.6)) - 0.45 * taper;
    const x = a <= 1 ? a * width : width + (1.6 - taper - width) * Math.sin(angle);
    const nose = 36.94 - rake - 0.13 * Math.min(1, a) ** 2;
    const z = join + (nose - join) * (Math.cos(angle) - 0.105 * Math.sin(2 * angle));
    return [end * Math.sign(t) * (x + offset * Math.sin(angle)), y, -end * (z + offset * Math.cos(angle))];
  }
  function ribbon(t0: number, t1: number, lo: Level, hi: Level, ink: number, off = 0, kind = 0, map?: Rect, steps = high ? 12 : 10) {
    for (let i = 0; i < steps; i++) {
      const a = i / steps,
        b = (i + 1) / steps;
      const at = (f: number, y: Level) => surface(t0 + (t1 - t0) * f, typeof y === 'function' ? y(f) : y, off);
      // Share the moulded shell normal across the decal and glazing boundaries.
      function normal(f: number, level: Level) {
        const t = t0 + (t1 - t0) * f,
          y = typeof level === 'function' ? level(f) : level;
        const u = new Vector3(...surface(t + 0.001, y)).sub(new Vector3(...surface(t - 0.001, y)));
        const v = new Vector3(...surface(t, y + 0.001)).sub(new Vector3(...surface(t, y - 0.001)));
        return u.cross(v).normalize();
      }
      quad(
        at(b, lo),
        at(a, lo),
        at(a, hi),
        at(b, hi),
        ink,
        kind,
        map && [map[0] + map[2] * (1 - b), map[1], map[2] / steps, map[3]],
        [normal(b, lo), normal(a, lo), normal(a, hi), normal(b, hi)],
      );
    }
  }
  const levels = [
    0.42, 1.03, 1.21, 1.42, 1.79, 1.99, 2.25, 2.5, 2.75, 3, 3.25, 3.42, 3.55, 3.79, 3.97, 4.12, 4.23, 4.3,
  ];
  for (const s of [-1, 1]) {
    for (let i = 1; i < levels.length; i++) {
      const y = levels[i - 1],
        top = levels[i];
      for (const a of [0, 1])
        ribbon(
          s * a,
          s * (a + 1),
          y,
          top,
          y < 1.03 ? slate : y >= 3.97 ? slate : pearl,
          0,
          0,
          undefined,
          a ? (high ? 18 : 10) : 4,
        );
    }
    // Windshield surround and wraparound roof cap
    for (let i = 4; i < levels.length - 1; i++) {
      let y = levels[i],
        top = levels[i + 1];
      ribbon(
        0,
        s,
        y,
        top,
        y >= 1.99 && top <= 3.42 ? 0x435762 : y >= 3.55 ? slate : rubber,
        0.016,
        y >= 1.99 && top <= 3.42 ? GLASS : 0,
      );
    }
    ribbon(0, s, 1.42, 1.79, 0xd31733, 0.009);
    const stripe = (f: number) => 1.53 + 1.8 * (1 - (1 - f) ** 1.85);
    ribbon(s, s * 2, stripe, (f) => stripe(f) + 0.123, violet, 0.032);
    ribbon(
      s,
      s * 2,
      (f) => stripe(f) + 0.123,
      (f) => stripe(f) + 0.219,
      lilac,
      0.033,
    );
    for (let j = 0; j < 4; j++) {
      const cap = (f: number, i: number) =>
        3.42 + 0.55 * (1 - (1 - f) ** 2) + ((4.11 - 3.42 - 0.55 * (1 - (1 - f) ** 2)) * i) / 4;
      ribbon(
        s * 0.986,
        s * 2,
        (f) => cap(f, j),
        (f) => cap(f, j + 1),
        slate,
        0.028,
      );
    }
    ribbon(0, s, 1.19, 1.209, 0x71777e, 0.012);
    ribbon(s, s * 2, 1.19, 1.209, 0x71777e, 0.012);
    ribbon(
      s,
      s * 1.49,
      (f) => 1.42 + 0.18 * f * f,
      (f) => 1.79 - 0.19 * f * f,
      rubber,
      0.038,
    );
    for (const [a, kind] of [
      [1.086, WHITE],
      [1.267, RED],
    ]) {
      let p = surface(s * a, 1.61, 0.041);
      let q = surface(s * a, 1.61, 0.09);
      rod(p, q, 0.111, 0x090e13, 12);
      if (high) rod(q, surface(s * a, 1.61, 0.096), 0.088, 0x71777d, 14);
      rod(q, surface(s * a, 1.61, 0.103), 0.073, kind === WHITE ? 0x99a3a2 : 0x751730, 12, kind * end);
    }
    const lower = (f: number) => 1.92 - 0.07 * Math.sin(f * Math.PI);
    const upper = (f: number) => 2.03 + 1.03 * (1 - (1 - f) ** 2.7);
    ribbon(s * 1.39, s * 1.954, lower, upper, rubber, 0.042);
    ribbon(
      s * 1.416,
      s * 1.938,
      (f) => lower(f) + 0.063,
      (f) => upper(f) + 0.005,
      0x172b3b,
      0.054,
      GLASS,
    );
    ribbon(s * 1.79, s * 1.81, 1.9, 3.05, rubber, 0.062);
    const [x, y, w, h] = end === 1 ? fleetB : fleetA;
    ribbon(s * 1.82, s * 1.95, 1.5, 1.79, pearl, 0.04, 0, [s === 1 ? x : x + w, y, s * w, h], 4);
    if (high) {
      rod(surface(s * 1.61, 2.88, 0.065), [s * end * 1.69, 2.93, -end * 35.68], 0.026, steel);
      box(s * end * 1.69, 2.8, -end * 35.68, 0.125, 0.29, 0.12, rubber);
      box(s * end * 1.69, 2.955, -end * 35.68, 0.155, 0.07, 0.155, pearl);
      for (const t of [1.32, 1.65, 1.9])
        rod(surface(s * t, 0.85, 0.008), surface(s * t, 0.85, 0.027), 0.028, steel);
    }
    rod([s * 0.94, 0.9, -end * 36.6], [s * 0.94, 0.9, -end * 37.27], 0.123, steel, 10);
    box(s * 0.94, 0.9, -end * 37.27, 0.33, 0.31, 0.076, 0x343a42);
    for (let i = 0; i < 24; i++) {
      const a = surface((s * i) / 12, 4.3),
        b = surface((s * (i + 1)) / 12, 4.3);
      quad(a, b, [b[0], 4.3, -end * join], [a[0], 4.3, -end * join], slate);
    }
    if (high) {
      for (const d of [-1, 1])
        rod(
          [s * 0.245, 0.91 + 0.137 * d, -end * 37.54],
          [s * 0.245, 0.91 + 0.137 * d, -end * 37.57],
          0.023,
          steel,
        );
      rod([s * 0.25, 0.75, -end * 37.48], [s * 0.37, 0.56, -end * 37.33], 0.035, rubber);
      rod([s * 0.37, 0.56, -end * 37.33], [s * 0.48, 0.6, -end * 37.08], 0.035, rubber);
      rod([s * 0.48, 0.6, -end * 37.08], [s * 0.48, 0.74, -end * 37], 0.041, steel);
      rod([s * 0.94, 0.9, -end * 36.61], [s * 0.94, 0.9, -end * 36.88], 0.157, rubber, 12);
      for (const t of [1.41, 1.43, 1.45])
        ribbon(s * t, s * (t + 0.009), 0.65, 0.73, rubber, 0.014, 0, undefined, 1);
    }
  }
  ribbon(-0.83, 0.83, 3.55, 3.95, rubber, 0.037);
  ribbon(-0.79, 0.79, 3.585, 3.915, white, 0.06, LED, sign);
  ribbon(-0.235, 0.235, 3.99, 4.17, rubber, 0.04);
  for (const x of [-0.125, 0, 0.125])
    rod(surface(x, 4.07, 0.04), surface(x, 4.07, 0.076), 0.055, steel, 8, end * WHITE);
  if (high) {
    for (const [a, b] of [
      [
        [0.14, 1.86],
        [-0.65, 2.79],
      ],
      [
        [-0.45, 2.39],
        [-0.79, 3.18],
      ],
      [
        [0.05, 1.86],
        [-0.67, 2.76],
      ],
    ]) {
      let p = surface(a[0], a[1], 0.058);
      for (let i = 1; i <= 5; i++) {
        let q = surface(a[0] + ((b[0] - a[0]) * i) / 5, a[1] + ((b[1] - a[1]) * i) / 5, 0.058);
        rod(p, q, 0.016, rubber, 4);
        p = q;
      }
    }
  }
  box(0, 0.88, -end * 36.92, 1.08, 0.64, 0.18, rubber);
  rod([0, 0.91, -end * 36.9], [0, 0.91, -end * 37.45], 0.176, steel, 10);
  box(0, 0.91, -end * 37.45, 0.64, 0.41, 0.19, 0x353942);
  rod([0, 0.91, -end * 37.54], [0, 0.91, -end * (high ? 37.594 : 37.6)], 0.135, rubber, 12);
  if (high) {
    rod([0, 0.91, -end * 37.59], [0, 0.91, -end * 37.598], 0.104, steel, 14);
    rod([0, 0.91, -end * 37.591], [0, 0.91, -end * 37.6], 0.081, 0x0d1118, 14);
  }
  if (high)
    for (let s of [-1, 1]) {
      box(0.43 * s, 0.95, -end * 37.4, 0.15, 0.265, 0.19, rubber);
      rod([0.43 * s, 0.84, -end * 37.4], [0.245 * s, 0.65, -end * 37.08], 0.038, steel);
    }
  for (const s of [-1, 1])
    quad(
      [0, 0.15, -end * 36.99],
      [1.34 * s, 0.2, -end * 36.38],
      [1.29 * s, 0.49, -end * 36.31],
      [0, 0.49, -end * 36.85],
      0x383c46,
    );
}
