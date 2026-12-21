import type { Seat } from '../interior/layout.js';
import { clamp } from '../core/route.js';
import { createSaloon } from '../interior/index.js';
import { centres, x34Spec as spec, x34Sections, floorHeight } from './spec.js';

type Door = (typeof spec.doors)[number] & { localZ: number };
interface Place extends Seat {
  localZ: number;
  fold: boolean;
  floor: number;
  eyeY: number;
  yaw: number;
}
export const lengths = spec.lengths;
export { centres };
// Session positions use continuous z. Retain the renderer coordinate too.
function globalize<T extends { section: number; z: number }>(d: T) {
  return { ...d, localZ: d.z, z: centres[d.section] + d.z };
}
export const doors = spec.doors.map(globalize);

// Keep seat IDs stable before a renderer exists. Each truck has two
// back-to-back pairs on both sides. Four seats face forward at the tail.
export function seatLayout() {
  const result: Place[] = [];
  function row(at: number, facing: number, xs: number[], floor: number) {
    const section = at < -4.65 ? 0 : at > 4.65 ? 2 : 1;
    for (const x of xs)
      result.push(
        globalize({
          section,
          x,
          z: at - centres[section],
          facing,
          fold: false,
          floor,
          eyeY: floor + 1.18,
          yaw: facing === 1 ? 0 : Math.PI,
        }),
      );
  }
  for (const pivot of spec.bogies) {
    for (const side of [-1, 1])
      for (const facing of [1, -1])
        row(pivot + side * 0.825 - facing * 0.283, facing, [-0.926, -0.495, 0.495, 0.926], 0.72);
  }
  row(6, -1, [0.495, 0.926], 0.36);
  row(5.74, -1, [-0.926, -0.495], 0.36);
  row(6.51, -1, [-0.926, -0.495], 0.36);
  row(12.68, 1, [-0.645, -0.215, 0.215, 0.645], 0.36);
  return result.sort((a, b) => a.z - b.z || a.x - b.x);
}
export const seats = seatLayout();
export const jointHalf = 0.397;

const minZ = -12.13,
  maxZ = 12.22;
function opening(d: Door): [number, number] {
  const half = d.width / 2 - 0.19;
  return [Math.max(minZ, d.z - half), d.z + half];
}
const doorway = (z: number) =>
  doors.some((d) => {
    const [lo, hi] = opening(d);
    return z >= lo && z <= hi;
  });
function bounds(z: number): [number, number] {
  if (z < -11.42) return [clamp((-11.48 - z) * 1.13, 0, 0.68), doorway(z) ? 1 : 0.73];
  if (doorway(z)) return [z > 6 && z < 7 ? -0.1 : -0.68, 1];
  if (Math.abs(z) < 0.64 || (z > -7.8 && z < -5.3)) return [-0.67, 0.67];
  return [-0.12, 0.12];
}
function floorAt({ x, z }: { x: number; z: number }) {
  const i = z < -lengths[1] / 2 ? 0 : z <= lengths[1] / 2 ? 1 : 2;
  return floorHeight(i, x, z - centres[i]);
}

export const x34 = createSaloon({
  lengths,
  centres,
  doors,
  seats,
  opening,
  bounds,
  floorAt,
  halfWidth: spec.width / 2,
  joint: jointHalf,
  reach: [minZ, maxZ],
  lane: 0,
  oneWay: true,
  sections: x34Sections,
  eyeHeight: (p) => floorAt(p) + 1.59,
  cushion: (s) => s.floor + 0.5,
  pick: { angle: 0.2, reaches: (x, z) => Math.hypot(x, z) <= 1.65 && Math.abs(z) <= 0.85 },
  desk: { z: -minZ - 0.75, x: 0.4 },
  entry: { reach: 1.6, through: 0.99, aside: 0.99, pitch: -0.16 },
  seatPose: (s) => ({
    i: s.section,
    f: 0,
    x: s.x - 0.055 * Math.sin(s.yaw),
    y: s.eyeY,
    z: s.z - 0.055 * Math.cos(s.yaw),
    yaw: s.yaw - (s.fold || Math.abs(s.x) < 0.7 ? 0 : 0.72 * Math.sign(s.x) * s.facing),
    pitch: -0.075,
  }),
});
