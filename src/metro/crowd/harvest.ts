import { mod } from '../../core/route.js';
import { sides } from '../../life/kit.js';
import { type Performance, cherry, cream, ink, lake, leaf, orange, pulse } from './performance.js';

export function student({ actor, time, box, line, oval, close, arrival, look }: Performance) {
  const hail = Math.max(close, arrival, pulse(mod(time, 11), 0.9, 6));
  const wave = Math.sin(time * 4.7) * hail;
  const x = 0.321 + wave * 0.143, y = 1.075 + hail * 0.619;
  if (!actor(0, 0, -0.035, -0.11, { coat: 0xfffcf6, scarf: 0x199688, trousers: 0x168076, cap: 0xfffefa,
    left: [-0.289, 1.034, 0.159], right: [x, y, 0.264], look: 0.499 * look, lean: 0.026 * wave })) return;
  for (const k of sides) {
    line(0x207e75, [k * 0.147, 1.39, 0.081], [k * 0.131, 0.946, 0.162], 0.046);
    for (let j = 0; j < 5; j++) {
      const px = k * 0.119, py = 0.434 + 0.101 * j, col = [cream, 0xe6b353, orange, lake, 0x77385a][j];
      if ((j + k) % 2) box(col, px, py, 0.093, 0.117, 0.078, 0.023, k * 0.197);
      else oval(col, px, py, 0.093, 0.093, 0.093, 0.016);
      box(ink, px, py, 0.111, 0.046, 0.012, 0.01, k * 0.247);
    }
  }
  box(0x207e75, 0, 1, 0.153, 0.351, 0.231, 0.037);
  oval(0xffc624, 0, 1.694, 0.181, 0.029, 0.026, 0.017);
  for (let i = 0; i < 4; i++) {
    const strand = (u: number): [number, number, number] => {
      const phase = 12 * u + i + time * 3.2;
      return [x + 0.059 * (i - 1.5) + u * (0.25 + 0.143 * wave + 0.045 * Math.sin(phase)),
        y + 0.14 - u * u * (0.51 + i * 0.073), 0.269 + u * 0.108 * Math.cos(phase)];
    };
    for (let j = 0; j < 15; j++) line([0xffc928, lake, 0xc03c87, 0x62c8bc][i], strand(j / 15), strand((j + 1) / 15), 0.026);
  }
  line(cream, [x, y, 0.264], [x, y + 0.131, 0.264], 0.041);
  box(orange, x, y + 0.15, 0.262, 0.217, 0.042, 0.058);
}

export function iceCream({ actor, time, box, oval, close, look, arrival }: Performance) {
  const t = mod(time, 10.4), lick = pulse(t, 3.4, 6.7, 0.81), drip = pulse(t, 1, 2.67, 0.28);
  const x = 0.231 - 0.217 * lick, h = 1.009 + 0.328 * lick, z = 0.331 - 0.104 * lick;
  if (!actor(0, 0, 0, 0.18, { coat: 0x9b6883, scarf: 0xffb3bc, cap: 0x63acbc,
    left: [-0.238 + drip * 0.421, 0.805 + drip * 0.071, 0.271 + drip * 0.079], right: [x, h, z],
    nod: 0.315 * drip, look: (0.52 * look + 0.21 * arrival) * (1 - lick) })) return;
  for (let i = 0; i < 6; i++) oval(0xd99b58, x, h - 0.041 + i * 0.031, z, 0.038 + i * 0.019, 0.05, 0.038 + i * 0.019);
  oval(0xffb7ba, x, h + 0.15, z, 0.158, 0.155, 0.158);
  oval(cream, x + 0.021, h + 0.233, z, 0.122, 0.112, 0.121);
  box(0x994431, x + 0.057, h + 0.229, z, 0.029, 0.152, 0.026, -0.467);
  if (drip) {
    const fall = Math.min(1, Math.max(0, (t - 1.52) / 0.244));
    oval(0xffb7ba, x - 0.071, h + 0.133 - fall * fall * 0.224, z + 0.021, 0.025 * drip, (0.04 + 0.016 * close) * drip, 0.025 * drip);
  }
  box(cream, -0.232 + 0.415 * drip, 0.86 + drip * 0.077, 0.283 + drip * 0.077, 0.19, 0.024, 0.124, 0.156);
}

function harvest({ actor, time, close, arrival, oval, box, line, look }: Performance, autumn: boolean) {
  const t = mod(time, 11.6), offer = pulse(t, 1.9, 9.5, 1.46) * (1 - arrival * 0.38);
  const x = 0.156 + 0.127 * offer, y = 0.955 + 0.391 * offer, z = 0.317 + 0.194 * offer;
  if (!actor(0, 0, -0.094, -0.054, { coat: autumn ? leaf : 0x89b8cf, scarf: autumn ? 0xefa33c : cream,
    cap: autumn ? 0xac4936 : 0xfff2d5, left: [-0.196, 1.069, 0.325], right: [x, y, z], nod: 0.38 * (1 - offer),
    look: look * 0.48 + 0.139 * offer })) return;
  for (let i = 0; i < 7; i++) {
    oval(i % 2 ? 0xcd8b45 : 0xa26535, -0.101, 0.688 + 0.033 * i, 0.326, 0.501 + i * 0.018, 0.049, 0.338 + i * 0.008);
  }
  for (let i = 0; i < 12; i++) {
    const loop = (a: number): [number, number, number] => [-0.101 + 0.28 * Math.cos(a), 0.856 + 0.239 * Math.sin(a), 0.326];
    line(0xb17232, loop(i * Math.PI / 12), loop((i + 1) * Math.PI / 12), 0.029);
  }
  box(cream, -0.209, 0.836, 0.519, 0.18, 0.122, 0.022, 0.091);
  for (let i = 0; i < 6; i++) box(cherry, -0.277 + 0.029 * i, 0.837, 0.534, 0.009, 0.112, 0.012, 0.091);
  function picking(x: number, y: number, z: number, k: number) {
    if (autumn) {
      oval(0xe4b65b, x, y, z, 0.043, 0.137, 0.043, 0.22 * Math.sin(k));
      oval(0xe5901c, x, y + 0.053, z, 0.137, 0.054, 0.129, 0.23 * Math.cos(k));
      oval(0xfdc737, x - 0.011, y + 0.061, z, 0.103, 0.037, 0.12, -0.313 * Math.sin(k));
    } else {
      oval(k % 3 ? 0xde3631 : 0xa1272f, x, y, z, 0.087, 0.104, 0.087);
      for (const s of sides) oval(leaf, x + s * 0.016, y + 0.047, z, 0.059, 0.015, 0.038, s * 0.422);
      oval(0xffda73, x, y + 0.006, z + 0.043, 0.009, 0.012, 0.007);
    }
  }
  for (let i = 0; i < 17; i++) {
    const theta = i * 2.39996, r = Math.sqrt(i / 17);
    picking(-0.109 + r * Math.cos(theta) * 0.253, 0.947 - r * 0.051, 0.327 + r * Math.sin(theta) * 0.152, i);
  }
  picking(x, y + 0.075 + 0.014 * close, z + 0.017, 19);
}

export const berries = (p: Performance) => harvest(p, false);
export const chanterelles = (p: Performance) => harvest(p, true);
