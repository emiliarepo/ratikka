import { inside } from './finishes.js';

const alloy = 0xb3c2ca,
  trim = 0x46525c,
  shell = 0xd4dcdd,
  ochre = 0xeaa93e;
export function saloon({ box, rod, strip }, a, b, rows, openings, classic) {
  const seat = classic ? 0x337894 : ochre;
  const z = (a + b) / 2,
    d = b - a;
  box(0x515963, 0, 0.353, z, 2.29, 0.014, d);
  box(0xe2e6e5, 0, 2.73, z, 2.26, 0.087, d);
  for (const s of [-1, 1]) {
    box(shell, s * 0.926, 2.605, z, 0.43, 0.22, d);
    box(trim, s * 0.565, 2.672, z, 0.175, 0.038, d);
    box(0xfff9ea, s * 0.565, 2.65, z, 0.125, 0.02, d, 'glow');
    rod(alloy, [s * 0.412, 2.383, a], [s * 0.412, 2.383, b], 0.019);
    for (const door of openings[s]) {
      for (const t of [-1, 1]) {
        const pos = door.z + t * (door.width / 2 + 0.065);
        rod(alloy, [s * 0.603, 0.36, pos], [s * 0.603, 2.197, pos], 0.021);
        rod(alloy, [s * 0.603, 2.197, pos], [s * 0.412, 2.383, pos], 0.021);
        box(0xffbc22, s * 0.606, 1.408, pos, 0.075, 0.176, 0.073);
        box(0xad2417, s * 0.606, 1.409, pos + t * -0.039, 0.049, 0.051, 0.011);
      }
      box(trim, s * 1.058, 2.474, door.z, 0.197, 0.16, door.width);
      for (let j = -1; j < 2; j++) {
        const p = door.z + j * 0.31;
        rod(trim, [s * 0.412, 2.38, p], [s * 0.412, 2.18, p], 0.014);
        rod(alloy, [s * 0.412, 2.18, p], [s * 0.412, 2.075, p - 0.067], 0.012);
        rod(alloy, [s * 0.412, 2.18, p], [s * 0.412, 2.075, p + 0.067], 0.012);
        rod(alloy, [s * 0.412, 2.075, p - 0.067], [s * 0.412, 2.075, p + 0.067], 0.012);
      }
    }
    for (const [p, facing] of rows[s]) {
      box(shell, s * 0.711, 0.559, p, 0.82, 0.39, 0.402);
      box(trim, s * 0.711, 0.751, p, 0.849, 0.049, 0.431);
      for (const x of [s * 0.495, s * 0.926]) {
        box(seat, x, 0.807, p, 0.404, 0.099, 0.439);
        rod(seat, [x - 0.202, 0.803, p - facing * 0.219], [x + 0.202, 0.803, p - facing * 0.219], 0.049);
        const back = p + facing * 0.192;
        box(shell, x, 1.102, back, 0.412, 0.608, 0.091, 'paint', facing * 0.102);
        box(seat, x, 1.111, back - facing * 0.04, 0.391, 0.595, 0.091, 'paint', facing * 0.102);
        for (const t of [-1, 1])
          box(0xcb8d34, x + t * 0.135, 1.101, back - facing * 0.088, 0.005, 0.483, 0.006, 'paint', facing * 0.102);
        box(0xf6bb56, x, 1.38, back - facing * 0.029, 0.354, 0.047, 0.07);
        rod(alloy, [x, 1.381, back], [x, 1.526, back], 0.029);
        box(seat, x, 1.523, back + facing * 0.047, 0.221, 0.162, 0.109);
        for (const t of [-1, 1])
          rod(
            seat,
            [x + t * 0.11, 1.523, back + facing * 0.002],
            [x + t * 0.11, 1.523, back + facing * 0.092],
            0.081,
          );
      }
      rod(alloy, [s * 0.276, 0.738, p], [s * 0.276, 1.405, p + facing * 0.185], 0.016);
      rod(alloy, [s * 0.276, 1.405, p + facing * 0.185], [s * 0.402, 1.506, p + facing * 0.2], 0.016);
      rod(alloy, [s * 0.402, 1.506, p + facing * 0.2], [s * 0.402, 1.354, p + facing * 0.2], 0.016);
    }
  }
  for (const t of [-1, 1]) {
    const p = z + t * (d / 2 - 0.055);
    box(trim, 0, 2.44, p, 1, 0.255, 0.082);
    for (const s of [-1, 1]) {
      box(0x9ca7ac, s * 0.987, 1.5, p, 0.305, 2.277, 0.06);
      box(0x9ca7ac, s * 0.574, 2.512, p, 0.578, 0.265, 0.06);
      box(0x9ca7ac, s * 0.758, 2.315, p, 0.163, 0.208, 0.059);
    }
    strip(
      0xffffff,
      [
        [t * 0.465, 2.344, p - t * 0.043],
        [-t * 0.465, 2.344, p - t * 0.043],
      ],
      [
        [t * 0.465, 2.535, p - t * 0.043],
        [-t * 0.465, 2.535, p - t * 0.043],
      ],
      'print',
      inside,
    );
  }
}
