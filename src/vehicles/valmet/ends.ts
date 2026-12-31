import type { Materials } from './panels.js';
import { green, yellow, seal, steel, dark, pane } from './panels.js';
import { sign, fleet } from '../artic/finishes.js';
import * as T from 'three';
import { batch, type Batch } from '../artic/geometry.js';
import { blacken } from '../wiper.js';
import { loosen, quiver } from '../shiver.js';
import { Rounds } from '../../core/rounds.js';
import { initialLevel } from '../../render/levels.js';
import { modelled } from '../../render/models.js';

/** The lower body of an end, bent from one sheet: flat in the middle, with round corners that run out below the windows. Its normals belong to
 * the whole curve, so that one picture of the street runs over it. */
function nose(b: Batch, t: number, edge: number, width: number, front: number) {
  const SOFT = 0.17, across = 1.15 - width, along = front - edge, long = Math.hypot(across, along);
  // From the side wall to the middle: the slanted sheet, the corner, and half of the front.
  const near: [number, number] = [width + (across / long) * SOFT, front - (along / long) * SOFT];
  const half = (s: number, soft: number): [number, number] => {
    if (s < 1) return [1.15 + (near[0] - 1.15) * s, edge + (near[1] - edge) * s];
    if (s > 2) return [(width - SOFT) * (3 - s), front];
    const f = s - 1, sharp = f < 0.5 ? [near[0] + (width - near[0]) * 2 * f, near[1] + (front - near[1]) * 2 * f] : [width - SOFT * (2 * f - 1), front];
    const bow = [(1 - f) ** 2 * near[0] + 2 * f * (1 - f) * width + f * f * (width - SOFT), (1 - f) ** 2 * near[1] + (1 - (1 - f) ** 2) * front];
    return [sharp[0] + (bow[0] - sharp[0]) * soft, sharp[1] + (bow[1] - sharp[1]) * soft];
  };
  const COLUMNS = 49, middle = (COLUMNS - 1) / 2;
  const at = (i: number, y: number): [number, number] => {
    const off = (i - middle) / middle, [x, z] = half(3 - 3 * Math.abs(off), 1 - T.MathUtils.smoothstep(y, 1.4, 1.71));
    return [Math.sign(off) * x, z];
  };
  for (const [low, high, rows, color] of [[0.62, 0.76, 2, 0x005339], [0.76, 1.71, 12, green]]) {
    const up = (j: number) => low + ((high - low) * j) / (rows - 1);
    b.grid(color, COLUMNS, rows, (i, j) => {
      const [x, z] = at(i, up(j));
      return [x, up(j), t * z];
    }, false, (i, j) => {
      const y = up(j), [ax, az] = at(Math.max(0, i - 1), y), [cx, cz] = at(Math.min(COLUMNS - 1, i + 1), y), long = Math.hypot(cx - ax, cz - az);
      // Even the front is a shallow bow, and the sheet leans back a little towards the windows.
      const x = (az - cz) / long, z = (cx - ax) / long;
      return [x + (0.12 * (ax + cx)) / 2, 0.05 * (y - 1.1), t * z];
    });
  }
}

export function end(b: Batch, front: boolean, low: boolean) {
  const t = front ? -1 : 1,
    edge = front ? 4.18 : 4.33;
  const depth = (y: number) => t * (4.861 - Math.max(0, y - 1.72) * (front ? 0.075 : 0.153));
  const width = front ? 0.795 : 0.824;
  const profile = (y: number): T.Vector3Tuple[] => [
    [-1.15, y, t * edge],
    [-width, y, depth(y)],
    [width, y, depth(y)],
    [1.15, y, t * edge],
  ];
  const round = modelled() && !low;
  if (round) nose(b, t, edge, width, Math.abs(depth(0)));
  for (const [a, c, color] of [
    ...round ? [] : [[0.62, 0.76, 0x005339], [0.76, 1.71, green]],
    [1.71, 1.762, yellow],
    [front ? 2.798 : 3.035, 3.201, yellow],
  ]) {
    b.strip(color, profile(a), profile(c));
  }
  const top = front ? 2.798 : 3.035;
  pane(b, (u, y) => [t * u, y, depth(y)], width * 2, 1.762, top, low, 0.039, 0.096, yellow, 'windscreen');
  for (const s of [-1, 1]) {
    pane(
      b,
      (u, y) => {
        const f = 0.5 - (t * s * u) / 0.62;
        return [s * (1.15 + (width - 1.15) * f), y, t * edge + (depth(y) - t * edge) * f];
      },
      0.62,
      1.762,
      top,
      low,
      0.045,
      0.086,
      yellow,
      'windscreen',
    );
  }
  b.box(dark, 0, 0.701, t * 4.68, 1.59, 0.189, 0.52);
  b.box(seal, 0, 0.705, t * 4.978, 1.53, 0.152, 0.104);
  b.box(yellow, 0, 3.195, t * (edge + 0.182), 1.69, 0.105, 0.487);
  b.strip(
    yellow,
    profile(3.2),
    profile(3.2).map(([x, y, z]) => [x * 0.98, y + 0.074, z - t * 0.048]),
  );
  b.strip(
    yellow,
    profile(3.274).map(([x, y, z]) => [x * 0.98, y, z - t * 0.048]),
    profile(3.274).map(([x, y]) => [x * 0.98, y, t * (edge - 0.042)]),
  );
  b.strip(
    0xffda73,
    [
      [-0.156, 1.001, t * 4.866],
      [0.156, 1.001, t * 4.866],
    ],
    [
      [-0.156, 1.228, t * 4.866],
      [0.156, 1.228, t * 4.866],
    ],
    'print',
    front ? [fleet[2], fleet[1], fleet[0], fleet[3]] : fleet,
  );
  for (const s of [-1, 1]) {
    if (front) {
      b.box(steel, s * 0.532, 0.99, -4.88, 0.367, 0.242, 0.067);
      b.box(seal, s * 0.532, 0.99, -4.921, 0.326, 0.208, 0.028);
      b.box(0xfff8d8, s * 0.532, 0.99, -4.94, 0.286, 0.166, 0.024, 'head');
      if (!low)
        for (let k = -3; k <= 3; k++)
          b.box(0xdfe6df, s * 0.532 + k * 0.036, 0.99, -4.955, 0.006, 0.159, 0.008);
    } else {
      b.box(seal, s * 0.736, 1.209, 4.873, 0.089, 0.42, 0.04);
      for (const [i, color] of [0xe8ecdd, 0xd81929, 0xff9827].entries())
        b.box(color, s * 0.736, 1.08 + i * 0.129, 4.906, 0.072, 0.118, 0.033, i === 1 ? 'tail' : 'glow');
    }
    // Without its holders the guard bar would float before the nose.
    b.rod(dark, [s * 0.686, 0.625, t * 4.8], [s * 0.686, 0.135, t * 4.977], low ? 0.02 : 0.013, 'paint', low ? 4 : undefined);
    if (!low) b.box(0xf7921a, s * 0.99, 1.286, t * 4.525, 0.066, 0.094, 0.086, 'glow');
  }
  b.box(green, 0, 0.138, t * 4.977, 1.405, 0.076, 0.087);
  if (!front) {
    b.box(0xff1b26, 0, 3.116, 4.663, 0.25, 0.056, 0.03, 'tail');
    if (!low) b.rod(seal, [0, 1.78, 4.875], [0.622, 1.879, 4.858], 0.017);
    return;
  }
  b.box(yellow, 0, 2.811, -4.858, 1.688, 0.084, 0.331);
  b.box(0xb68b40, 0, 2.756, -4.849, 1.616, 0.029, 0.319);
  b.box(seal, 0, 3.01, -4.779, 1.388, 0.317, 0.079);
  b.strip(
    0xffc460,
    [
      [0.661, 2.876, -4.821],
      [-0.661, 2.876, -4.821],
    ],
    [
      [0.661, 3.144, -4.821],
      [-0.661, 3.144, -4.821],
    ],
    'print',
    sign,
  );
  if (low) return;
  b.box(dark, 0, 0.487, -4.423, 0.763, 0.243, 0.568);
  b.rod(steel, [0, 0.494, -4.692], [0, 0.494, -4.821], 0.106, 'paint', 16);
  b.rod(seal, [0, 0.494, -4.811], [0, 0.494, -4.869], 0.083, 'paint', 16);
  for (const s of [-1, 1]) {
    b.box(0x24352e, s * 0.532, 0.99, -4.866, 0.412, 0.292, 0.061);
    b.box(steel, s * 0.532, 1.109, -4.932, 0.352, 0.021, 0.047);
    b.box(steel, s * 0.532, 0.864, -4.932, 0.352, 0.021, 0.047);
    b.box(0x004630, s * 0.734, 1.302, -4.864, 0.011, 0.741, 0.01);
    b.box(steel, s * 0.728, 1.611, -4.872, 0.017, 0.017, 0.013);
    b.box(0x126b4a, s * 0.351, 0.185, -4.975, 0.682, 0.013, 0.035);
  }
  b.box(0x172b22, 0, 0.801, -4.94, 1.501, 0.018, 0.137);
  b.box(0xffdf8d, 0, 2.857, -4.997, 1.623, 0.018, 0.042);
  // Kerb mirror and the narrow service hatch beneath the windscreen.
  b.rod(yellow, [0.911, 2.755, -4.527], [1.32, 2.755, -4.527], 0.017);
  b.rod(yellow, [1.32, 2.755, -4.527], [1.32, 2.492, -4.527], 0.017);
  // High and Ultra have a real mirror here, from `bench.ts`.
  if (initialLevel.detail !== 2) {
    b.box(seal, 1.32, 2.366, -4.527, 0.164, 0.319, 0.07);
    b.box(steel, 1.32, 2.366, -4.484, 0.141, 0.29, 0.018);
  }
  b.box(0x005235, -0.087, 1.68, -4.871, 0.266, 0.172, 0.028);
  b.box(green, -0.087, 1.68, -4.889, 0.242, 0.149, 0.015);
  b.box(seal, 0, 2.796, -4.693, 1.515, 0.054, 0.143);
}

/** The length of the arms of the wiper on High and Ultra, and how far they turn to each side. */
export const REACH = 0.78, TURN = 0.96;
export function blade(group: T.Group, materials: Materials) {
  const arm = new T.Group(),
    b = batch(arm, materials);
  arm.position.set(-0.087, 1.68, -4.921);
  arm.rotation.order = 'XYZ';
  arm.rotation.x = 0.075;
  const real = initialLevel.detail === 2, twin = new T.Group(), rubber = new T.Group();
  if (real) {
    // Two thin arms of flat steel move as a parallelogram, so the blade between their ends stays upright.
    b.rod(seal, [0, 0, 0], [0, REACH, 0.004], 0.0055);
    b.rod(seal, [0, 0, -0.012], [0, 0, 0.014], 0.02, 'paint', 14);
    const second = batch(twin, materials), held = batch(rubber, materials);
    second.rod(dark, [0, 0, 0], [0, REACH, 0.004], 0.004);
    second.rod(seal, [0, 0, -0.012], [0, 0, 0.01], 0.013, 'paint', 12);
    second.finish();
    held.box(seal, 0.022, 0, 0.008, 0.066, 0.026, 0.01);
    held.box(seal, 0, 0, 0.021, 0.008, 0.6, 0.007);
    held.box(dark, 0, 0, 0.013, 0.011, 0.3, 0.006);
    for (const y of [-0.22, 0.22]) held.box(dark, 0, y, 0.017, 0.013, 0.02, 0.012);
    held.finish();
    for (const part of [twin, rubber]) {
      part.rotation.order = 'XYZ';
      part.rotation.x = arm.rotation.x;
      group.add(part);
    }
    twin.position.set(arm.position.x + 0.044, arm.position.y, arm.position.z);
    Object.assign(arm.userData, { upright: REACH, turn: TURN });
  } else {
    b.rod(seal, [0, 0, 0], [0, 0.768, 0], 0.017);
    b.rod(dark, [0.032, 0, 0], [0.032, 0.658, 0], 0.009);
    b.rod(seal, [0, 0.314, 0.026], [0, 1.064, 0.026], 0.016);
  }
  b.finish();
  group.add(arm);
  // The paint of the car would mirror the sky in arms as thin as these, and lay the slush of the street on them.
  if (real) blacken([arm, twin, rubber]);
  arm.name = 'Valmet wiper arm';
  loosen(arm, 'wiper');
  rubber.name = 'Valmet wiper blade';
  const rounds = arm.userData.rounds = new Rounds(),
    period = Math.PI / 2;
  return (on: boolean, time?: number) => {
    const swing = 1 - Math.cos(4 * Math.min(period, rounds.step(on, period, time)));
    arm.rotation.z = (real ? TURN * (swing - 1) : -0.87 + 0.77 * swing) + quiver(arm);
    if (!real) return;
    twin.rotation.z = arm.rotation.z;
    const along = REACH * Math.cos(arm.rotation.z), lean = arm.rotation.x;
    rubber.position.set(arm.position.x - REACH * Math.sin(arm.rotation.z), arm.position.y + along * Math.cos(lean), arm.position.z + along * Math.sin(lean));
  };
}
