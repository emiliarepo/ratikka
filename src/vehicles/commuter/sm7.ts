import { TWILL } from '../saloon/fabric.js';
import { rubber, slate, steel } from './cab.js';
import type { Batch, Rect } from './batch.js';
import { GLASS, LED, SALOON } from './finish.js';
import { pantograph } from './gear.js';
import { sm7Interior, type Window } from './interior.js';
import { panel } from './panel.js';
import { button, doorPane, fleet, livery, logoOnGreen, logoOnWhite, pane, printSm7, sign } from './sm7-print.js';
import { black, green, grey, sm7Face, sm7Nose } from './sm7-face.js';
import type { Car, TrainType } from './type.js';

const white = 0xffffff,
  under = 0x24272a;
// Painted wall from the sill to the eaves. The wheels cut into it from below.
const sill = 0.57,
  eaves = 3.52,
  arch = 1.0,
  lintel = 3.02,
  half = 0.713;
const wells = [
  [-49.75, -45.44],
  [-31.28, -26.86],
  [-24.6, -20.4],
  [-5.34, -1.14],
].flatMap(([a, b]) => [
  [a, b],
  [-b, -a],
]);

interface Band {
  from: number;
  to: number;
  ink?: number;
  /** Stripes that turn from green to white, or back. */
  fade?: 1 | -1;
}
// Along the wall as a passer-by reads it, from left to right. Both sides read alike.
const fades: Band[] = [
  { from: -48.65, to: -40.04, fade: 1 },
  { from: -37.35, to: -27.44, fade: -1 },
  { from: -24.39, to: -14.3, fade: 1 },
  { from: -11.7, to: -1.7, fade: -1 },
];
const half1 = fades,
  half2 = fades.map(({ from, to, fade }): Band => ({ from: -to, to: -from, fade: fade === 1 ? -1 : 1 })).reverse();
const bands: Band[] = [];
let at = -sm7Nose.join;
for (const fade of [...half1, ...half2]) {
  bands.push({ from: at, to: fade.from, ink: fade.fade === 1 ? green : white }, fade);
  at = fade.to;
}
bands.push({ from: at, to: sm7Nose.join, ink: green });

/** One side of a car in stripes, cut around its doors and wheels. */
function wall({ quad }: Batch, s: number, { a, b }: Car) {
  // Outside, left to right runs along -s z.
  const [first, last] = s > 0 ? [-b, -a] : [a, b];
  const doors = sm7Interior.doorCentres.map((z) => [z - half, z + half]);
  const cuts = [first, last, ...[...doors, ...wells].flat(), ...bands.flatMap((p) => [p.from, p.to])]
    .filter((v) => v >= first && v <= last)
    .sort((p, q) => p - q);
  const inside = (spans: number[][], v: number) => spans.some(([p, q]) => v > p && v < q);
  for (let i = 1; i < cuts.length; i++) {
    const l = cuts[i - 1],
      r = cuts[i],
      mid = (l + r) / 2;
    if (r - l < 1e-6) continue;
    const band = bands.find((p) => mid > p.from && mid < p.to)!;
    const low = inside(doors, mid) ? lintel : inside(wells, mid) ? arch : sill;
    let map: Rect | undefined;
    if (band.fade) {
      const [x, y, w, h] = livery,
        u = (v: number) => (v - band.from) / (band.to - band.from),
        v = (low - sill) / (eaves - sill);
      // Turned half round, green to white becomes white to green with the same slant.
      map =
        band.fade > 0
          ? [x + w * u(l), y, w * (u(r) - u(l)), h * (1 - v)]
          : [x + w * (1 - u(l)), y + h, -w * (u(r) - u(l)), -h * (1 - v)];
    }
    const x = s * (low === lintel ? 1.5885 : 1.587);
    quad([x, low, -s * l], [x, low, -s * r], [x, eaves, -s * r], [x, eaves, -s * l], band.ink ?? white, 0, map);
  }
}

const windows = sm7Interior.windows as readonly Window[];
// The middle one of three low windows shows where the train goes.
const boards = [-38.59, -12.87, 12.87, 38.59];

export const sm7Type: TrainType = {
  name: 'Sm7',
  room: sm7Interior,
  nose: sm7Nose,
  face: sm7Face,
  // Every car has two bogies of its own.
  bogies: { motor: [47.78], trailing: [28.96, 22.5, 3.24], shared: [] },
  gap: { half: 0.38, depth: 0.84, fold: 0.15, ink: 0x26282b },
  lintel: 0.16,
  leaf: { ink: green, inside: 0x1f4a42, frame: 0.42, glass: 0.33, pane: doorPane },
  print: { button, paint: printSm7 },
  trim: {
    cushion: 0x23493f, cushionSide: 0x1b3a33, fabric: 0x2f6266, headrest: 0xc7a67c, headrestEdge: 0x24433c, weave: TWILL,
    floor: 0xb8b7b2, partition: 0x23443c, wall: 0xd4d5d1, frame: 0xcdd0ce, handles: [-0.7, 0.7], legs: [-0.7, 0.7],
    rails: [-0.46, 0.46], screens: [-0.47, 0.47], passage: [-0.46, 0.46], strips: true, light: 0xfffaee, shelves: true, shell: 0xc9cbc8, tables: true,
  },
  roof({ box, rod, quad }, s, high) {
    // The black cap runs back from the windscreen and slopes down behind the driver's machine room.
    const cap = [
      [1.27, 3.955],
      [0.9, 4.3],
      [0, 4.34],
    ];
    for (const d of [-1, 1])
      for (let i = 1; i < cap.length; i++) {
        const [x, y] = cap[i - 1],
          [u, v] = cap[i];
        const z = (at: number) => -s * at;
        quad([d * x, y, z(sm7Nose.join)], [d * x, y, z(41.4)], [d * u, v, z(41.4)], [d * u, v, z(sm7Nose.join)], black);
        quad([d * x, y, z(41.4)], [d * x, 3.955, z(40)], [d * u, 4.03, z(40)], [d * u, v, z(41.4)], black);
      }
    for (const [z, len, top] of [
      [40.4, 1.1, 4.33],
      [37.4, 3.6, 4.15],
      [30.2, 0.6, 4.15],
      [18.4, 1.2, 4.26],
      [12.4, 3.6, 4.12],
      [5, 0.9, 4.16],
    ]) {
      box(0, (3.98 + top) / 2, z * s, 1.7, top - 3.98, len, slate);
      if (high) for (const d of [-1, 1]) box(d * 0.42, top + 0.006, z * s, 0.6, 0.014, len * 0.8, steel);
    }
    // One collector, on the third car. The roof is lower here than on the Sm5.
    if (s > 0) {
      for (const z of [21.8, 23.65]) box(0, 4.16, -z, 1.5, 0.2, 0.16, slate);
      pantograph({ box, rod }, s, true, 6.35);
    }
  },
  body(body, car) {
    const { box, quad } = body,
      { i, a, b, high } = car,
      z = (a + b) / 2,
      l = b - a;
    box(0, 3.5, z, 2.61, 0.9, l, 0x4c5059);
    // The dark edge under the floor, broken by the wheels.
    const cut = wells.filter(([p, q]) => q > a && p < b).sort((p, q) => p[0] - q[0]);
    let start = a;
    for (const [from, to] of [...cut, [b, b]]) {
      if (from > start) box(0, 0.49, (start + from) / 2, 3.1, 0.18, from - start, under);
      if (to > from) box(0, 0.93, (from + to) / 2, 2.9, 0.16, to - from, rubber);
      start = to;
    }
    for (const s of [-1, 1]) {
      const face = panel(body, s, high);
      wall(body, s, car);
      const eave = [
        [1.587, eaves],
        [1.5, 3.72],
        [1.27, 3.955],
        [0, 4.06],
      ];
      for (let j = 1; j < eave.length; j++) {
        const [x, y] = eave[j - 1],
          [u, v] = eave[j];
        quad([s * x, y, a], [s * x, y, b], [s * u, v, b], [s * u, v, a], grey);
      }
      for (const { at, width } of windows) {
        if (at < a || at > b) continue;
        const raised = sm7Interior.floorAt(at) > 0.85,
          y = raised ? 1.81 : 1.36,
          h = 0.92;
        face(1.59, at, y, width, h, rubber, 0, undefined, 0.11);
        face(1.593, at, y + 0.05, width - 0.1, h - 0.1, white, SALOON, pane, 0.08);
        if (boards.includes(at)) {
          face(1.596, at, y + 0.63, width - 0.14, 0.24, rubber);
          face(1.599, at, y + 0.67, 0.92, 0.15, white, LED, sign);
        }
      }
      const middle = i === 0 ? -38.7 : i === 3 ? 38.7 : Math.sign(z) * 12.87;
      face(1.592, middle, 2.55, 1.35, 0.61, white, 0, logoOnWhite);
      if (i === 0 || i === 3) {
        const end = i === 0 ? -1 : 1;
        // The driver's door window, the operator's name and the number of the unit.
        face(1.59, end * 49.42, 2.36, 0.5, 0.74, rubber, 0, undefined, 0.09);
        face(1.593, end * 49.42, 2.41, 0.41, 0.64, 0x1b2a33, GLASS, undefined, 0.07);
        face(1.592, end * 48.42, 2.29, 0.98, 0.44, white, 0, logoOnGreen);
        face(1.592, end * 48.9, 1.16, 0.62, 0.22, white, 0, fleet);
        for (const d of [0, 0.9]) face(1.52, end * (45.9 - d), 3.6, 0.76, 0.02, slate);
        if (high) for (let k = 0; k < 6; k++) face(1.5885, end * 38.7, 3.455 + k * 0.009, 0.1, 0.004, slate);
      }
      if (high) {
        face(1.5885, z, arch, l - 9.3, 0.008, 0x9fb8a8);
        // Rain strips above the doors.
        for (const door of sm7Interior.doorCentres)
          if (door > a && door < b) {
            face(1.594, door, 3.13, 3.2, 0.035, steel);
            face(1.592, door + 1.62, 0.76, 0.2, 0.08, 0xc04444);
          }
      }
    }
  },
};
