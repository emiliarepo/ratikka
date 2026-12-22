import { smooth } from "../../core/route.js";
import type { Horizontal } from "../../core/stride.js";
import { createSaloon } from "../saloon/index.js";
import { sparakoffSpec as spec, sparakoffSections, seatLayout, floorHeight, steps } from "./spec.js";

const doors = spec.doors.map((d) => ({ ...d, localZ: d.z }));

// Allow for the door pulls, the inward sweep and both rails. Stay on
// the passenger side of the driver's seat and in front of the rear shelf.
const clearHalf = 0.17;
const minZ = doors[0].z - clearHalf,
  maxZ = 5.76;
const doorway = (z: number) => doors.some((d) => Math.abs(z - d.z) <= clearHalf + 1e-9);
function bounds(z: number): [number, number] {
  if (doorway(z)) return [z < 0 ? 0.34 : 0, 1];
  if (z < -4.78) return [0.215 + 0.125 * smooth((-z - 4.78) / 0.23), 0.355];
  if (z < -3.76) return [0.19, 0.35];
  if (z > 3.76) {
    // At arm's length from the brass lip, below the overhead sign.
    // On the right leave the standing shelf and the rear stanchion clear.
    return [0, z < 4.45 ? 0.46 : 0.35];
  }
  // The saloon is asymmetric. The pairs are on the left. The tightest
  // passage is between the brass poles at x=-.038 and x=.535.
  const pole = Math.abs(z - Math.round(z / 1.77) * 1.77) < 0.23;
  return pole ? [0.15, 0.345] : [0.105, 0.39];
}

// The foot lands on each individual tread. The head follows distance along
// the stair, including when a player turns around or loads a saved position.
function eyeHeight({ x, z }: Horizontal) {
  let y = spec.highFloor + (spec.vestibule - spec.highFloor) * smooth((Math.abs(z) - 4.59) / 0.16);
  if (doorway(z)) {
    let last: number = spec.vestibule;
    for (const { edge, top } of steps) {
      y += (top - last) * smooth((x - edge + 0.095) / 0.19);
      last = top;
    }
  }
  return y + 1.554;
}

export const sparakoff = createSaloon({
  lengths: spec.lengths,
  centres: [0],
  doors,
  seats: seatLayout(),
  bounds,
  eyeHeight,
  opening: (d) => [d.z - clearHalf - 1e-9, d.z + clearHalf + 1e-9],
  halfWidth: spec.width / 2,
  joint: 0,
  reach: [minZ, maxZ],
  lane: 0.25,
  oneWay: true,
  ownDoorOnly: true,
  // The excursion car reserves no seats for generic commuter extras.
  occupied: () => false,
  sections: sparakoffSections,
  floorAt: (p) => floorHeight(0, p.x, p.z),
  cushion: (s) => s.floor + 0.5,
  // A seat can be picked from beside its cushion or the table end,
  // never through the tall shared back of the next booth.
  pick: { angle: 0.17, reaches: (_x, z, s) => z * s.facing <= 0.15 && Math.abs(z) <= 0.67 },
  desk: { z: -minZ - 0.75, x: 0.4 },
  entry: { reach: 1.6, through: 0.99, aside: 0.99, pitch: -0.16 },
  seatPose: (s) => ({
    i: 0,
    f: 0,
    x: s.x,
    y: s.eyeY,
    z: s.z - 0.055 * s.facing,
    yaw: s.yaw - Math.sign(s.x) * s.facing * (Math.abs(s.x) > 0.7 ? 0.72 : 0.17),
    pitch: -0.075,
  }),
});
