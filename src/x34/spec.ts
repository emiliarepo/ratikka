import { clamp, type Route, type Section } from '../core/route.js';
export { sectionPoint } from '../valmet/spec.js';
import { sectionPoint } from '../valmet/spec.js';

// Forward is -Z. The centre body's pins extend 2.15 m beyond its pivots.
export const centres = [-9.225, 0, 9.225];
const doors = [-11.9, -7.17, 0, 7.17, 11.9].map((at) => {
  const section = at < 0 ? 0 : at > 0 ? 2 : 1;
  const single = Math.abs(at) > 10;
  return Object.freeze({
    section,
    z: at - centres[section],
    side: 1,
    single,
    width: single ? 0.94 : 1.5,
    sill: 0.36,
    entryOffset: 0,
  });
});
export const x34Spec = Object.freeze({
  variant: 'X34',
  length: 27.6,
  width: 2.4,
  height: 3.83,
  lengths: Object.freeze([9.15, 9.3, 9.15]),
  bogies: Object.freeze([-9.65, -2.5, 2.5, 9.65]),
  ramp: Object.freeze({ start: 0.95, end: 1.75 }),
  axleSpacing: 1.7,
  wheelDiameter: 0.68,
  gauge: 1,
  lowFloor: 0.36,
  highFloor: 0.52,
  doors: Object.freeze(doors),
  seats: 74,
  folding: 14,
  standing: 100,
  massKg: 41600,
  powerKW: 520,
  driver: Object.freeze({ section: 0, x: 0, y: 1.92, z: -3.335 }),
  collector: Object.freeze({ section: 0, z: -0.425, nominalHeight: 5.5 }),
  doubleEnded: false,
});

export function floorHeight(section: number, _x: number, z: number) {
  const at = centres[section] + z;
  const { bogies, ramp, lowFloor, highFloor } = x34Spec;
  const distance = Math.min(Math.abs(Math.abs(at) - bogies[2]), Math.abs(Math.abs(at) - bogies[3]));
  return lowFloor + (highFloor - lowFloor) * clamp((ramp.end - distance) / (ramp.end - ramp.start), 0, 1);
}

function chord(a: Pick<Section, 'x' | 'y' | 'z'>, b: Pick<Section, 'x' | 'y' | 'z'>): Section {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    yaw: Math.atan2(dx, dz),
    pitch: Math.atan2(a.y - b.y, Math.hypot(dx, dz)),
  };
}

// The joints are off the rail centreline on a curve. Solve the centre
// truck chord symmetrically about s, then each outer truck from its pin.
export function articulation(route: Route, s: number) {
  let half = 2.5;
  for (let i = 0; i < 4; i++) {
    const a = route.pose(s + half),
      b = route.pose(s - half);
    half += (5 - Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)) / 2;
  }
  const middle = chord(route.pose(s + half), route.pose(s - half));
  const stations = [0, s + half, s - half, 0];
  function end(sign: number) {
    const pin = sectionPoint(middle, 0, sign * 4.65);
    let at = s - sign * 9.65;
    for (let i = 0; i < 6; i++) {
      const p = route.pose(at);
      at -= sign * (5 - Math.hypot(p.x - pin.x, p.y - pin.y, p.z - pin.z));
    }
    stations[sign < 0 ? 0 : 3] = at;
    const truck = route.pose(at);
    const pose = sign < 0 ? chord(truck, pin) : chord(pin, truck);
    return { ...pose, ...sectionPoint(pose, 0, sign * 2.075) };
  }
  return { parts: [end(-1), middle, end(1)], stations };
}
export function x34Sections(route: Route, s: number) {
  return articulation(route, s).parts;
}
export function boardingPoints(parts: readonly Section[]) {
  return doors.map(({ section, z, sill }) => {
    const part = parts[section],
      p = sectionPoint(part, 1.35, z);
    return {
      ...p,
      y: p.y + sill,
      ux: -Math.cos(part.yaw),
      uz: Math.sin(part.yaw),
      height: (_depth: number) => p.y + sill,
    };
  });
}
