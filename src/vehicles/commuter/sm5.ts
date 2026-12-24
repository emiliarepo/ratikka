import type { Vertex } from './batch.js';
import { lilac, pearl, rubber, slate, steel, violet } from './cab.js';
import { badge, doorPane, GLASS, LED, pane, plate, button, printSm5, SALOON, sign } from './finish.js';
import { pantograph } from './gear.js';
import { sm5Interior } from './interior.js';
import { panel } from './panel.js';
import { sm5Face, sm5Nose } from './sm5-face.js';
import { sm5Trim } from './saloon.js';
import type { TrainType } from './type.js';

const white = 0xffffff,
  sides = [-1, 1];
const DOORS = sm5Interior.doorCentres;

export const sm5Type: TrainType = {
  name: 'Sm5',
  room: sm5Interior,
  nose: sm5Nose,
  face: sm5Face,
  // One bogie carries both cars at every joint.
  bogies: { motor: [32.36], trailing: [17.55], shared: [0] },
  gap: { half: 0.302, depth: 0.67, fold: 0.119, ink: 0x41444a },
  lintel: 0.84,
  leaf: { ink: pearl, inside: 0xb7b9b8, frame: 0.497, glass: 0.417, pane: doorPane },
  print: { button, plate, paint: printSm5 },
  trim: sm5Trim,
  roof({ box, rod }, s, high) {
    for (const [z, len] of [
      [26, 6.8],
      [8, 3.4],
      [32, 2.6],
    ]) {
      box(0, 4.14, z * s, 2.29, 0.35, len, slate);
      box(0, 4.34, z * s, 2.19, 0.1, len - 0.09, steel);
      for (const side of [-1, 1]) {
        box(1.16 * side, 4.16, z * s, 0.05, 0.29, len - 0.21, rubber);
        if (high)
          for (let i = 0; i < 4; i++)
            box(1.19 * side, 4.055 + 0.064 * i, z * s, 0.025, 0.02, len - 0.19, steel);
      }
      if (high)
        for (const d of [-1, 1]) {
          let at = (z + d * len * 0.21) * s;
          rod([0, 4.387, at], [0, 4.4, at], 0.47, rubber, 16);
          for (let i = -3; i <= 3; i++) box(i * 0.116, 4.405, at, 0.036, 0.014, 0.87, steel);
        }
    }
    // The collector on the B half is raised. The opposite knuckle folds flat.
    pantograph({ box, rod }, s, s > 0);
  },
  body(body, { i, a, b, high }) {
    const { box, quad } = body;
    const z = (a + b) / 2,
      l = b - a;
    box(0, 3.59, z, 2.61, 1.13, l, 0x4c5059);
    const skirtStart = a + (i === 0 ? 3.7 : 1.55);
    const skirtEnd = b - (i === 3 ? 3.7 : 1.55);
    box(0, 0.48, (skirtStart + skirtEnd) / 2, 2.94, 0.22, skirtEnd - skirtStart, slate);
    for (const [from, to] of [
      [a, skirtStart],
      [skirtEnd, b],
    ])
      box(0, 0.76, (from + to) / 2, 2.59, 0.18, to - from, rubber);
    for (const s of sides) {
      const face = panel(body, s, high);
      // Extruded shoulders at the eaves and continuous raised belt.
      const section = [
        [1.46, 0.39],
        [1.566, 0.69],
        [1.566, 1.03],
        [1.587, 1.19],
        [1.587, 3.85],
        [1.55, 4.04],
        [1.47, 4.19],
        [1.31, 4.27],
        [0, 4.27],
      ];
      for (let j = 1; j < section.length; j++) {
        const [x, y] = section[j - 1],
          [u, v] = section[j];
        if (j === 1) {
          quad(
            [s * x, y, skirtStart],
            [s * x, y, skirtEnd],
            [s * u, v, skirtEnd],
            [s * u, v, skirtStart],
            slate,
          );
          continue;
        }
        if (j <= 4) continue;
        quad([s * x, y, a], [s * x, y, b], [s * u, v, b], [s * u, v, a], j > 6 ? steel : pearl);
      }
      let start = a;
      for (let end of [...DOORS.filter((d) => d > a && d < b).map((d) => d - 0.713), b]) {
        let center = (start + end) / 2,
          w = end - start;
        face(1.587, center, 0.68, w, 3.17, pearl);
        face(1.59, center, 0.665, w, 0.363, slate);
        if (high)
          for (let k = 0; k < Math.floor(w / 1.5); k++) {
            const seam = start + 0.18 + 1.5 * k;
            face(1.592, seam, 0.68, 0.009, 0.334, 0x35414c);
            face(1.592, seam + 0.12, 0.93, 0.091, 0.022, steel);
          }
        face(1.593, center, 1.19, w, 0.019, steel);
        const tip = i === 0 && start === a ? -1 : i === 3 && end === b ? 1 : 0;
        face(1.592, center - tip * 0.36, 1.29, w - 0.72 * Math.abs(tip), 1.69, violet);
        face(1.594, center - tip * 0.97, 1.42, w - 1.94 * Math.abs(tip), 1.44, 0x464550);
        if (tip) {
          const arc = (j: number, d: number): Vertex => [
            s * 1.592,
            2.135 + d * 0.845 * Math.sin((j * Math.PI) / 24),
            tip * (sm5Nose.join - 0.72 + 0.65 * Math.cos((j * Math.PI) / 24)),
          ];
          for (let j = 0; j < 12; j++) quad(arc(j, -1), arc(j, 1), arc(j + 1, 1), arc(j + 1, -1), violet);
          face(1.595, tip * 32.88, 1.55, 1.04, 0.305, white, 0, badge);
          face(1.595, tip * 32.89, 2.13, 0.77, 0.62, 0x77296b, 0, undefined, 0.112);
          face(1.597, tip * 32.89, 2.15, 0.735, 0.58, violet, 0, undefined, 0.1);
          face(1.599, tip * 32.89, 2.52, 0.46, 0.042, 0x712469);
        }
        const count = Math.round((w - Math.abs(tip) * 1.94) / 1.64),
          pitch = (w - Math.abs(tip) * 1.94) / count;
        for (let k = 0; k < count; k++) {
          const at = center - tip * 0.97 + (k + 0.5 - count / 2) * pitch;
          const raised = Math.abs(at) > 28 || (Math.abs(at) > 15.52 && Math.abs(at) < 19.48);
          const y = raised ? 1.86 : 1.5,
            h = raised ? 0.93 : 1.05;
          // The second window from the door: the open leaf stands in front of the first.
          const board = Math.abs(at) > 30.31 || (Math.abs(at) > 7.24 && Math.abs(at) < 8.7);
          face(1.596, at, y, pitch - 0.23, h, rubber, 0, undefined, 0.073);
          face(1.599, at, y + 0.044, pitch - 0.315, h - 0.086, white, SALOON, pane, 0.039);
          if (board) face(1.603, at, 2.555, pitch - 0.26, 0.213, white, LED, sign);
          if (high) face(1.601, at, y + 0.055, pitch - 0.33, 0.013, steel);
        }
        start = end + 1.426;
      }
      face(1.591, z, 3.33, l, 0.123, violet);
      face(1.591, z, 3.453, l, 0.096, lilac);
      if (i === 0 || i === 3) {
        const at = i === 0 ? -26.8 : 26.8;
        for (const d of sides) {
          face(1.58, at + d * 1.26, 3.825, 2.46, 0.332, slate);
          face(1.584, at + d * 1.26, 3.85, 2.39, 0.271, rubber);
          if (high)
            for (let k = 0; k < 8; k++) face(1.586, at + d * 1.26, 3.862 + 0.033 * k, 2.37, 0.014, steel);
        }
      }
      face(1.591, z, 3.73, l, 0.018, steel);
      for (const d of [a + 0.014, b - 0.014]) face(1.597, d, 0.67, 0.024, 3.26, rubber);
    }
  },
};
