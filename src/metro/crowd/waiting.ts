import { mod, TAU } from '../../core/route.js';
import { sides } from '../../life/kit.js';
import { type Performance, cherry, cream, ink, lake, leaf, orange, pulse } from './performance.js';

export function welcome({ actor, time, box, oval, close, arrival, look }: Performance) {
  const spot = Math.max(close, arrival, pulse(mod(time, 13), 7, 11));
  const y = 1.056 + spot * 0.164, wave = Math.sin(time * 10) * spot;
  if (!actor(0, 0, 0, 0, { coat: 0x38456d, scarf: 0xffc42b, left: [-0.283, y, 0.296],
    right: [0.287 + 0.196 * spot + wave * 0.133, y + 0.59 * spot, 0.297 - spot * 0.143],
    look: look * 0.5 + 0.61 * (1 - spot) * Math.sin(time * 1.3) })) return;
  const x = -0.216 * spot;
  box(0xe4cc99, x, y, 0.309, 0.637, 0.359, 0.018);
  box(cream, x, y, 0.322, 0.622, 0.345, 0.012);
  for (const k of sides) {
    oval(cherry, x + k * 0.056, y + 0.035, 0.339, 0.149, 0.155, 0.019, k * 0.48);
    for (let i = 0; i < 3; i++)
      box(orange, x + k * (0.193 + (i % 2) * 0.042), y + (i - 1) * 0.078, 0.342, 0.061, 0.018, 0.009, (i - 1) * k * 0.63);
  }
  box(cherry, x, y - 0.021, 0.344, 0.157, 0.157, 0.011, 0.785);
}

export function sleepy({ actor, time, arrival, close, stand, box, oval, shadow, line, look }: Performance) {
  const t = mod(time, 14), doze = pulse(t, 0.5, 11.6, 2.45) * (1 - Math.max(arrival, close ** 4));
  const yawn = pulse(t, 11.35, 13.82, 0.52), y = 0.855 - 0.05 * doze;
  actor(0, 0.081, -0.118, 0, { coat: 0x574968, headphones: true, scarf: 0x88afba, nod: 0.54 * doze, eyesClosed: doze > 0.4,
    lean: -0.105 * doze, bob: -0.049 * doze, look: 0.54 * look - 0.436 * arrival, singing: 0.016 + 0.07 * yawn,
    left: [-0.471, y, 0.162], right: [0.259 - 0.25 * yawn, 0.868 + 0.667 * yawn, 0.146 + 0.055 * yawn] });
  stand(-0.39, 0.044, 0.207);
  shadow(0, 0, 0.42, 0.26);
  for (const k of sides) {
    for (const j of sides) oval(ink, k * 0.16, 0.053, j * 0.086, 0.081, 0.106, 0.086);
    line(0x9ca5be, [k * 0.102, 0.432, 0], [k * 0.102, y, 0], 0.023);
  }
  box(ink, 0, y, 0, 0.258, 0.046, 0.051);
  oval(leaf, 0, 0.305, 0, 0.498, 0.449, 0.307);
  for (const k of sides) box(0xd0b58a, k * 0.129, 0.303, 0.134, 0.04, 0.401, 0.022);
  box(orange, 0.097, 0.485, 0.136, 0.092, 0.152, 0.024, -0.32);
}

export function bun({ actor, time, box, oval, line, arrival, look }: Performance) {
  const t = mod(time, 10.3), bite = pulse(t, 2.13, 5.84, 1.31) * (1 - arrival);
  const x = 0.249 - 0.24 * bite, h = 1.048 + 0.432 * bite, z = 0.36 - 0.133 * bite;
  if (!actor(0, 0, 0, -0.13, { coat: 0x355d90, scarf: cream, cap: 0xeeab2a, look: look * 0.47 * (1 - bite),
    nod: 0.095 + 0.141 * Math.sin(time * 5.2) * pulse(t, 5.5, 8.7), left: [-0.244, 1.018, 0.279],
    right: [x, h, z], singing: 0.013 + 0.048 * bite })) return;
  box(0xc4935a, -0.203, 0.886, 0.326, 0.217, 0.299, 0.113, -0.08);
  box(0xe1b079, -0.216, 1.023, 0.327, 0.227, 0.057, 0.13, -0.08);
  oval(cream, -0.193, 0.89, 0.39, 0.108, 0.11, 0.006);
  for (let i = -1; i < 2; i++) oval(0xa56537, -0.192, 0.885 + i * 0.017, 0.395, 0.067, 0.018, 0.012, 0.302 * i);
  oval(0xd89044, x, h + 0.052, z + 0.066, 0.18, 0.129, 0.132);
  for (let i = 1; i <= 25; i++) {
    const spiral = (k: number): [number, number, number] =>
      [x + 0.0026 * k * Math.cos(k * 0.602), h + 0.052 + 0.002 * k * Math.sin(k * 0.602), z + 0.135];
    line(0x914726, spiral(i - 1), spiral(i), 0.009);
  }
  for (let i = 0; i < 12; i++) oval(cream, x + 0.064 * Math.cos(i * 2.1), h + 0.105, z + 0.075 + Math.sin(i) * 0.038, 0.012, 0.016, 0.017);
}

export function bike({ actor, time, look, close, box, oval, shadow, line, stand, arrival }: Performance) {
  const t = mod(time, 12.6), bell = pulse(t, 3.2, 4.7, 0.23) + pulse(t, 5.1, 5.7, 0.134);
  const shift = Math.sin(time * 1.3) * 0.049;
  actor(0, 0.131 + shift, -0.201, 0.137, { coat: 0x5f777c, trousers: ink, cap: 0xec653a,
    left: [-0.361, 0.968, 0.261], right: [0.357, 1.057 - 0.048 * bell, 0.287],
    look: 0.39 * look + arrival * 0.421, nod: 0.269 * bell });
  stand(shift, 0.18);
  shadow(0, 0, 1.724, 0.208);
  for (const s of sides) {
    const cx = s * 0.563;
    for (let i = 0; i < 22; i++) {
      const a = i * TAU / 22, x = 0.322 * Math.cos(a), y = 0.322 * Math.sin(a);
      box(ink, cx + x, y + 0.346, 0, 0.051, 0.103, 0.047, a);
      box(0xc4d1cd, cx + x * 0.906, 0.346 + y * 0.906, 0, 0.017, 0.092, 0.019, a);
      if (i % 2 === 0) line(0xaeb4bc, [cx, 0.346, 0], [cx + x * 0.88, 0.346 + y * 0.88, 0], 0.008);
    }
    const a = 0.74 - 3.1 * shift;
    oval(orange, cx + 0.237 * Math.cos(a), 0.346 + 0.237 * Math.sin(a), 0.017, 0.064, 0.027, 0.031, a);
    line(leaf, [cx, 0.346, 0.043], [s * 0.348 + 0.122, 0.85, 0.042], 0.041);
    line(0xb53e2e, [-0.068, 0.347, 0.045], [s * 0.348 + 0.122, 0.85, 0.043], 0.049);
    oval(ink, cx, 0.346, 0.042, 0.071, 0.073, 0.102);
  }
  line(ink, [-0.563, 0.346, 0.046], [-0.063, 0.337, 0.046], 0.03);
  line(cherry, [-0.233, 0.842, 0.043], [0.451, 0.842, 0.043], 0.046);
  line(ink, [-0.226, 0.851, 0.041], [-0.206, 0.939, 0.041], 0.044);
  oval(ink, -0.216, 0.943, 0.04, 0.234, 0.073, 0.119);
  oval(ink, -0.064, 0.338, 0.05, 0.207, 0.207, 0.052);
  oval(0xadb9bb, -0.064, 0.338, 0.084, 0.142, 0.142, 0.034);
  line(ink, [0.462, 0.852, 0.041], [0.493, 1.039, 0.046], 0.04);
  line(ink, [0.497, 1.038, -0.147], [0.497, 1.038, 0.227], 0.046);
  oval(lake, 0.505, 1.08, -0.086, 0.067, 0.055, 0.059);
  oval(Math.max(close, arrival) > 0.68 ? 0xfff4a8 : cream, 0.575, 0.819, 0.041, 0.094, 0.077, 0.095);
}
