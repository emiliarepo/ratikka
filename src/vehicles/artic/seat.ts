import { Vector3, type Vector3Tuple } from 'three';
import { initialLevel } from '../../render/levels.js';
import type { Batch } from './geometry.js';

/** Metres across and along to the edge of a pad, the radius of its corners, how thick it is, and points down each long side that follow its curve. */
export interface Pad { across: number; along: number; corner: number; thick: number; bends?: number }
type Ring = readonly [inset: number, lift: number, shade: number];
const fine = !initialLevel.compact;
// Low sun through the windows shows every fold of a face.
const sharp = initialLevel.passes === 3;
const turns = fine ? 4 : 2;
// From the back of a pad over its rim to the middle of its face.
export const padded: readonly Ring[] = fine
  ? [[0.012, 0, 0.42], [0.002, 0.2, 0.58], [0, 0.48, 0.82], [0.006, 0.75, 0.94], [0.019, 0.93, 1], [0.055, 1, 1],
    ...(sharp ? ([[0.12, 1, 1]] as const) : []), [1, 1, 1]]
  : [[0.01, 0, 0.45], [0, 0.45, 0.84], [0.02, 0.95, 1], [1, 1, 1]];
export const moulded: readonly Ring[] = fine
  ? [[0.012, 0, 0.62], [0, 0.45, 0.84], [0.02, 1, 1], [1, 1, 1]]
  : [[0.01, 0, 0.62], [0, 0.4, 0.86], [1, 1, 1]];

/** A rectangle with round corners, `inset` metres inside of the edge, anticlockwise. */
export function outline({ across, along, corner, bends = 0 }: Pad, inset: number, steps = turns): [u: number, v: number][] {
  // The last ring closes to a line.
  const within = Math.min(inset, across, along);
  const r = Math.min(Math.max(0, corner - within), across - within, along - within), a = across - within - r, b = along - within - r;
  const points: [number, number][] = [];
  for (let k = 0; k < 4; k++) {
    for (let j = 0; j <= steps; j++) {
      const angle = ((k + j / steps) * Math.PI) / 2;
      points.push([(k % 3 ? -1 : 1) * a + r * Math.cos(angle), (k < 2 ? 1 : -1) * b + r * Math.sin(angle)]);
    }
    // The middle of the upper and the lower edge, for pads that wrap around the sitter. A phone goes straight across.
    if (!(k % 2)) { if (fine) points.push([0, (k ? -1 : 1) * (b + r)]); }
    else for (let j = 1; j <= bends; j++) points.push([(k > 1 ? 1 : -1) * (a + r), (k > 1 ? -1 : 1) * b * (1 - (2 * j) / (bends + 1))]);
  }
  return points;
}

export function pad({ grid }: Batch, color: number, shape: Pad, rings: readonly Ring[], place: (u: number, v: number, w: number) => Vector3Tuple) {
  const rows = rings.map(([inset]) => outline(shape, inset, rings === moulded ? Math.min(turns, 3) : fine && shape.corner > 0.08 ? 6 : turns));
  grid(color, rows[0].length, rings.length, (i, j) => {
    const [u, v] = rows[j][i], [, lift, shade] = rings[j];
    return [...place(u, v, lift * shape.thick), shade];
  }, true, fine ? (i, j) => {
    const [u, v] = rows[j][i], near = 0.001;
    if (rings[j][1] < 1) return;
    const at = (a: number, b: number) => new Vector3(...place(u + a, v + b, shape.thick));
    return at(near, 0).sub(at(-near, 0)).cross(at(0, near).sub(at(0, -near))).toArray();
  } : undefined);
}

/** The headrest of a seat: its middle, half its height and its round corners. On Ultra it stands clear of the back on two stems. */
export const headrest = sharp ? { y: 1.552, along: 0.077, corner: 0.074, stem: 1.512 } : { y: 1.535, along: 0.1, corner: 0.084, stem: 1.47 };
/** So much thinner are the pads on Ultra, in metres. */
const thin = sharp ? 0.028 : 0;
/** The seats by the aisle and by the window: how far their middle is from that of the car, and half their width. */
export const places = [[0.495, 0.187], [0.904, 0.16]] as const;
const shell = 0xa7aeb0;
const back = 1.1025, top = headrest.y, bends = sharp ? 5 : fine ? 3 : 1;
/** How far behind the middle of its row the back of a seat is. */
const lean = (y: number) => 0.197 - thin + 0.095 * (y - 0.85);

/** How much narrower the back of a seat is at a height, as a share of its width at the cushion. */
export const TAPER = { from: 0.95, to: 1.4, by: sharp ? 0.17 : 0 } as const;
const narrow = (y: number) => 1 - TAPER.by * Math.max(0, Math.min(1, (y - TAPER.from) / (TAPER.to - TAPER.from)));

/** One seat in leather cloth with a round edge, a moulded shell behind it and an almost oval headrest. */
export function seat(b: Batch, color: number, side: number, [middle, half]: typeof places[number], z: number, facing: number) {
  const { surface, rod } = b, x = side * middle;
  const wrap = (u: number) => 0.026 * (u / half) ** 2;
  // Points run anticlockwise as seen from the side that shows.
  const front = (y: number, thicker: (y: number) => number) => (u: number, v: number, w: number): Vector3Tuple =>
    [x - facing * u * narrow(y + v), y + v, z + facing * (lean(y + v) - w * thicker(y + v) - wrap(u))];
  surface(5);
  pad(b, shell, { across: half + 0.011, along: 0.334, corner: 0.082, thick: 0.058 - thin, bends }, moulded, (u, v, w) =>
    [x + facing * u * narrow(1.085 + v), 1.085 + v, z + facing * (lean(1.085 + v) - 0.02 + w - wrap(u))]);
  pad(b, shell, { across: 0.144, along: sharp ? 0.07 : 0.093, corner: sharp ? 0.068 : 0.078, thick: 0.03 }, moulded, (u, v, w) =>
    [x + facing * u, top + v, z + facing * (0.288 + w)]);
  surface(2);
  // The back swells towards the small of the back.
  pad(b, color, { across: half, along: 0.3025, corner: 0.07, thick: 0.082 - thin, bends }, padded,
    front(back, (y) => 1 + 0.27 * Math.exp(-(((y - 0.985) / 0.13) ** 2))));
  pad(b, color, { across: 0.15, along: headrest.along, corner: headrest.corner, thick: 0.1 - 1.3 * thin }, padded, (u, v, w) =>
    [x - facing * u, top + v, z + facing * (0.3 - w - 0.5 * u * u)]);
  // The cushion rolls down in front of the knees.
  pad(b, color, { across: half, along: 0.197, corner: 0.056, thick: 0.107 - thin }, padded, (u, v, w) =>
    [x - facing * u, 0.757 + thin + w * (1 - 0.16 * Math.max(0, (-0.1 - v) / 0.097) ** 2), z + facing * (v - 0.047)]);
  surface(4);
  for (const u of [-0.061, 0.061])
    rod(0xb3c2ca, [x + u, 1.391, z + facing * 0.246], [x + u, headrest.stem, z + facing * 0.262], sharp ? 0.0085 : 0.011, 'paint', sharp ? 20 : 5);
}
