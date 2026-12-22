import type { Batch, Rect, Vertex } from './batch.js';
import type { NoseShape, TrainType } from './type.js';
import { Vector3 } from 'three';

type Level = number | ((f: number) => number);

export const pearl = 0xf5f4f1,
  violet = 0x9b358a,
  lilac = 0xc36cb6,
  slate = 0x475462,
  rubber = 0x181e26,
  steel = 0x88939c;

/** A moulded nose. t runs from the centreline (0) over the shoulder (1) to the car seam (2). */
export function shell({ quad }: Pick<Batch, 'quad'>, shape: NoseShape, end: number, high: boolean) {
  // Horizontal stations run from the centreline over the shoulder to
  // the car seam. The crown falls away across the last 28 cm of roof.
  function surface(t: number, y: number, offset = 0): Vertex {
    const a = Math.abs(t),
      angle = (Math.max(0, a - 1) * Math.PI) / 2;
    const rake = shape.rake * Math.max(0, y - 1.6) ** 2 + 0.13 * Math.max(0, 1.42 - y);
    const taper = shape.shoulder(y) + Math.max(0, 1 - y) * 0.17;
    const width = 0.85 + 0.16 * Math.min(1, Math.max(0, y - 1.6)) - 0.45 * taper;
    const x = a <= 1 ? a * width : width + (1.6 - taper - width) * Math.sin(angle);
    const nose = shape.tip - rake - 0.13 * Math.min(1, a) ** 2;
    const z = shape.join + (nose - shape.join) * shape.plan(angle);
    return [end * Math.sign(t) * (x + offset * Math.sin(angle)), y, -end * (z + offset * Math.cos(angle))];
  }
  /** The way the shell faces at a place. */
  function normal(t: number, y: number) {
    const u = new Vector3(...surface(t + 0.001, y)).sub(new Vector3(...surface(t - 0.001, y)));
    const v = new Vector3(...surface(t, y + 0.001)).sub(new Vector3(...surface(t, y - 0.001)));
    return u.cross(v).normalize();
  }
  function ribbon(t0: number, t1: number, lo: Level, hi: Level, ink: number, off = 0, kind = 0, map?: Rect, steps = high ? 12 : 10) {
    for (let i = 0; i < steps; i++) {
      const a = i / steps,
        b = (i + 1) / steps;
      const at = (f: number, y: Level) => surface(t0 + (t1 - t0) * f, typeof y === 'function' ? y(f) : y, off);
      // Share the moulded shell normal across the decal and glazing boundaries.
      const lean = (f: number, level: Level) => normal(t0 + (t1 - t0) * f, typeof level === 'function' ? level(f) : level);
      quad(
        at(b, lo),
        at(a, lo),
        at(a, hi),
        at(b, hi),
        ink,
        kind,
        map && [map[0] + map[2] * (1 - b), map[1], map[2] / steps, map[3]],
        [lean(b, lo), lean(a, lo), lean(a, hi), lean(b, hi)],
      );
    }
  }
  return { surface, normal, ribbon };
}
export type Shell = ReturnType<typeof shell>;

/** The automatic coupler, further out than on the Sm5 by `out`. */
export function coupler({ rod, box }: Pick<Batch, 'rod' | 'box'>, end: number, high: boolean, out = 0) {
  box(0, 0.88, -end * (36.92 + out), 1.08, 0.64, 0.18, rubber);
  rod([0, 0.91, -end * (36.9 + out)], [0, 0.91, -end * (37.45 + out)], 0.176, steel, 10);
  box(0, 0.91, -end * (37.45 + out), 0.64, 0.41, 0.19, 0x353942);
  rod([0, 0.91, -end * (37.54 + out)], [0, 0.91, -end * ((high ? 37.594 : 37.6) + out)], 0.135, rubber, 12);
  if (high) {
    rod([0, 0.91, -end * (37.59 + out)], [0, 0.91, -end * (37.598 + out)], 0.104, steel, 14);
    rod([0, 0.91, -end * (37.591 + out)], [0, 0.91, -end * (37.6 + out)], 0.081, 0x0d1118, 14);
  }
  if (high)
    for (let s of [-1, 1]) {
      box(0.43 * s, 0.95, -end * (37.4 + out), 0.15, 0.265, 0.19, rubber);
      rod([0.43 * s, 0.84, -end * (37.4 + out)], [0.245 * s, 0.65, -end * (37.08 + out)], 0.038, steel);
    }
}

export function cab(batch: Batch, end: number, high: boolean, type: TrainType) {
  type.face(batch, shell(batch, type.nose, end, high), end, high);
}
