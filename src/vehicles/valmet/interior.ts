import type { Horizontal } from '../../core/stride.js';
import type { Seat } from '../saloon/layout.js';
import { smooth } from '../../core/route.js';
import { createSaloon } from '../saloon/index.js';
import { occupied } from '../saloon/layout.js';
import { valmetSpec as spec, valmetSections, floorHeight } from './spec.js';

type Door = typeof spec.doors[number] & {localZ:number};
interface Place extends Seat {
  localZ:number
  fold:boolean
  floor:number
  eyeY:number
  yaw:number
}
export const lengths = spec.lengths;
const offset = (lengths[0] + lengths[1]) / 2;
export const centres = [-offset, 0, offset];
// Session positions use continuous z. Retain the renderer coordinate too.
function globalize<T extends {section:number,z:number}>(d:T) {
  return { ...d, localZ: d.z, z: centres[d.section] + d.z };
}
export const doors = spec.doors.map(globalize);

// Available before any high-detail car is constructed. Test the full ordered
// list against saloon() so a mesh revision cannot silently change seat IDs.
export function seatLayout() {
  const result:Place[] = [];
  function row(section:number, z:number, xs:number[], facing = 1, fold = false) {
    for (const x of xs) {
      const floor = floorHeight(section, x, z);
      const yaw = fold ? -Math.PI / 2 : facing === 1 ? 0 : Math.PI;
      result.push(globalize({ section, x, z, facing, fold, floor, eyeY: floor + 1.18, yaw }));
    }
  }
  for (const section of [0, 2]) {
    const first = section === 0 ? -2.17 : -1.719;
    for (let i = 0; i < 6; i++) row(section, first + i * .742, [-.857, -.427, .855]);
  }
  for (const s of [-1, 1]) {
    row(1, s * 2.31, [-.862, -.429, .865], -s);
    row(1, s * 1.211, [-.85, .85], s);
  }
  for (const z of [-.446, 0, .446]) row(1, z, [-.842], 1, true);
  return result.sort((a, b) => a.z - b.z || a.x - b.x);
}
export const seats = seatLayout();
/** Six rows of three between the front doors, in the order used by Fleet. */
export const frontRows = seats.filter(s => s.section === 0 && s.x < -.6);
const folding = seats.flatMap((s, i) => s.fold ? [i] : []);
/** The three seats across from the low door are up in a tram where nobody sits on them. Prams and wheelchairs stand there. */
export const foldedUp = (number:number) => folding.every(i => !occupied(number, i));
export const jointHalf = .304;
const sectionOf = (z:number) => z < -lengths[1] / 2 ? 0 : z <= lengths[1] / 2 ? 1 : 2;

// The partition ends at local z=-3.253 beside the front folding leaves.
// Enter through the rear half of that doorway and stay clear of handrails.
const minZ = centres[0] - 3.01, maxZ = centres[2] + 4.01;
function opening(d:Door):[number,number] {
  const half = d.width / 2 - (d.kind === 'fold' ? .34 : .21);
  return [Math.max(minZ, d.z - half), d.z + half];
}
const doorway = (z:number) => doors.some(d => { const [lo, hi] = opening(d); return z >= lo && z <= hi; });
function bounds(z:number):[number,number] {
  if (doorway(z)) return [z < -10.8 ? .02 : -.34, 1];
  if (Math.abs(z) < 1.26) return [-.34, .33];
  if (Math.abs(Math.abs(z) - 3.2) < .51) return [-.32, .39];
  return [0, .345]; // poles at -.188 and +.590
}

const standingEye = 1.59;
// Foot contact stays on the native tread. Ease only the eye over each nosing
// as a function of distance, so reversing or restoring a walk needs no timer.
function eyeHeight(p:Horizontal) {
  const i = sectionOf(p.z);
  const local = p.z - centres[i];
  const d = i === 1 ? Math.abs(local) : p.x;
  const sample = (u:number) => i === 1 ? floorHeight(i, p.x, u) : floorHeight(i, u, local);
  const lo = sample(d - .085), hi = sample(d + .085);
  if (lo === hi) return lo + standingEye;
  const edges = i === 1 ? [1.53, 1.79, 2.05] : [.39, .64, .89];
  const edge = edges.find(e => Math.abs(e - d) <= .085001);
  if (edge === undefined) throw Error("Missing tread");
  return standingEye + lo + (hi - lo) * smooth((d - edge + .085) / .17);
}

export const valmet = createSaloon({
  lengths, centres, doors, seats, opening, bounds, eyeHeight,
  halfWidth: spec.width / 2, joint: jointHalf, reach: [minZ, maxZ], lane: .19, oneWay: true,
  sections: valmetSections,
  floorAt({ x, z }) { const i = sectionOf(z); return floorHeight(i, x, z - centres[i]); },
  cushion: s => s.floor + .5,
  pick: { angle: .2, reaches: (x, z) => Math.hypot(x, z) <= 1.65 && Math.abs(z) <= .85 },
  desk: { z: -minZ - .75, x: .4 },
  entry: { reach: 1.6, through: .99, aside: .99, pitch: -.16 },
  blocked: (number, i) => seats[i].fold && foldedUp(number),
  seatPose: s => ({ i: s.section, f: 0, x: s.x - .055 * Math.sin(s.yaw), y: s.eyeY,
    z: s.z - .055 * Math.cos(s.yaw),
    yaw: s.yaw - (s.fold || Math.abs(s.x) < .7 ? 0 : .72 * Math.sign(s.x) * s.facing), pitch: -.075 }),
});
