import * as T from 'three';
import { batch, doorButton, gasket, threshold, type Batch } from '../artic/geometry.js';
import { fleet, sign, type Materials } from '../artic/finishes.js';
import { equipment } from '../artic/running.js';
import { green, yellow, seal, steel, seam, end } from './ends.js';
import { centres, floorHeight, x34Spec as spec } from './spec.js';
import { jointHalf } from './interior.js';
import { letIn, type Opening } from '../saloon/sunlight.js';
import { follows } from '../saloon/daylit.js';
import { modelled } from '../../render/models.js';
import { drawMarks, marksOn } from '../marks.js';

/** Whether the daylight is followed through the room, which needs all that a rider sees to have a finish of the saloon. */
const lit = follows(), lining = lit ? 5 : 0;
type Door = (typeof spec.doors)[number];
export type Move = (open: number) => void;

/** Soft rubber turns grey over the years. */
const rubber = () => modelled() ? 0x4b5254 : seal;

function door(parent: T.Group, materials: Materials, low: boolean, d: Door, moves: Move[]) {
  const width = d.single ? d.width : d.width / 2;
  for (const dir of d.single ? [d.section === 0 ? 1 : -1] : [-1, 1]) {
    const leaf = new T.Group();
    leaf.name = 'Door';
    const b = batch(leaf, materials);
    const z = d.z + (d.single ? 0 : (dir * width) / 2);
    const frame = (color: number, x: number, y: number, length: number, height: number, depth: number) => {
      for (const s of [-1, 1]) {
        b.box(color, x, y, z + (s * (length - depth)) / 2, 0.046, height, depth);
        b.box(color, x, y + (s * (height - depth)) / 2, z, 0.046, depth, length - 2 * depth);
      }
    };
    const aged = low ? seal : rubber();
    frame(aged, 1.164, 1.48, width - 0.003, 2.25, 0.025);
    // The overlap on the trailing leaf closes the seam between the moving frames.
    if (!d.single && dir > 0) b.box(aged === seal ? seal : 0x05080a, 1.158, 1.48, d.z, 0.024, 2.243, 0.017);
    frame(yellow, 1.17, 1.48, width - 0.053, 2.2, 0.071);
    if (lit && !low) {
      // Riders see dark grey where the street sees yellow.
      b.surface(3);
      frame(0x43494c, 1.1685, 1.48, width - 0.053, 2.2, 0.0725);
      b.surface(0);
    }
    frame(seal, 1.16, 1.48, width - 0.195, 2.058, 0.064);
    // The black print of the pane, held by a narrow lip of rubber.
    if (aged !== seal) frame(aged, 1.163, 1.48, width - 0.195, 2.058, 0.013);
    const u = (width - 0.323) / 2;
    b.strip(
      0x243945,
      [
        [1.164, 0.515, z + u],
        [1.164, 0.515, z - u],
      ],
      [
        [1.164, 2.445, z + u],
        [1.164, 2.445, z - u],
      ],
      'glass',
    );
    gasket(b.strip, 1, 1.164, z, 2 * u, 0.515, 2.445, 0.032, low);
    b.box(steel, 1.207, 0.42, z, 0.012, 0.039, width - 0.072);
    b.box(seal, 1.153, 1.108, z, 0.042, 0.085, width - 0.26);
    const button = z - dir * (width / 2 - 0.133);
    doorButton(b, 1, 1.182, 1.108, button, low);
    if (!low && modelled()) {
      // Rings and bags have cut the yellow frame down to its dark primer, most of all where the leaf opens.
      const edge = width / 2 - 0.0275, stile = (way: number): [number, number] => way > 0 ? [z + edge - 0.068, z + edge - 0.003] : [z - edge + 0.003, z - edge + 0.068];
      drawMarks(b, marksOn([
        { z: stile(-dir), y: [0.75, 1.7], count: 5, long: 0.5, half: 0.022, strong: 0.25, up: true, lean: 0.02 },
        { z: stile(-dir), y: [0.62, 1.8], count: 22, long: 0.18, half: 0.0038, strong: 0.95, up: true, lean: 0.2 },
        { z: stile(dir), y: [0.55, 1.5], count: 9, long: 0.15, half: 0.0036, strong: 0.8, up: true, lean: 0.2 },
      ], Math.round((z + 20) * 100)), 1.1942, yellow, 0.3, [0.38, 2.58]);
    }
    b.finish();
    parent.add(leaf);
    moves.push((open) => {
      leaf.position.x = 0.112 * Math.min(1, open * 6);
      leaf.position.z = dir * (width + 0.018) * Math.max(0, (open - 0.16) / 0.84);
    });
  }
}

function windowBay(b: Batch, i: number, s: number, a: number, c: number, low: boolean, lights: Opening[]) {
  const z = (a + c) / 2,
    w = c - a;
  const panel = (color: number, y: number, top: number, x = 1.152, depth = 0.096) =>
    b.box(color, s * x, (y + top) / 2, z, depth, top - y, x < 1.1 ? w - 0.022 : w);
  b.livery(i !== 1);
  panel(green, 0.19, 1.103);
  b.livery(false);
  panel(yellow, 1.103, 1.172);
  panel(seal, 1.172, 1.29);
  panel(seal, 2.538, 2.692);
  const count = Math.max(1, Math.round(w / 1.76));
  for (let j = 0; j < count; j++) {
    const u = a + (w * j) / count,
      v = a + (w * (j + 1)) / count;
    const left = u + (j === 0 ? 0.092 : 0.057),
      right = v - (j === count - 1 ? 0.092 : 0.057);
    const edge = (y: number): T.Vector3Tuple[] => [
      [s * 1.186, y, s === 1 ? right : left],
      [s * 1.186, y, s === 1 ? left : right],
    ];
    b.strip(0x314654, edge(1.29), edge(2.538), 'glass');
    gasket(b.strip, s, 1.186, (left + right) / 2, right - left, 1.29, 2.538, 0.014, low);
    lights.push({ side: s, left: left + 0.05, right: right - 0.05, base: 1.34, top: 2.488 });
    if (!low) {
      b.surface(lining);
      b.box(lit ? 0xc9cac5 : 0xd0d5d4, s * 1.091, 1.238, (u + v) / 2, 0.093, 0.092, v - u - 0.005);
      b.box(lit ? 0xcfd0cb : 0xb4bdbe, s * 1.082, 2.579, (u + v) / 2, 0.104, 0.09, v - u - 0.005);
      b.surface(0);
    }
  }
  for (let j = 0; j <= count; j++) {
    const pos = j === 0 ? a + 0.046 : j === count ? c - 0.046 : a + (w * j) / count;
    b.box(seal, s * 1.15, 1.914, pos, 0.1, 1.248, j === 0 || j === count ? 0.092 : 0.114);
    if (low) continue;
    b.surface(lining);
    b.box(lit ? 0x9da19f : 0xb9c2c2, s * 1.089, 1.917, pos, 0.045, 1.21, 0.083);
    b.surface(0);
  }
  if (!low) {
    b.surface(5);
    panel(lit ? 0xc9cac5 : 0xe4e9e7, 0.373, 1.194, 1.087, 0.041);
    b.surface(lining);
    panel(0x243239, 0.379, 0.523, 1.055, 0.028);
    b.surface(0);
  }
}

/** An air intake in the edge of the roof: a frame, a black hollow behind it, and slats that slope down and out in front of that. */
function vent(b: Batch, s: number, z: number) {
  const long = 0.281, foot = 3.034, top = 3.268, skin = 1.1975, face = 1.2175;
  const line = (x: number, y: number): T.Vector3Tuple[] => [[s * x, y, z + s * long], [s * x, y, z - s * long]];
  b.strip(0x05080a, line(skin, foot), line(skin, top));
  for (let k = 0; k < 6; k++) {
    const y = foot + 0.012 + k * 0.037;
    b.strip(0x12181c, line(skin, y + 0.012), line(face - 0.003, y - 0.006));
    b.strip(0x8d989c, line(face - 0.003, y - 0.006), line(face - 0.003, y));
    b.strip(0x5d686d, line(face - 0.003, y), line(skin, y + 0.018));
  }
  for (const t of [-1, 1]) {
    b.box(0x4c565b, s * (skin + face) / 2, (foot + top) / 2, z + t * (long + 0.006), face - skin, top - foot + 0.024, 0.012);
    b.box(0x4c565b, s * (skin + face) / 2, t > 0 ? top + 0.006 : foot - 0.006, z, face - skin, 0.012, 2 * long);
  }
}

export function body(b: Batch, i: number, parent: T.Group, materials: Materials, low: boolean, moves: Move[]) {
  const half = spec.lengths[i] / 2 - jointHalf;
  const start = i === 0 ? seam : -half,
    stop = i === 2 ? -seam : half;
  const mid = (start + stop) / 2,
    len = stop - start;
  const lights: Opening[] = [];
  if (i !== 1) end(b, i === 0, low);
  for (const s of [-1, 1]) {
    let edge = start;
    if (s === 1)
      for (const d of spec.doors.filter((d) => d.section === i)) {
        const left = d.z - d.width / 2;
        if (left > edge + 0.12) windowBay(b, i, s, edge, left, low, lights);
        else b.box(seal, 1.15, 1.442, (edge + left) / 2, 0.1, 2.504, left - edge);
        door(parent, materials, low, d, moves);
        const wide = d.single ? d.width : d.width / 2;
        for (const z of d.single ? [d.z] : [d.z - wide / 2, d.z + wide / 2])
          lights.push({ side: 1, left: z - wide / 2 + 0.21, right: z + wide / 2 - 0.21, base: 0.565, top: 2.395 });
        if (low) b.box(0x344751, 0.89, 1.462, d.z, 0.05, 2.214, d.width + 0.29);
        b.box(seal, 1.144, 2.648, d.z, 0.112, 0.088, d.width);
        threshold(b, 1, 1.202, 0.358, d.z, d.width, 0.956);
        b.box(0xffcf49, 1.045, 0.365, d.z, 0.129, 0.009, d.width - 0.012);
        if (!low && modelled()) for (const t of [-1, 1]) {
          // Who waits beside a door leans, and bags swing against the side.
          const from = d.z + (t * d.width) / 2, near: [number, number] = t > 0 ? [from + 0.01, from + 0.26] : [from - 0.26, from - 0.01];
          if (near[0] > start && near[1] < stop) drawMarks(b, marksOn([
            { z: near, y: [0.45, 1.08], count: 20, long: 0.18, half: 0.004, strong: 0.9, lean: 0.25 },
          ], Math.round((from + 20) * 100)), 1.2012, green, 2, [0.19, 1.103]);
        }
        edge = d.z + d.width / 2;
      }
    if (stop - edge > 0.12) windowBay(b, i, s, edge, stop, low, lights);
    else b.box(seal, 1.15, 1.442, (edge + stop) / 2, 0.1, 2.504, stop - edge);
    b.box(yellow, s * 1.144, 2.852, mid, 0.112, 0.32, len);
    b.box(0x434d52, s * 1.142, 3.151, mid, 0.11, 0.278, len);
    const line = (x: number, y: number): T.Vector3Tuple[] => [
      [s * x, y, start],
      [s * x, y, stop],
    ];
    b.strip(0xd5dbdc, line(1.197, 3.29), line(1.16, 3.468));
    b.strip(0xdee2e2, line(1.16, 3.468), line(1.084, 3.55));
    b.strip(0xb3bfc1, line(1.084, 3.55), line(0.934, 3.55));
    b.strip(0x74818a, line(0.934, 3.55), line(0.934, 3.163));
    for (let k = 0; k < 4; k++) {
      const u = mid + ((k - 1.5) * len) / 4;
      b.box(0x626e74, s * 1.2, 3.151, u, 0.009, 0.265, 0.022);
      if (!low && modelled()) {
        vent(b, s, u + 0.41);
        continue;
      }
      for (let j = -2; j <= 2; j += low ? 2 : 1)
        b.box(0x232e36, s * 1.204, 3.151 + j * 0.044, u + 0.41, 0.014, 0.026, 0.562);
    }
    for (const at of spec.bogies) {
      const z = at - centres[i];
      if (Math.abs(z) > half) continue;
      b.box(0x004325, s * 1.203, 0.401, z, 0.009, 0.388, 2.416);
      b.box(0x006a3a, s * 1.211, 0.398, z, 0.012, 0.357, 2.39);
      for (const t of [-1, 1]) {
        b.box(steel, s * 1.222, 0.525, z + t * 1.06, 0.014, 0.021, 0.049);
        b.box(0xff9628, s * 1.211, 0.704, z + t * 1.36, 0.018, 0.041, 0.107, low ? 'paint' : 'glow');
      }
    }
    if (i === 1 || i === 0) {
      // Clear of the open doors, and in front of the window posts.
      const pos = i === 0 ? -0.5 : -2.25;
      const row = (x: number, y: number, r: number): T.Vector3Tuple[] => [
        [s * x, y, pos + s * r],
        [s * x, y, pos - s * r],
      ];
      b.box(seal, s * 1.129, 2.338, pos, 0.087, 0.355, 1.364);
      b.strip(0xfff3d9, row(1.206, 2.2, 0.64), row(1.206, 2.476, 0.64), 'print', sign);
      b.strip(0xffffff, row(1.21, 0.907, 0.137), row(1.21, 1.063, 0.137), 'print', fleet);
    }
  }
  equipment(b, start, stop, low);
  b.box(0x283233, 0, 0.235, mid, 2.182, 0.172, len);
  b.box(0xd9dede, 0, 2.748, mid, 2.215, 0.205, len);
  for (const t of [-1, 1]) {
    if ((i === 0 && t < 0) || (i === 2 && t > 0)) continue;
    const z = t * (half - 0.027);
    if (!low) b.surface(lining);
    for (const s of [-1, 1]) b.box(lit ? 0xc2c3be : 0x899397, s * 0.964, 1.444, z, 0.28, 2.18, 0.054);
    b.box(lit ? 0xc2c3be : 0x748389, 0, 2.503, z, 1.675, 0.265, 0.054);
    b.surface(0);
  }
  if (low) return lights;
  letIn(parent, 1.164, lights, i === 1 ? 0 : i === 0 ? start : stop);
  // Split precisely at the four slope breaks of each bogie.
  const cuts = [start, stop];
  for (const at of spec.bogies)
    for (const x of [-spec.ramp.end, -spec.ramp.start, spec.ramp.start, spec.ramp.end]) {
      const z = at + x - centres[i];
      if (z > start && z < stop) cuts.push(z);
    }
  cuts.sort((a, b) => a - b);
  b.surface(5);
  for (let j = 1; j < cuts.length; j++) {
    const a = cuts[j - 1],
      c = cuts[j];
    const edge = (x: number): T.Vector3Tuple[] =>
      [a, c].map((z) => [x, Math.abs(z) === half ? 0.353 : floorHeight(i, x, z), z]);
    b.strip(lit ? 0x51575b : 0x55595c, edge(-1.088), edge(1.088));
    if (!lit) for (const s of [-1, 1]) {
      const strip = (x: number): T.Vector3Tuple[] => edge(s * x).map(([x, y, z]) => [x, y + 0.003, z]);
      b.strip(0x777e81, strip(0.204), strip(0.219));
    }
    for (const x of [-1.088, 1.088]) {
      const e = edge(x);
      b.strip(
        0x343d41,
        e,
        e.map(([x, , z]) => [x, 0.28, z]),
      );
    }
  }
  b.surface(0);
  return lights;
}
