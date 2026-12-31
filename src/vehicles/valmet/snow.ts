import * as T from 'three';
import { batch } from '../artic/geometry.js';
import type { Materials } from '../artic/finishes.js';
import { drift } from '../../core/random.js';

const snow = 0xf4f7fa, ice = 0x93a7b3;
/** Where the face of the nose stands, and the front of the rubber pad on the bumper, in metres from the middle of an end section. */
const FACE = 4.855, PAD = 5.034;
const TOP = 0.796;

/** What a winter day leaves on the bumper of an old tram: a rounded heap of snow, and on some trams the icicles that its melting water made. */
export function bumperSnow(parent: T.Group, materials: Materials, t: number, seed: number) {
  const heap = new T.Group(), b = batch(heap, materials), columns = 61, rows = 9;
  heap.name = 'Bumper snow';
  const high = (x: number) => (0.03 + 0.05 * drift(x * 2.3 + seed, 7) + 0.012 * drift(x * 11 + seed, 3)) * Math.min(1, (0.77 - Math.abs(x)) * 9);
  b.grid(snow, columns, rows, (i, j) => {
    const x = ((i / (columns - 1)) * 2 - 1) * 0.765, f = j / (rows - 1);
    // It leans on the nose and rolls over the edge of the pad.
    const z = FACE + (PAD + 0.008 - FACE) * Math.sin((f * Math.PI) / 2), y = TOP - 0.022 * f ** 6 + Math.max(0, high(x)) * Math.sqrt(1 - f * f) * (1 + 0.25 * (1 - f));
    return [x, y, t * z];
  });
  if (seed % 3 === 0) for (let n = 0; n < 8; n++) {
    const x = -0.52 + n * 0.145 + 0.07 * drift(n * 3.1 + seed, 5), long = 0.13 + 0.2 * drift(n * 5.7, seed), thick = 0.008 + 0.006 * drift(n * 1.9, seed + 4);
    b.grid(ice, 9, 12, (i, j) => {
      const f = j / 11, a = (i / 8) * Math.PI * 2, r = thick * (1 - f) ** 0.7 * (1 + 0.22 * Math.sin(f * 23 + n));
      return [x + r * Math.cos(a), TOP - 0.03 - long * f, t * (PAD + 0.006 + r * Math.sin(a))];
    });
  }
  b.finish();
  parent.add(heap);
  return heap;
}
