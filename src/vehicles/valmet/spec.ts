import type {Route, Section} from '../../core/route.js';

// Metres in the Three vehicle frame. Forward is -Z and the kerb is +X.
const doors = [
  [0, -3.39, 1.58],
  [0, 2.88, 1.58],
  [1, 0, 1.52],
  [2, -2.88, 1.58],
  [2, 3.54, 1.58],
].map(([section, z, width]) =>
  Object.freeze({
    section,
    z,
    width,
    side: 1,
    // The cab bulkhead covers the forward part of the first vestibule.
    entryOffset: section === 0 && z < 0 ? 0.41 : 0,
    sill: section === 1 ? 0.39 : 0.36,
    kind: section === 1 ? 'plug' : 'fold',
  }),
);

export const valmetSpec = Object.freeze({
  variant: 'MLNRV II',
  length: 26.52,
  width: 2.3,
  lengths: Object.freeze([10.06, 6.4, 10.06]),
  bogies: Object.freeze([-9.6, -3.2, 3.2, 9.6]),
  axleSpacing: 1.8,
  wheelDiameter: 0.72,
  gauge: 1,
  highFloor: 0.91,
  lowFloor: 0.39,
  doors: Object.freeze(doors),
  seats: 49,
  standing: 120,
  massKg: 33500,
  powerKW: 312,
  driver: Object.freeze({ section: 0, x: 0, y: 2.066, z: -3.674 }),
  collector: Object.freeze({ section: 0, z: -1.55, nominalHeight: 5.5 }),
  doubleEnded: false,
});

export function floorHeight(section:number, x:number, z:number) {
  if (section === 1) {
    const d = Math.abs(z);
    return d < 1.53 ? 0.39 : d < 1.79 ? 0.56 : d < 2.05 ? 0.735 : 0.91;
  }
  if (doors.some((d) => d.section === section && Math.abs(z - d.z) < d.width / 2)) {
    if (x > 0.89) return 0.36;
    if (x > 0.64) return 0.545;
    if (x > 0.39) return 0.73;
  }
  return 0.91;
}

// Chords between truck centres. Let the cab and tail swing outside the rails.
export function valmetSections(route:Route, s:number) {
  const sections = route.sections(s, [6.4, 6.4, 6.4]);
  for (const i of [0, 2]) {
    const p = sections[i],
      offset = (i - 1) * 1.83;
    p.x += Math.sin(p.yaw) * Math.cos(p.pitch) * offset;
    p.y -= Math.sin(p.pitch) * offset;
    p.z += Math.cos(p.yaw) * Math.cos(p.pitch) * offset;
  }
  return sections;
}

// Both the boarding crowd and the collector need a point in the same
// chord frame used by the renderer. The step at the front sits behind
// the driver's partition, so target the rear half of that opening.
export function sectionPoint(p:Section,x:number,z:number){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw),u=z*Math.cos(p.pitch)
  return {x:p.x+x*c+u*s,y:p.y-z*Math.sin(p.pitch),z:p.z-x*s+u*c}
}
export function boardingPoints(parts:readonly Section[]){
  return doors.map(({section,z,entryOffset})=>{
    const part=parts[section],localZ=z+entryOffset
    const p=sectionPoint(part,1.35,localZ)
    return {...p,y:p.y+floorHeight(section,1.35,localZ),ux:-Math.cos(part.yaw),uz:Math.sin(part.yaw),
      height:(depth:number)=>p.y+floorHeight(section,1.35-depth,localZ)}
  })
}
