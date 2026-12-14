import type { Route } from '../core/route.js';
import type { Horizontal, WalkInput, WalkGround, Walker } from '../core/stride.js';
import type { BodyState, DoorState, RestState, Position, PlatformGround, Rider } from '../interior/index.js';
import type { Seat } from '../interior/layout.js';
import { clamp, smooth } from '../core/route.js';
import { stepWalker } from '../core/stride.js';
import { occupied } from '../interior/layout.js';
import { openAtRest as stopped, sideOf } from '../interior/index.js';
import { valmetSpec as spec, valmetSections, floorHeight } from './spec.js';

type Rest = RestState & DoorState & {doors:number};
type Car = BodyState & Rest;
type Door = typeof spec.doors[number] & {localZ:number};
interface Place extends Seat {
  localZ:number
  fold:boolean
  floor:number
  eyeY:number
  yaw:number
}
export { occupied, sideOf };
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
    row(1, s * 2.407, [-.862, -.429, .865], -s);
    row(1, s * 1.211, [-.85, .85], s);
  }
  for (const z of [-.446, 0, .446]) row(1, z, [-.842], 1, true);
  return result.sort((a, b) => a.z - b.z || a.x - b.x);
}
export const seats = seatLayout();
export function freeSeat(number:number, index:number) {
  return Number.isInteger(index) && seats[index] && !occupied(number, index)
    ? index : seats.findIndex((_, i) => !occupied(number, i));
}

export const jointHalf = .304;
export function sectionAt(z:number) {
  for (let i = 0; i < 2; i++) {
    const d = z - (i ? 1 : -1) * lengths[1] / 2;
    if (d < -jointHalf) return { i, f: 0 };
    if (d <= jointHalf) return { i, f: (d + jointHalf) / (2 * jointHalf) };
  }
  return { i: 2, f: 0 };
}
export function floorAt({ x, z }:Horizontal) {
  const { i } = sectionAt(z);
  return floorHeight(i, x, z - centres[i]);
}

// The partition ends at local z=-3.253 beside the front folding leaves.
// Enter through the rear half of that doorway and stay clear of handrails.
export const minZ = centres[0] - 3.01, maxZ = centres[2] + 4.01;
function opening(d:Door):[number,number] {
  const half = d.width / 2 - (d.kind === 'fold' ? .34 : .21);
  return [Math.max(minZ, d.z - half), d.z + half];
}
export function beside(p:{z:number}, side = 1) {
  if (side !== 1) return;
  return doors.find(d => {
    const [lo, hi] = opening(d);
    return p.z >= lo && p.z <= hi;
  });
}
function bounds(z:number):[number,number] {
  if (beside({ z })) return [z < -10.8 ? .02 : -.34, 1];
  if (Math.abs(z) < 1.26) return [-.34, .33];
  if (Math.abs(Math.abs(z) - 3.2) < .51) return [-.32, .39];
  return [0, .345]; // poles at -.188 and +.590
}
export function aisle(z = 0, bearing = 0, pitch = -.105, x = .19) {
  z = clamp(z, minZ, maxZ);
  return { x: clamp(x, ...bounds(z)), z, bearing, pitch };
}
const corridor:WalkGround<Walker> = {
  move(p, dx, dz) {
    const z = clamp(p.z + dz, minZ, maxZ);
    const [lo, hi] = bounds(z);
    // Slide back into the aisle instead of climbing a stairwell side wall.
    const x = clamp(p.x + dx, lo, hi);
    if (Math.abs(x - p.x) > Math.abs(dx) + 1e-8) {
      p.x += clamp(x - p.x, -Math.abs(dz), Math.abs(dz));
    } else {
      p.x = x;
      p.z = z;
    }
    return true;
  },
};
export function stride(p:Walker, velocity:Horizontal, input:WalkInput, dt:number) {
  // Session already ticks at fixed intervals. Also accept whole display frames.
  const n = Math.max(1, Math.ceil(dt * 120));
  for (let i = 0; i < n; i++) stepWalker(p, velocity, input, dt / n, corridor);
}

const standingEye = 1.59;
// Foot contact stays on the native tread. Ease only the eye over each nosing
// as a function of distance, so reversing or restoring a walk needs no timer.
function eyeHeight(p:Horizontal) {
  const { i } = sectionAt(p.z);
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
export function seatInSight(p:Rider, number:number) {
  const c = Math.cos(p.pitch), y = eyeHeight(p);
  const dx = Math.sin(p.bearing) * c, dy = Math.sin(p.pitch), dz = -Math.cos(p.bearing) * c;
  let best = Math.cos(.20), hit = -1;
  for (const [i, s] of seats.entries()) {
    const x = s.x - p.x, z = s.z - p.z, h = s.floor + .50 - y;
    if (Math.hypot(x, z) > 1.65 || Math.abs(z) > .85) continue;
    const dot = (x * dx + h * dy + z * dz) / Math.hypot(x, h, z);
    if (dot > best) { best = dot; hit = i; }
  }
  return hit >= 0 && !occupied(number, hit) ? hit : -1;
}
export function stand(index:number) {
  const s = seats[index];
  return s ? aisle(s.z, -s.yaw) : null;
}
export function interiorPose(p:Rider|null, index = -1) {
  if (index !== -1) {
    const s = seats[index];
    if (!s) return null;
    return { i: s.section, f: 0, x: s.x - .055 * Math.sin(s.yaw), y: s.eyeY,
      z: s.z - .055 * Math.cos(s.yaw),
      yaw: s.yaw - (s.fold || Math.abs(s.x) < .7 ? 0 : .72 * Math.sign(s.x) * s.facing),
      pitch: -.075 };
  }
  if (!p) return null;
  return { ...sectionAt(p.z), x: p.x, y: eyeHeight(p),
    z: p.z, yaw: -p.bearing, pitch: p.pitch };
}
export const openAtRest = (t:Rest) => stopped(t) && sideOf(t) === 1;

export function portals(route:Route, t:BodyState & DoorState) {
  if (sideOf(t) !== 1) return [];
  const parts = valmetSections(route, t.s);
  return doors.map(d => {
    const a = parts[d.section], c = Math.cos(a.yaw), s = Math.sin(a.yaw);
    const u = d.localZ * Math.cos(a.pitch);
    const x = a.x + u * s, z = a.z + u * c, y = a.y - d.localZ * Math.sin(a.pitch);
    return { ...d, y, yaw: a.yaw,
      project: (p:Horizontal) => ({ out: (p.x - x) * c - (p.z - z) * s,
        along: ((p.x - x) * s + (p.z - z) * c) / Math.cos(a.pitch) }),
      point: (out:number, along = 0) => ({ x: x + out * c + along * s * Math.cos(a.pitch),
        z: z - out * s + along * c * Math.cos(a.pitch) }) };
  });
}
export function entrance(route:Route, t:Car, p:Position) {
  if (!openAtRest(t)) return null;
  let nearest:{d:ReturnType<typeof portals>[number],out:number,along:number,distance:number}|null = null;
  for (const d of portals(route, t)) {
    const { out, along } = d.project(p);
    const distance = Math.hypot(along, out - spec.width / 2);
    if (out < .86 || Math.abs(p.y - d.y) > .95 || distance > (nearest?.distance ?? 8)) continue;
    nearest = { d, out, along, distance };
  }
  return nearest;
}
export function board(route:Route, t:Car, p:Position & Partial<Rider>) {
  const portal = entrance(route, t, p);
  if (!portal) return null;
  return enter(portal,p);
}
export function enter(portal:NonNullable<ReturnType<typeof entrance>>, p:Partial<Rider>) {
  const { d, out, along } = portal;
  const through = out < 1.6 && Math.abs(along) < d.width / 2 - .17;
  const [lo, hi] = opening(d);
  return aisle(through ? clamp(d.z + along, lo, hi) : (lo + hi) / 2,
    through && p.bearing !== undefined && Number.isFinite(p.bearing) ? p.bearing + d.yaw : -Math.PI / 2,
    through ? p.pitch : -.16, .99);
}
export function landing(route:Route, t:Car, ground:PlatformGround, z:number) {
  if (!openAtRest(t)) return null;
  const ordered = portals(route, t).sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z));
  for (const d of ordered) for (const out of [1.73, 2.1, 2.5, 2.9]) {
    const { x, z } = d.point(out,d.entryOffset);
    const p = ground.surface(x, z, d.y + d.sill);
    if (p?.kind === 'platform' && !p.blocked && Math.abs(p.y - d.y) < .65)
      return { x, y: p.y, z, bearing: Math.PI / 2 - d.yaw, pitch: -.061 };
  }
  return null;
}
export function guardBody(route:Route, t:BodyState & RestState, p:Position, previous:Horizontal) {
  if (t.stop < 0 || Math.abs(t.speed) > .01) return;
  const parts = valmetSections(route, t.s);
  for (const [i, a] of parts.entries()) {
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw);
    const u = (p.x - a.x) * s + (p.z - a.z) * c;
    if (Math.abs(u) > lengths[i] / 2 + .04 || Math.abs(p.y - a.y) > 1.65) continue;
    const old = (previous.x - a.x) * c - (previous.z - a.z) * s;
    const x = (p.x - a.x) * c - (p.z - a.z) * s;
    const side = Math.sign(old);
    if (Math.abs(old) < 1.15 || side * x >= Math.min(1.38, Math.abs(old))) continue;
    const push = side * 1.38 - x;
    p.x += push * c;
    p.z -= push * s;
    return;
  }
}
