import type {Batch, Rect} from './batch.js'

/** Upright rectangles on one side of the car, with cut corners in the detailed model. */
export function panel(buf: Batch, s: number, high: boolean) {
  return (x: number, z: number, y: number, w: number, h: number, ink: number, kind?: number, map?: Rect, r = 0) => {
    function band(a: number, b: number, wa: number, wb: number) {
      const u: Rect | undefined = map && [map[0], map[1] + map[3] * (1 - b / h), map[2], (map[3] * (b - a)) / h];
      buf.quad(
        [s * x, y + a, z + s * wa],
        [s * x, y + a, z - s * wa],
        [s * x, y + b, z - s * wb],
        [s * x, y + b, z + s * wb],
        ink,
        kind,
        u,
      );
    }
    const half = w / 2;
    if (!r || !high) return band(0, h, half, half);
    band(0, r * 0.3, half - r, half - 0.29 * r);
    band(r * 0.3, r, half - 0.29 * r, half);
    band(r, h - r, half, half);
    band(h - r, h - r * 0.3, half, half - 0.29 * r);
    band(h - r * 0.3, h, half - 0.29 * r, half - r);
  };
}

/** Half an upright oval on one side of the car, from the line at z towards dir. */
export function halfOval(buf: Batch, s: number, high: boolean) {
  return (x: number, z: number, dir: number, y: number, w: number, h: number, ink: number, kind?: number, map?: Rect) => {
    const steps = high ? 12 : 6;
    const at = (k: number) => {
      const up = (1 - Math.cos((k * Math.PI) / steps)) / 2;
      return [up, w * Math.sin((k * Math.PI) / steps)] as const;
    };
    for (let k = 0; k < steps; k++) {
      const [lo, a] = at(k),
        [hi, b] = at(k + 1);
      const u: Rect | undefined = map && [map[0], map[1] + map[3] * (1 - hi), map[2], map[3] * (hi - lo)];
      buf.quad([s * x, y + h * lo, z + dir * a], [s * x, y + h * lo, z], [s * x, y + h * hi, z], [s * x, y + h * hi, z + dir * b], ink, kind, u);
    }
  };
}
