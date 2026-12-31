import {initialLevel} from '../../render/levels.js'
import {seating} from '../saloon/portraits.js'
import {letIn,type Opening as Light} from '../saloon/sunlight.js'
import {dayIn,follows} from '../saloon/daylit.js'
import type { Work } from '../../core/works.js';
import { sectionLayout, type Seat, type Row, type Opening } from '../saloon/layout.js';
import type { CarSection } from './index.js';
import type { Livery, Palette } from './livery.js';
import * as THREE from 'three';
import { loosen } from '../shiver.js';
import { batch, doorButton, gasket, threshold, type Batch } from './geometry.js';
import { BEHIND, cab } from './cab.js';
import { shell, type Shell } from './shell.js';
import { modelled } from '../../render/models.js';
import { fleet, sign, type Materials, type AtlasRegion } from './finishes.js';
import { furniture, standing, hangStraps, saloon } from './saloon.js';
import { bogie, equipment, collector } from './running.js';

const dark = 0x101923,
  black = 0x060b11,
  steel = 0x8e9ba2,
  metal = 0xb9c7ce;
/** The leaves of the doors and the panels of the walls, as a rider sees them. */
const TEAL = 0x0f424c,
  PALE = follows() ? 0xc9cac5 : 0xc5cfd1;
const sides = [-1, 1];
/** The sign in the first window. On Ultra it is as flat as its letters are drawn, and hangs right below the lintel, so that its blind is short. */
const SIGN = follows() ? { low: 2.07, high: 0.235, long: 1.16 } : { low: 1.948, high: 0.297, long: 1.16 };

export type BodySection = CarSection & { seats?: Seat[]; /** Holds the shapes. That of the last section is turned, so its cab points along -z too. */ shell?: THREE.Group };
export interface DoorMotion {
  g: THREE.Group;
  s: number;
  side: number;
  t: number;
  travel: number;
  /** The middle of the leaf when it is shut. */
  z: number;
  single: boolean;
}

/** `out` takes what faces the street. */
function leaf(b: Batch, out: Batch, s: number, z: number, w: number, low: boolean) {
  const { box } = b;
  // A model brings its own face and rubber, and the frame behind them is of bare metal.
  const solid = modelled(), teal = follows(), frame = teal ? TEAL : solid ? 0xa3adb3 : dark, deep = solid ? 0.05 : 0.066, from = solid ? 1.168 : 1.176;
  if (teal) b.surface(3);
  box(frame, s * from, 0.482, z, deep, 0.235, solid ? w - 0.008 : w);
  box(frame, s * from, 2.33, z, deep, 0.189, solid ? w - 0.008 : w);
  for (const t of sides)
    if (solid) box(frame, s * from, 1.41, z + t * (w / 2 - 0.026), deep, 1.733, 0.044);
    else box(black, s * 1.176, 1.41, z + t * (w / 2 - 0.022), 0.065, 1.733, 0.044);
  box(teal ? TEAL : black, s * 1.176, 1.153, z, 0.066, 0.056, w);
  b.surface(0);
  for (const [a, d] of [
    [0.595, 1.129],
    [1.178, 2.237],
  ]) {
    gasket(out.strip, s, 1.194, z, w - 0.08, a, d, 0.019, low);
    out.strip(
      0x243b4c,
      [
        [s * 1.194, a, z + (s * w) / 2],
        [s * 1.194, a, z - (s * w) / 2],
      ],
      [
        [s * 1.194, d, z + (s * w) / 2],
        [s * 1.194, d, z - (s * w) / 2],
      ],
      'glass',
    );
  }
  doorButton(out, s, 1.209, 1.156, z, low);
  const kick = (x: number, y: number): THREE.Vector3Tuple[] => [
    [s * x, y, z + s * (w / 2 - 0.038)], [s * x, y, z - s * (w / 2 - 0.038)],
  ];
  out.strip(steel, kick(1.209, 0.404), kick(1.217, 0.412));
  out.strip(metal, kick(1.217, 0.412), kick(1.217, 0.438));
  out.strip(steel, kick(1.217, 0.438), kick(1.209, 0.441));
  if (!low) {
    out.strip(black, kick(1.214, 0.44), kick(1.21, 0.55));
    if (fine) {
      b.surface(4);
      b.rod(metal, [s * 1.122, 1.156, z - w / 2 + 0.02], [s * 1.122, 1.156, z + w / 2 - 0.02], 0.0165, 'paint', follows() ? 28 : 12);
      b.surface(0);
    } else box(metal, s * 1.126, 1.156, z, 0.04, 0.027, w - 0.04);
    box(metal, s * 1.174, 0.382, z, 0.074, 0.035, w);
  }
}
const fine = !initialLevel.compact;
/** The panel under a window from its foot over the round edge at the top to the glass. */
const panel = [[1.073, 0.356], [1.073, 1.117], [1.0744, 1.124], [1.0784, 1.1301], [1.0844, 1.1341], [1.0915, 1.1355], [1.117, 1.1355]];
const frontBogie = 4.681;
/** How far the bogies are from the middle of the car. Every body but the middle one stands on one or two. */
export function x54Bogies(lengths: readonly number[]) {
  const half = lengths.reduce((sum, length) => sum + length, 0) / 2,
    inner = lengths[2] / 2 + lengths[1] / 2;
  return [half - frontBogie, inner, -inner, frontBogie - half];
}
/** Builds one section in steps. Gives its outside, if a model can stand in for that. */
export function* bodySteps(
  section: BodySection, i: number, last: number, finishes: Materials,
  low: boolean, classic: boolean, doors: DoorMotion[], collectors: ReturnType<typeof collector>[], palette: Palette, livery: Livery,
): Work<Shell | undefined> {
  const rear = i === last,
    end = i === 0 || rear;
  const root = new THREE.Group();
  section.group.add(root);
  section.shell = root;
  if (rear) root.rotation.y = Math.PI;
  const b = batch(root, finishes);
  // What faces the street is apart where a model takes its place.
  const street = !low && !classic && modelled() ? new THREE.Group() : undefined,
    out = street ? batch(street, finishes) : b,
    { box, rod } = out;
  if (street) {
    // The windscreen looks for its driver in the group around it.
    street.userData = root.userData;
    root.add(street);
  }
  const { lower: paint, belt, ends: white, dots } = palette;
  const tip = -section.length / 2,
    a = tip + (end ? 1.84 : 0.39),
    h = -tip - 0.39;
  const mid = (a + h) / 2,
    d = h - a;
  const openings: Record<number, Opening[]> = {},
    rows: Record<number, Row[]> = {},
    lights: Light[] = [];
  if (end) cab(out, tip, white, low, rear, classic, b);
  yield;
  b.box(0x343f49, 0, 0.286, mid, 2.278, 0.135, d);
  b.box(dark, 0, 2.831, mid, 2.315, 0.25, d);
  equipment(out, a, h, low);
  const wheels = end ? [tip + frontBogie] : classic ? [-2.13, 2.13] : i === 2 ? [] : [0];
  // Dirt lies behind the wheels, and rain slants away from the way that the car goes.
  Object.assign(root.userData, { heading: rear ? -1 : 1, ...wheels.length === 1 ? { axle: wheels[0] } : {} });
  for (const p of wheels) bogie(b, p, low);
  if (end && (!classic || !rear)) {
    b.box(dark, 0, 3.467, tip + 3.46, 1.045, 0.079, 1.229);
    if (!low || !rear) collectors.push(collector(root, finishes, tip + 3.817, rear, !!street));
  }
  for (const s of sides) {
    const layout = sectionLayout(i, last, tip, s, classic);
    openings[s] = layout.openings;
    rows[s] = layout.rows;
    const side = (color: number, x: number, y: number, z: number, w: number, l: number, uv: AtlasRegion, to = b, shade = 1) =>
      to.strip(
        color,
        [
          [s * x, y, z + (s * l) / 2],
          [s * x, y, z - (s * l) / 2],
        ],
        [
          [s * x, y + w, z + (s * l) / 2],
          [s * x, y + w, z - (s * l) / 2],
        ],
        'print',
        uv,
        shade,
      );
    // Where the light of the day is followed through the room, all that a rider sees has a finish of the saloon.
    const lined = !!street && follows(), lining = lined ? 5 : 0, frame = lined ? PALE : dark;
    b.surface(lining);
    b.box(frame, s * 1.165, 2.577, mid, 0.083, 0.32, d);
    b.surface(0);
    // One circle in the side elevation, measured aft from either nose.
    const radius = 1.395,
      cy = 1.53,
      centre = tip + 5.57;
    const arc = (y: number) => centre - Math.sqrt(radius ** 2 - (y - cy) ** 2);
    function band(start: number, stop: number, bottom: number, top: number, x0: number, x1: number, hue = paint) {
      const split = end && start < arc(cy) && stop > centre;
      const steps = split ? (low ? 5 : 14) : 1;
      function row(i: number): THREE.Vector3Tuple[] {
        const f = i / steps,
          y = bottom + f * (top - bottom),
          x = s * (x0 + f * (x1 - x0));
        return [
          [x, y, start],
          [x, y, split ? arc(y) : start],
          [x, y, stop],
        ];
      }
      for (let j = 0; j < steps; j++) {
        const lo = row(j),
          hi = row(j + 1);
        if (split) out.strip(white, lo.slice(0, 2), hi.slice(0, 2));
        out.strip(end && stop <= arc(cy) ? white : hue, lo.slice(1), hi.slice(1));
      }
    }
    band(a, h, 2.737, 2.873, 1.207, 1.207, belt);
    box(white, s * 1.159, 3.113, mid, 0.093, 0.48, d);
    box(metal, s * 1.12, 3.382, mid, 0.107, 0.067, d);
    for (let j = 0; j < 5; j += low ? 2 : 1)
      box(j === 0 ? dark : steel, s * 1.209, 2.925 + j * 0.076, mid, 0.014, 0.026, d - 0.035);
    if (end) {
      // Behind the place where the open front door stands, or in the next window of the model, clear of its posts.
      const board = tip + (street ? 5.3 : 4.35);
      b.box(dark, s * 1.173, SIGN.low + SIGN.high / 2, board, 0.056, SIGN.high + 0.024, SIGN.long + 0.03);
      side(0xffffff, 1.214, SIGN.low, board, SIGN.high, SIGN.long, sign, out);
      // The pane of the model lies further out than the one in the code.
      if (street) side(0xffffff, 1.2035, SIGN.low, board, SIGN.high, SIGN.long, sign, b, BEHIND);
      if (lined) {
        // A blind hides the back of the sign. It hangs from the lintel down to a rail of steel.
        b.surface(5);
        const [low, high, x] = [SIGN.low - 0.022, 2.38, 1.112];
        b.box(0xa39f94, s * x, (low + high) / 2, board, 0.003, high - low, 1.214);
        for (const t of sides) b.box(0xa39f94, s * (x + 1.196) / 2, (low + high) / 2, board + t * 0.605, 1.196 - x, high - low, 0.004);
        b.box(0xa39f94, s * (x + 1.196) / 2, low, board, 1.196 - x, 0.004, 1.214);
        // The cloth has a hem and two seams, runs in a rail at each side and rolls into a box above.
        for (const y of [low + 0.034, low + 0.17]) b.box(0x86827a, s * (x - 0.002), y, board, 0.002, 0.0024, 1.19);
        for (const t of sides) {
          b.box(0x777d7f, s * (x - 0.003), (low + high) / 2, board + t * 0.604, 0.016, high - low, 0.02);
          for (const y of [low + 0.03, high - 0.05]) b.rod(0x4a5053, [s * (x - 0.01), y, board + t * 0.604], [s * (x - 0.0128), y, board + t * 0.604], 0.0048, 'paint', 12);
        }
        b.box(0xa5aaab, s * (x - 0.014), high - 0.012, board, 0.05, 0.052, 1.225);
        b.surface(4);
        b.rod(0xb3bbbf, [s * x, low, board - 0.612], [s * x, low, board + 0.612], 0.009, 'paint', 16);
        b.surface(0);
      }
    }
    function wall(start: number, stop: number) {
      const l = stop - start,
        z = (start + stop) / 2;
      if (l < 0.005) return;
      band(start, stop, 0.164, 0.554, 1.134, 1.207);
      out.livery(end && !classic);
      band(start, stop, 0.554, 1.129, 1.207, 1.207);
      out.livery(false);
      b.surface(lining);
      b.box(PALE, s * 1.15, 0.841, z, 0.1, 0.575, l);
      b.box(dark, s * 1.161, 1.147, z, 0.099, 0.044, l);
      b.box(frame, s * 1.16, 2.396, z, 0.093, 0.062, l);
      box(0xb7c4c9, s * 1.207, 2.415, z, 0.008, 0.015, l);
      if (!low) {
        b.surface(5);
        if (fine) {
          b.grid(PALE, 2, panel.length, (j, i) => [s * panel[i][0], panel[i][1], (j ? 1 : -1) * s * l / 2 + z]);
          for (const t of sides) b.grid(PALE, panel.length, 2, (i, j) => [s * (j ? 1.0995 : panel[i][0]), panel[i][1], z + t * l / 2]);
        } else b.box(PALE, s * 1.095, 0.74, z, 0.044, 0.791, l);
        b.surface(lining);
      }
      const n = Math.max(1, Math.round(l / 1.53));
      for (let j = 0; j <= n; j++) {
        const p = start + 0.027 + ((l - 0.054) * j) / n;
        b.box(frame, s * 1.16, 1.766, p, 0.089, 1.218, 0.054);
        // The doorway is lined with the light panels of the saloon, up to the seal of the doors.
        if (street && (j === 0 && start > a || j === n && stop < h)) b.box(PALE, s * 1.128, 1.766, p + (j ? 0.0255 : -0.0255), 0.096, 1.22, 0.007);
        if (j < n) {
          const pitch = (l - 0.054) / n;
          gasket(out.strip, s, 1.188, p + pitch / 2, pitch - 0.05, 1.167, 2.367, 0.022, low);
          lights.push({ side: s, left: p + 0.075, right: p + pitch - 0.075, base: 1.217, top: 2.317 });
        }
      }
      b.surface(0);
      out.strip(
        0x1b3746,
        [
          [s * 1.188, 1.167, z + (s * l) / 2],
          [s * 1.188, 1.167, z - (s * l) / 2],
        ],
        [
          [s * 1.188, 2.367, z + (s * l) / 2],
          [s * 1.188, 2.367, z - (s * l) / 2],
        ],
        'glass',
      );
      if (!low && l > 0.28) {
        box(0xfc8a26, s * 1.216, 0.581, start + 0.156, 0.016, 0.034, 0.113, 'glow');
        for (let j = 0; j < Math.floor(l / 1.4); j++) {
          const p = start + 0.635 + j * 1.4;
          if (end && p < tip + 5.5) continue;
          box(0x30868a, s * 1.209, 0.889, p, 0.006, 0.136, 0.196);
          box(paint, s * 1.213, 0.889, p, 0.006, 0.126, 0.184);
          box(steel, s * 1.22, 0.912, p, 0.012, 0.017, 0.041);
        }
      }
    }
    let prev = a;
    const tracks: Record<number, [inside: Batch, outside: Batch]> = {};
    for (const door of openings[s]) {
      const { z, width, single } = door;
      wall(prev, z - width / 2);
      prev = z + width / 2;
      threshold(b, s, 1.214, 0.3565, z, width, 1.0895);
      for (const t of single ? [1] : sides) {
        const w = single ? width : width / 2;
        const p = z + (single ? 0 : (t * w) / 2);
        lights.push({ side: s, left: p - w / 2 + 0.09, right: p + w / 2 - 0.09, base: 0.645, top: 2.187 });
        if (!low) {
          const key = single ? 0 : t;
          if (!tracks[key]) {
            const g = new THREE.Group(),
              face = street ? new THREE.Group() : g;
            root.add(g);
            const own = batch(g, finishes);
            tracks[key] = [own, face === g ? own : batch(face, finishes)];
            if (face !== g) street!.add(face);
            const side = rear ? -s : s;
            if (initialLevel.deep) loosen(g, 'door');
            g.name = side === -1 ? 'left-leaf' : 'right-leaf';
            doors.push({ g, s, side, t, travel: w + 0.03, z: p, single: !!single });
          }
          leaf(...tracks[key], s, p, w, low);
        } else leaf(b, b, s, p, w, low);
      }
    }
    for (const [own, face] of Object.values(tracks)) {
      own.finish();
      if (face !== own) face.finish();
    }
    wall(prev, h);
    if (end) {
      if (!low) {
        rod(dark, [s * 1.18, 2.54, tip + 3.139], [s * 1.256, 2.54, tip + 3.139], 0.066);
      }
      // Equal arc-length spacing across glass, frame and destination blind.
      const first = Math.asin((1.19 - cy) / radius),
        last = Math.asin((2.69 - cy) / radius);
      const count = low ? 10 : 14;
      for (let j = 0; j <= count; j++) {
        const y = cy + radius * Math.sin(first + ((last - first) * j) / count);
        const color = belt !== paint ? (y < 2.45 ? paint : dots)
          : (y < 1.5 ? paint : y < 1.94 ? dots : white);
        const x = s * (y < 2.33 ? 1.198 : 1.213),
          z = arc(y);
        const ring: THREE.Vector3Tuple[] = Array.from({ length: low ? 9 : 13 }, (_, k) => {
          const angle = (k * Math.PI) / (low ? 4 : 6);
          return [x, y + 0.028 * Math.cos(angle), z + 0.028 * Math.sin(angle)];
        });
        out.strip(
          color,
          ring,
          ring.map(() => [x, y, z]),
        );
      }
      side(0xffffff, 1.217, 0.957, tip + 3.95, 0.152, 0.298, fleet);
    }
    for (const p of wheels) {
      box(dark, s * 1.211, 0.522, p, 0.023, 0.064, 2.409);
      box(steel, s * 1.199, 0.443, p, 0.021, 0.029, 2.265);
      for (const t of sides) box(dark, s * 1.171, 0.337, p + t * 1.183, 0.032, 0.324, 0.02, 'paint', 0);
    }
    for (const p of end ? [h - 0.03] : [a + 0.03, h - 0.03]) {
      box(dark, s * 1.165, 1.75, p, 0.098, 3.142, 0.067);
      b.surface(lining);
      if (street) b.box(frame, s * 1.16, 1.75, p, 0.088, 3.142, 0.067);
      b.surface(0);
    }
  }
  seating(root,sides.flatMap(x=>rows[x].map(([localZ,facing])=>({x,localZ,facing,floor:.36}))))
  if (!low) {
    letIn(root, 1.17, lights, end ? tip + 1.84 : 0);
    if (street) yield* dayIn(root, { panes: lights, solids: furniture(rows), close: standing(rows), from: a, to: h, open: [!end, true] });
    // Capture the same row centres used to draw the cushions. The last
    // section builds in a rotated frame, so mirror both position and facing.
    const flip = rear ? -1 : 1;
    section.seats = [];
    for (const s of sides) for (const [p, facing] of rows[s]) {
      for (const x of [0.495, 0.926]) {
        section.seats.push({ section: i, x: x * s * flip, z: p * flip, facing: facing * flip });
      }
    }
    yield* hangStraps(root, finishes, openings, 40 * i);
    saloon(b, a, h, rows, openings, classic, end);
  }
  yield* b.finishing();
  if (!street) return undefined;
  yield* out.finishing();
  return shell(root, street, end ? (rear ? 'tail' : 'head') : i === 2 ? 'core' : 'flank', livery, section.length, doors.filter(({ g }) => g.parent === root), finishes);
}
