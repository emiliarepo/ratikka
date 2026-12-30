import { CHECKS } from '../saloon/fabric.js';
import { Vector3 } from 'three';
import type { Batch } from './batch.js';
import { rubber, steel } from './cab.js';
import { GLASS, LED, SALOON } from './finish.js';
import { pantograph } from './gear.js';
import { sm2Interior, type Window } from './interior.js';
import { panel } from './panel.js';
import { button, doorPane, fleet, pane, printSm2, sign } from './sm2-print.js';
import { belt, crown, eaves, green, halfWidth, roof, sill, skirt, sm2Face, sm2Nose, white } from './sm2-face.js';
import type { TrainType } from './type.js';

const door = 0.713,
  bottom = 0.74,
  low = 0.58;
const windows = sm2Interior.windows as readonly Window[];
const arch = [eaves, 3.2, 3.35, 3.5, 3.64, 3.76, 3.85, 3.9, crown];

/** A box on the roof whose ends slope. `rise` is the length of a slope. */
function hood({ quad, box }: Batch, z: number, long: number, half: number, base: number, top: number, rise: number, high: boolean) {
  const ink = 0x7b8082,
    [a, b] = [z - long / 2, z + long / 2];
  for (const [end, d] of [[a, 1], [b, -1]])
    quad([-half, base, end], [half, base, end], [half * 0.8, top, end + d * rise], [-half * 0.8, top, end + d * rise], ink);
  quad([-half * 0.8, top, a + rise], [half * 0.8, top, a + rise], [half * 0.8, top, b - rise], [-half * 0.8, top, b - rise], ink);
  for (const s of [-1, 1]) {
    quad([s * half, base, a], [s * half, base, b], [s * half * 0.8, top, b - rise], [s * half * 0.8, top, a + rise], ink);
    // Slats along the side.
    if (high) for (let i = 1; i < 4; i++) {
      const f = i / 4;
      box(s * half * (1 - 0.2 * f), base + (top - base) * f, z, 0.03, 0.025, (long - 2 * rise) * 0.9, 0x3e4447);
    }
  }
}

export const sm2Type: TrainType = {
  name: 'Sm2',
  room: sm2Interior,
  nose: sm2Nose,
  face: sm2Face,
  // One car has all the motors, but every wheel is of the same size.
  bogies: { motor: [3.86, 22.76], trailing: [], shared: [] },
  gap: { half: 0.24, depth: 0.56, fold: 0.1, ink: 0x2b2e30, top: 3.5 },
  leaf: {
    ink: green, inside: 0xa43450, frame: 0.21, glass: 0.16, pane: doorPane,
    slots: { apart: 0.29, y: 2.02, h: 0.76 },
    bands: [{ y: 0.612, h: sill - 0.612, ink: skirt }, { y: belt + 0.05, h: 0.12, ink: white }],
  },
  print: { button, paint: printSm2 },
  trim: {
    cushion: 0x4a8a5a, cushionSide: 0x376b45, fabric: 0x427d51, headrest: 0x4a8a5a, headrestEdge: 0x8d9391, weave: CHECKS,
    floor: 0x9aa79b, partition: 0xe6ddb0, wall: 0xecebe4, frame: 0x3a3f41, handles: [-0.295, 0.745], legs: [-0.745, 0.745],
    rails: [-0.095, 0.546], screens: [-0.2, 0.68], passage: [-0.344, 0.783], strips: true, light: 0xffeac8, shelves: true,
  },
  roof(b, s, high) {
    for (const z of sm2Interior.doorCentres) if (z * s > 0) hood(b, z, 1.35, 0.95, 3.72, 4.17, 0.24, high);
    // The fans behind the cab.
    hood(b, 24.0 * s, 2.3, 0.72, 3.8, 4.3, 0.5, high);
    if (s < 0) return;
    // Only the motor car has a collector, at its inner end. It stands on insulators.
    pantograph(b, s, true, -14.35);
    for (const z of [0.95, 3.05]) for (const x of [-0.57, 0.57]) b.rod([x, 3.7, -z], [x, 4.27, -z], 0.075, 0x6d3a33, high ? 8 : 5);
    if (high) for (let i = 0; i < 5; i++) b.rod([0.35, 3.8, -4.1 - i * 0.28], [0.35, 4.2, -4.1 - i * 0.28], 0.09, 0x33383a, 8);
  },
  body(body, { i, a, b, high }) {
    const { box, quad } = body,
      out = i ? 1 : -1,
      l = b - a;
    box(0, 0.86, (a + b) / 2, 2.9, 0.2, l, rubber);
    // Equipment between the bogies hangs clear of the skirt.
    for (const [z, w] of [[8.3, 2.6], [12.9, 4.4], [17.6, 2.8]]) box(0, 0.56, out * z, 2.3, 0.44, w, 0x24282b);
    for (const s of [-1, 1]) {
      const face = panel(body, s, high);
      const lean = (y: number) => new Vector3(s, (halfWidth(y - 0.02) - halfWidth(y)) / 0.02, 0).normalize();
      for (let k = 1; k < arch.length; k++) {
        const [y, v] = [arch[k - 1], arch[k]],
          [x, u] = [y, v].map((h) => s * Math.min(1.587, halfWidth(h)));
        quad([x, y, a], [x, y, b], [u, v, b], [u, v, a], roof, 0, undefined, [lean(y), lean(y), lean(v), lean(v)]);
      }
      let start = a;
      const doors = sm2Interior.doorCentres.filter((d) => d > a && d < b);
      for (const to of [...doors.map((d) => d - door), b]) {
        const mid = (start + to) / 2,
          w = to - start;
        face(1.587, mid, bottom, w, sill - bottom, skirt);
        face(1.587, mid, sill, w, belt - sill, green);
        face(1.587, mid, belt, w, eaves - belt, white);
        if (high) face(1.5885, mid, sill - 0.006, w, 0.012, 0x2f3437);
        start = to + 2 * door;
      }
      for (const d of doors) {
        face(1.587, d, 3.01, 2 * door, eaves - 3.01, white);
        for (const dir of [-1, 1]) {
          // The skirt comes down to the step beside a door.
          const at = (y: number, off: number) => [s * 1.587, y, d + dir * (door + off)] as const;
          quad(at(bottom, 0), at(low, 0), at(low, 0.2), at(bottom, 1.1), skirt);
          // The button for the doors, and blue signs.
          if (high) {
            face(1.592, d + dir * 0.86, 1.5, 0.13, 0.13, 0x2a2e30);
            face(1.595, d + dir * 0.86, 1.535, 0.05, 0.05, 0xb52a26, 0, undefined, 0.02);
            face(1.592, d + dir * 0.86, 2.34, 0.13, 0.2, 0x2a4f9e);
          }
        }
      }
      for (const [k, { at, width }] of windows.entries()) {
        if (at < a || at > b) continue;
        face(1.593, at, 1.88, width, 0.92, rubber, 0, undefined, 0.13);
        face(1.596, at, 1.925, width - 0.09, 0.83, 0xffffff, SALOON, pane, 0.1);
        // The top of every second window opens.
        const n = k < windows.length / 2 ? windows.length - 1 - k : k;
        if (high && n % 2 === 0 && width > 1) face(1.598, at, 2.49, width - 0.09, 0.04, 0xa7abaa);
        // The first one behind the outer door shows where the train goes.
        if (Math.abs(at) === 20) {
          face(1.599, at, 2.56, 1.06, 0.18, rubber);
          face(1.602, at, 2.57, 0.96, 0.15, 0xffffff, LED, sign);
        }
      }
      // The driver's window has two panes in a black frame, with the number of the car below it.
      face(1.592, out * 24.66, 2.13, 0.94, 0.88, 0x14181a);
      for (const d of [-0.215, 0.215]) face(1.595, out * 24.66 + d, 2.2, 0.38, 0.74, 0x26343a, GLASS);
      face(1.592, out * 24.66, 1.84, 0.62, 0.21, white, 0, fleet[i]);
      if (high) face(1.592, out * 24.2, bottom + 0.04, 0.5, 0.05, steel);
    }
  },
};
