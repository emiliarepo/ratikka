import { clamp, smooth, type Route } from "../core/route.js";
import { stepWalker, type Horizontal, type WalkInput, type WalkGround, type Walker } from "../core/stride.js";
import {
  openAtRest as stopped,
  sideOf,
  type BodyState,
  type DoorState,
  type RestState,
  type Position,
  type PlatformGround,
  type Rider,
} from "../interior/index.js";
import {
  sparakoffSpec as spec,
  sparakoffSections,
  sectionPoint,
  seatLayout,
  floorHeight,
  steps,
} from "./spec.js";

type Rest = RestState & DoorState & { doors: number };
type Car = BodyState & Rest;
export { sideOf, seatLayout };
export const lengths = spec.lengths,
  centres = [0];
export const doors = spec.doors.map((d) => ({ ...d, localZ: d.z }));
export const seats = seatLayout();
// The excursion car reserves no seats for generic commuter extras.
export function occupied(_number: number, _index: number) {
  return false;
}
export function freeSeat(number: number, index: number) {
  return Number.isInteger(index) && seats[index] && !occupied(number, index)
    ? index
    : seats.findIndex((_, i) => !occupied(number, i));
}
export function sectionAt(_z: number) {
  return { i: 0, f: 0 };
}
export function floorAt(p: Horizontal) {
  return floorHeight(0, p.x, p.z);
}

// Allow for the door pulls, the inward sweep and both rails. Stay on
// the passenger side of the driver's seat and in front of the rear shelf.
const clearHalf = 0.17;
export const minZ = doors[0].z - clearHalf,
  maxZ = 5.76;
export function beside(p: { z: number }, side = 1) {
  if (side === 1) return doors.find((d) => Math.abs(p.z - d.z) <= clearHalf + 1e-9);
}
function bounds(z: number): [number, number] {
  const door = beside({ z });
  if (door) return [z < 0 ? 0.34 : 0, 1];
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
export function aisle(z = 0, bearing = 0, pitch = -0.105, x = 0.25): Rider {
  z = clamp(z, minZ, maxZ);
  return { x: clamp(x, ...bounds(z)), z, bearing, pitch };
}
const corridor: WalkGround<Walker> = {
  move(p, dx, dz) {
    const z = clamp(p.z + dz, minZ, maxZ);
    const [lo, hi] = bounds(z);
    const x = clamp(p.x + dx, lo, hi);
    if (Math.abs(x - p.x) > Math.abs(dx) + 1e-9) {
      // A turn out of a well first climbs its steps. Never jump sideways
      // through a handrail or into the next bank of seats.
      p.x += clamp(x - p.x, -Math.abs(dz), Math.abs(dz));
    } else {
      p.x = x;
      p.z = z;
    }
    return true;
  },
};
export function stride(
  p: Walker,
  velocity: Horizontal,
  input: WalkInput,
  dt: number,
  train?: DoorState & { doors: number },
) {
  const ticks = Math.max(1, Math.ceil(dt * 120));
  for (let i = 0; i < ticks; ++i) {
    stepWalker(p, velocity, input, dt / ticks, corridor);
    // Session can supply its current door fraction. Keep a lingering rider
    // inside the sweep as the leaves start to close, even with no input.
    if (train && beside(p)) {
      const open = !train.flip && train.doorSide === 1 ? train.doors : 0;
      const limit = 0.35 + 0.65 * smooth((open - 0.68) / 0.1);
      if (p.x > limit) {
        p.x = limit;
        velocity.x = Math.min(0, velocity.x);
      }
    }
  }
}

// The foot lands on each individual tread. The head follows distance along
// the stair, including when a player turns around or loads a saved position.
function eyeHeight({ x, z }: Horizontal) {
  let y = spec.highFloor + (spec.vestibule - spec.highFloor) * smooth((Math.abs(z) - 4.59) / 0.16);
  if (beside({ z })) {
    let last: number = spec.vestibule;
    for (const { edge, top } of steps) {
      y += (top - last) * smooth((x - edge + 0.095) / 0.19);
      last = top;
    }
  }
  return y + 1.554;
}
export function stand(index: number) {
  const seat = seats[index];
  return seat ? aisle(seat.z, -seat.yaw) : null;
}
export function seatInSight(p: Rider, number: number) {
  const c = Math.cos(p.pitch),
    y = eyeHeight(p);
  const dx = Math.sin(p.bearing) * c,
    dy = Math.sin(p.pitch),
    dz = -Math.cos(p.bearing) * c;
  let best = Math.cos(0.17),
    hit = -1;
  for (const [i, seat] of seats.entries()) {
    const x = seat.x - p.x,
      z = seat.z - p.z,
      h = seat.floor + 0.5 - y;
    // A seat can be picked from beside its cushion or the table end,
    // never through the tall shared back of the next booth.
    if (z * seat.facing > 0.15 || Math.abs(z) > 0.67) continue;
    const dot = (x * dx + h * dy + z * dz) / Math.hypot(x, h, z);
    if (dot > best) {
      best = dot;
      hit = i;
    }
  }
  return hit >= 0 && !occupied(number, hit) ? hit : -1;
}
export function interiorPose(p: Rider | null, index = -1) {
  if (index !== -1) {
    const seat = seats[index];
    if (!seat) return null;
    const glance = Math.abs(seat.x) > 0.7 ? 0.72 : 0.17;
    return {
      i: 0,
      f: 0,
      x: seat.x,
      y: seat.eyeY,
      z: seat.z - 0.055 * seat.facing,
      yaw: seat.yaw - Math.sign(seat.x) * seat.facing * glance,
      pitch: -0.075,
    };
  }
  return p && { i: 0, f: 0, x: p.x, y: eyeHeight(p), z: p.z, yaw: -p.bearing, pitch: p.pitch };
}

export function openAtRest(t: Rest) {
  return !t.flip && sideOf(t) === 1 && stopped(t);
}
export function portals(route: Route, t: BodyState & DoorState) {
  if (t.flip || sideOf(t) !== 1) return [];
  const [part] = sparakoffSections(route, t.s);
  const c = Math.cos(part.yaw),
    s = Math.sin(part.yaw);
  return doors.map((d) => {
    const { x, y, z } = sectionPoint(part, 0, d.z);
    return {
      ...d,
      y,
      yaw: part.yaw,
      project: (p: Horizontal) => ({
        out: (p.x - x) * c - (p.z - z) * s,
        along: ((p.x - x) * s + (p.z - z) * c) / Math.cos(part.pitch),
      }),
      point(out: number, along = 0) {
        const { x, z } = sectionPoint(part, out, d.z + along);
        return { x, z };
      },
    };
  });
}
export function entrance(route: Route, t: Car, p: Position) {
  if (!openAtRest(t)) return null;
  let nearest: {
    d: ReturnType<typeof portals>[number];
    out: number;
    along: number;
    distance: number;
  } | null = null;
  for (const d of portals(route, t)) {
    const { out, along } = d.project(p);
    const distance = Math.hypot(along, out - spec.width / 2);
    if (
      !Number.isFinite(distance) ||
      !Number.isFinite(p.y) ||
      out < 0.86 ||
      Math.abs(p.y - d.y) > 0.95 ||
      distance > (nearest?.distance ?? 8)
    )
      continue;
    nearest = { d, out, along, distance };
  }
  return nearest;
}
export function enter(portal: NonNullable<ReturnType<typeof entrance>>, p: Partial<Rider>) {
  const { d, along, out } = portal;
  const through = out < 1.6 && Math.abs(along) < d.width / 2 - 0.17;
  const bearing =
    through && p.bearing !== undefined && Number.isFinite(p.bearing) ? p.bearing + d.yaw : -Math.PI / 2;
  return aisle(
    d.z + (through ? clamp(along, -clearHalf, clearHalf) : 0),
    bearing,
    through && Number.isFinite(p.pitch) ? p.pitch : -0.16,
    0.99,
  );
}
export function board(route: Route, t: Car, p: Position & Partial<Rider>) {
  const portal = entrance(route, t, p);
  return portal && enter(portal, p);
}
export function landing(route: Route, t: Car, ground: PlatformGround, z: number) {
  if (!openAtRest(t)) return null;
  const atDoor = beside({ z });
  const ordered = portals(route, t).sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z));
  for (const d of ordered) {
    // If a player is walking through a specific doorway, a missing
    // platform there must never send them to the opposite end of the car.
    if (atDoor && atDoor.z !== d.z) continue;
    for (const out of [1.73, 2.1, 2.5, 2.9]) {
      const p = d.point(out);
      const here = ground.surface(p.x, p.z, d.y + d.sill);
      if (here?.kind === "platform" && !here.blocked && Math.abs(here.y - d.y) < 0.65)
        return { ...p, y: here.y, bearing: Math.PI / 2 - d.yaw, pitch: -0.061 };
    }
  }
  return null;
}
export function guardBody(route: Route, t: BodyState & RestState, p: Position, previous: Horizontal) {
  if (t.stop < 0 || Math.abs(t.speed) > 0.01) return;
  const [a] = sparakoffSections(route, t.s);
  const c = Math.cos(a.yaw),
    s = Math.sin(a.yaw);
  const u = ((p.x - a.x) * s + (p.z - a.z) * c) / Math.cos(a.pitch);
  if (Math.abs(u) > spec.length / 2 + 0.04 || Math.abs(p.y - a.y + u * Math.sin(a.pitch)) > 1.65) return;
  const old = (previous.x - a.x) * c - (previous.z - a.z) * s;
  const x = (p.x - a.x) * c - (p.z - a.z) * s,
    side = Math.sign(old);
  if (Math.abs(old) < spec.width / 2 || side * x >= Math.min(1.38, Math.abs(old))) return;
  const push = side * 1.38 - x;
  p.x += push * c;
  p.z -= push * s;
}
