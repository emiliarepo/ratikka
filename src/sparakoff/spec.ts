import type { Route, Section } from "../core/route.js";

// Metres in the HM V body frame, +X towards the kerb, -Z towards the cab.
// Tops of the rubber treads, excluding the narrow raised brass nosings.
export const steps = [0, 1, 2].map((i) => ({
  x: 0.66 + 0.195 * i,
  edge: 0.562 + 0.195 * i,
  top: 0.7695 - 0.164 * i,
}));
const doors = [-5.245, 5.245].map((z) =>
  Object.freeze({
    section: 0,
    z,
    width: 1.15,
    side: 1,
    entryOffset: 0,
    sill: steps[2].top,
    kind: "hinged",
  }),
);
export const sparakoffSpec = Object.freeze({
  variant: "HM V",
  length: 13.5,
  width: 2.3,
  lengths: Object.freeze([13.5]),
  bogies: Object.freeze([-3.59, 3.59]),
  axleSpacing: 1.678,
  wheelDiameter: 0.65,
  gauge: 1,
  highFloor: 0.872,
  vestibule: 0.86,
  doors: Object.freeze(doors),
  seats: 24,
  standing: 6,
  doubleEnded: false,
  driver: Object.freeze({ section: 0, x: -0.06, y: 2.165, z: -5.393 }),
  collector: Object.freeze({ section: 0, z: -2.58, nominalHeight: 5.5 }),
});

export function floorHeight(section: number, x: number, z: number) {
  if (section !== 0) throw new RangeError("HM V has one section");
  if (Math.abs(z) <= 4.67) return sparakoffSpec.highFloor;
  if (Math.abs(z) <= 5.82) {
    for (let i = steps.length - 1; i >= 0; --i) {
      if (x >= steps[i].edge) return steps[i].top;
    }
  }
  return sparakoffSpec.vestibule;
}

// The body hangs beyond both bogies. Using the full skin length for this
// chord would throw the vestibules and the seat cameras off on tight curves.
const chord = [sparakoffSpec.bogies[1] - sparakoffSpec.bogies[0]];
export function sparakoffSections(route: Route, s: number) {
  return route.sections(s, chord);
}
export function sectionPoint(p: Section, x: number, z: number) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw),
    u = z * Math.cos(p.pitch);
  return { x: p.x + x * c + u * s, y: p.y - z * Math.sin(p.pitch), z: p.z - x * s + u * c };
}
export function boardingPoints(parts: readonly Section[]) {
  return doors.map(({ section, z }) => {
    const part = parts[section],
      p = sectionPoint(part, 1.35, z);
    const height = (depth: number) => p.y + floorHeight(section, 1.35 - depth, z);
    return { ...p, y: height(0), ux: -Math.cos(part.yaw), uz: Math.sin(part.yaw), height };
  });
}

// Preserve the study's original order within each bay. Both the upholstery
// and the simulation iterate this plan, even when only low LOD is loaded.
export const booths = Array.from({ length: 4 }, (_, i) => (i - 1.5) * 1.77).flatMap((z) =>
  [-1, 1].map((side) => {
    const x = side < 0 ? -0.556 : 0.81,
      width = side < 0 ? 0.927 : 0.469;
    const benches = [-1, 1].map((facing) => {
      const localZ = z + facing * 0.624,
        floor = sparakoffSpec.highFloor;
      const seats = (side < 0 ? [-0.232, 0.232] : [0]).map((offset) => ({
        section: 0,
        x: x + offset,
        z: localZ,
        facing,
        floor,
        eyeY: floor + 1.208,
        yaw: facing === 1 ? 0 : Math.PI,
      }));
      return { z: localZ, facing, seats };
    });
    return { x, z, width, benches };
  }),
);
export function seatLayout() {
  return booths.flatMap((b) => b.benches.flatMap((row) => row.seats.map((s) => ({ ...s, localZ: s.z }))));
}
