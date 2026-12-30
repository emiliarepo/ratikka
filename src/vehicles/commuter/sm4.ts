import { CHECKS } from '../saloon/fabric.js';
import { rubber, slate, steel } from './cab.js';
import { GLASS, LED, SALOON } from './finish.js';
import { pantograph } from './gear.js';
import { sm4Interior, type Window } from './interior.js';
import { panel } from './panel.js';
import { button, doorPane, fleet, mural, pane, printSm4, sign } from './sm4-print.js';
import { cream, green, skirt, sm4Face, sm4Nose, stripe } from './sm4-face.js';
import type { TrainType } from './type.js';

const white = 0xffffff,
  eaves = 3.42,
  door = 0.713;
const windows = sm4Interior.windows as readonly Window[];
// Huge letters cover the wall at both ends of each car, as far as the stairs.
const murals = [3.4, 7.4, 19.79, 23.79];

export const sm4Type: TrainType = {
  name: 'Sm4',
  room: sm4Interior,
  nose: sm4Nose,
  face: sm4Face,
  // Every car stands on two bogies, and the inner one has the motors.
  bogies: { motor: [4.09], trailing: [23.09], shared: [] },
  gap: { half: 0.34, depth: 0.76, fold: 0.135, ink: 0x2b2e30 },
  lintel: 0.02,
  leaf: { ink: green, inside: 0xc9ccc4, frame: 0.6, glass: 0.54, pane: doorPane, oval: true },
  print: { button, paint: printSm4 },
  trim: {
    cushion: 0x3f7f4c, cushionSide: 0x2f6239, fabric: 0x3a7546, headrest: 0x3f7f4c, headrestEdge: 0x2f6239, weave: CHECKS,
    floor: 0x7d7a78, partition: 0xd9d6c9, wall: 0xe9e5d8, frame: 0x2b2f31, handles: [-0.295, 0.745], legs: [-0.745, 0.745],
    rails: [-0.095, 0.546], screens: [-0.2, 0.68], passage: [-0.344, 0.783], strips: false, light: 0xffefd4, shelves: true,
  },
  roof({ box, rod }, s, high) {
    for (const [z, len, top] of [
      [20.4, 4.2, 4.37],
      [14, 5.6, 4.35],
      [8.4, 2.4, 4.37],
    ]) {
      box(0, 4.24, z * s, 1.7, 2 * (top - 4.24), len, 0x868a89);
      if (high) for (const d of [-1, 1]) box(d * 0.42, top + 0.006, z * s, 0.6, 0.014, len * 0.85, steel);
    }
    // Both cars have a collector at the inner end. One is up.
    pantograph({ box, rod }, s, s > 0, -11.6);
  },
  body(body, { i, a, b, high }) {
    const { box, quad } = body,
      z = (a + b) / 2,
      l = b - a,
      out = i ? 1 : -1;
    box(0, 3.5, z, 2.61, 0.9, l, 0x4c5059);
    // Equipment under the low floor, and a closed bottom over the bogies, where the floor is higher.
    box(0, 0.44, out * 13.59, 2.86, 0.3, 14.6, rubber);
    for (const [from, to] of [[0.34, 7.3], [19.9, sm4Nose.join]]) box(0, 0.86, (out * (from + to)) / 2, 2.59, 0.2, to - from, rubber);
    for (const s of [-1, 1]) {
      const face = panel(body, s, high);
      // Smoked panels lean over the eaves from the cab to the collector.
      for (const [[x, y], [u, v], ink] of [
        [[1.587, eaves], [1.56, 3.55], cream],
        [[1.56, 3.55], [1.36, 4.13], 0x7f8686],
        [[1.36, 4.13], [1.2, 4.22], 0xa9adaa],
        [[1.2, 4.22], [0, 4.29], 0xa9adaa],
      ] as const)
        quad([s * x, y, a], [s * x, y, b], [s * u, v, b], [s * u, v, a], ink);
      if (high) {
        // Frames between the panels, each a little out from the slope.
        const lean = (at: number, w: number, lo: number, hi: number, ink: number) => {
          const x = (y: number) => s * (1.566 - (0.2 * (y - 3.55)) / 0.58);
          quad([x(lo), lo, at - w / 2], [x(lo), lo, at + w / 2], [x(hi), hi, at + w / 2], [x(hi), hi, at - w / 2], ink);
        };
        for (let k = 0; k < 15; k++) lean(out * (6.6 + k * 1.2), 1.06, 3.62, 4.06, k % 4 === 2 ? 0x596062 : 0x3b4346);
      }
      let start = a;
      const doors = sm4Interior.doorCentres.filter((d) => d > a && d < b);
      for (const [n, to] of [...doors.map((d) => d - door), b].entries()) {
        const mid = (start + to) / 2,
          w = to - start,
          outer = n === (i ? 2 : 0),
          inner = n === (i ? 0 : 2);
        face(1.587, mid, 0.62, w, eaves - 0.62, cream);
        face(1.5885, mid, 0.62, w, 0.46, skirt);
        face(1.5885, mid, stripe[0], w, stripe[1] - stripe[0], green);
        if (outer || inner) {
          const [from, until] = outer ? murals.slice(2) : murals.slice(0, 2);
          face(1.59, (out * (from + until)) / 2, 1.08, until - from, eaves - 1.08, white, 0, mural);
        }
        if (high) {
          face(1.5915, mid, 1.075, w, 0.012, steel);
          for (let k = 1; k * 2.9 < w; k++) face(1.5915, start + k * 2.9, 0.62, 0.01, 0.45, 0x474c50);
        }
        start = to + 2 * door;
      }
      for (const d of doors) face(1.5885, d, 3.01, 2 * door, eaves - 3.01, cream);
      for (const { at, width } of windows) {
        if (at < a || at > b) continue;
        const raised = sm4Interior.floorAt(at) > 0.85,
          y = raised ? 1.84 : 1.48,
          h = raised ? 0.96 : 1.08;
        face(1.593, at, y, width, h, rubber, 0, undefined, 0.13);
        face(1.596, at, y + 0.045, width - 0.09, h - 0.09, white, SALOON, pane, 0.1);
        // The second window from a door shows where the train goes.
        if (Math.abs(at) === 12.75) {
          face(1.599, at, y + 0.82, width - 0.16, 0.19, rubber);
          face(1.602, at, y + 0.835, 1.02, 0.16, white, LED, sign);
        }
      }
      // Number of the unit by the cab, and the door for the driver.
      face(1.592, out * 24.02, 2.52, 0.36, 0.13, white, 0, fleet);
      face(1.592, out * 24.0, 1.12, 0.42, 0.24, 0x23282b, GLASS, undefined, 0.05);
    }
  },
};
