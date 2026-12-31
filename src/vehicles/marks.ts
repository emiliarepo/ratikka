import type { Shape } from '../render/models.js';
import { ao, type Batch } from './artic/geometry.js';

/** One place that hands, bags or shoes have rubbed, as a line on a wall: along the car and up. `half` is half its width. */
interface Mark { from: [z: number, y: number]; to: [z: number, y: number]; half: number; strong: number }
/** Where such lines lie. They stay within `z` and `y` and lean this far, in radians, to both sides of level or, with `up`, of upright. */
export interface Rubbed {
  z: [number, number];
  y: [number, number];
  count: number;
  long: number;
  half: number;
  strong: number;
  up?: boolean;
  lean?: number;
}

/** A row of numbers from 0 to 1, the same for the same seed. */
function row(seed: number) {
  let now = (seed * 7919 + 101) % 2147483647;
  return () => (now = (now * 16807) % 2147483647) / 2147483647;
}

export function marksOn(places: readonly Rubbed[], seed: number): Mark[] {
  const luck = row(seed);
  luck();
  return places.flatMap(({ z, y, count, long, half, strong, up, lean = 0.2 }) => Array.from({ length: count }, (): Mark => {
    // Most are short and faint.
    const reach = long * (0.25 + 0.75 * luck() ** 2) / 2, turn = (luck() - 0.5) * 2 * lean + (up ? Math.PI / 2 : 0), wide = half * (0.6 + 0.4 * luck());
    const dz = Math.cos(turn) * reach, dy = Math.sin(turn) * reach;
    // All of its width stays on the sheet, too.
    const inside = (x: number, [a, b]: [number, number]) => Math.min(b - wide, Math.max(a + wide, x));
    const at = inside(z[0] + (z[1] - z[0]) * luck(), z), high = inside(y[0] + (y[1] - y[0]) * luck(), y);
    return {
      from: [inside(at - dz, z), inside(high - dy, y)], to: [inside(at + dz, z), inside(high + dy, y)],
      half: wide, strong: strong * (0.35 + 0.65 * luck()),
    };
  })).filter(({ from, to }) => Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.004);
}

/** How strong a mark is along its way. Its ends and both its sides have the colour of the sheet, so it needs no blending. */
const FADE = [[0, 0], [0.3, 1], [0.65, 0.7], [1, 0]] as const;
function pointOf({ from, to, half, strong }: Mark, i: number, j: number) {
  const [t, k] = FADE[j], dz = to[0] - from[0], dy = to[1] - from[1], wide = (half * (i - 1)) / Math.hypot(dz, dy);
  return { z: from[0] + dz * t - dy * wide, y: from[1] + dy * t + dz * wide, k: i === 1 ? k * strong : 0 };
}

/** The marks as a shape of a model, on a wall that lies `out` metres from the middle at each height. Their `wear` is how strong they are. */
export function markedShape(marks: readonly Mark[], out: (y: number) => number, material: number): Shape {
  const points = marks.length * 12, position = new Float32Array(3 * points), normal = new Float32Array(3 * points), wear = new Uint8Array(points), index: number[] = [];
  marks.forEach((mark, m) => {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) {
      const at = m * 12 + j * 3 + i, { z, y, k } = pointOf(mark, i, j);
      position.set([out(y), y, z], 3 * at);
      normal[3 * at] = 1;
      wear[at] = 255 * k;
      if (i && j) index.push(at - 4, at - 3, at - 1, at - 1, at - 3, at);
    }
  });
  return { position, normal, wear, index: Uint16Array.from(index), open: new Uint8Array(points).fill(255), material: new Uint8Array(points).fill(material) };
}

/** The marks on a sheet of `color` in the code, which hangs at `x` from `foot` to `top`. `tone` is how bright the paint is where it is rubbed. */
export function drawMarks(b: Batch, marks: readonly Mark[], x: number, color: number, tone: number, [foot, top]: [number, number]) {
  for (const mark of marks) b.grid(color, 3, 4, (i, j) => {
    const { z, y, k } = pointOf(mark, i, j), t = (y - foot) / (top - foot);
    // The shade of the sheet is known at its foot and its top only.
    return [x, y, z, ((ao(foot) * (1 - t) + ao(top) * t) / ao(y)) * (1 + (tone - 1) * k)];
  });
}
