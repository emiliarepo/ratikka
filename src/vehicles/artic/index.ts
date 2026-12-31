import { HUB, hubs, pairOfBlades } from '../../render/optics/cinema.js';
import { lengths as x54, type Seat } from '../saloon/layout.js';
import type { Train } from '../../travel/session.js';
import { fleetFor, finishesByFleet, type Livery, type Variant } from './livery.js';
import * as THREE from 'three';
import { finishes, slimLamps } from './finishes.js';
import { follows } from '../saloon/daylit.js';
import { joint } from './joint.js';
import { quiver } from '../shiver.js';
import type { StopName } from './prints.js';
import { leftBehind } from '../saloon/leftbehind.js';
import { namesake } from '../saloon/lived.js';
import { driverSeat } from '../desk/console.js';
import { dashboard } from '../desk/dashboard.js';
import { wipers, x54Nose } from './cab.js';
import { articPanel, articCab } from './console.js';
import { cabIn } from '../saloon/cab-glass.js';
import { bodySteps, type BodySection, type DoorMotion } from './body.js';
import { complete, type Work } from '../../core/works.js';
import { joinShut } from './shut.js';
import type { Shell } from './shell.js';
import type { collector } from './running.js';
import { modelled } from '../../render/models.js';

export interface Service {
  line?: string;
  destination?: string;
  /** The names of its stops, for the map above the doors. */
  stops?: readonly StopName[];
  detail: 'high' | 'low';
}
export interface Instruments {
  night: number;
  reverse: boolean;
  doorSide: number;
  time: number;
  weather: string;
  season: string;
  /** Whether the driver has the wipers on. Without a word from the driver they follow the weather. */
  wipers: boolean;
  clock: number;
  limit: number;
  wireHeight: number;
  nextStop?: string;
  nextStopSV?: string;
  nextStopCode?: string;
  distance: number;
}
export type VehicleState = Partial<Omit<Train, 'doorSide'> & Omit<Service, 'detail'> & Instruments>;
export type CarSection = { length: number; group: THREE.Group };
type Eye = { section: number; position: THREE.Vector3; yaw: number; pitch: number };
export interface Vehicle {
  group: THREE.Group;
  sections: CarSection[];
  seats: (Seat & { floor?: number; yaw?: number })[];
  driverEye: Eye;
  passengerEye: Eye;
  fleetNumber: number;
  length: number;
  livery: Livery | 'valmet' | 'sparakoff';
  update(state?: VehicleState): void;
  dispose(): void;
}

/** Is told where the eye is, for shapes that get finer close to it, and how far it is out of the saloon, from 0 to 1. Without a place it is inside. */
type Seen = { look(eye?: THREE.Vector3, outside?: number): number };
type Options = Partial<Service> & { variant?: Variant; livery?: Livery; fleetNumber?: number };

export function createTram(options: Options = {}) {
  return complete(tramSteps(options));
}

/** The same tram, made in steps. */
export function* tramSteps({
  line = '12',
  destination = 'Laajasalo',
  variant = 'X54',
  livery = fleetFor(line, variant),
  fleetNumber = livery === 'city' ? 638 : livery === 'jokeri' ? 611 : 441,
  detail = 'high',
  stops = [],
}: Options = {}): Work<Vehicle & Seen & { setStops(line: string, stops: readonly StopName[]): void;  livery: Livery }> {
  const palette = finishesByFleet[livery];
  if (!palette) throw new RangeError('Unknown livery ' + livery);
  const classic = variant === 'Artic',
    low = detail === 'low';
  const lengths = classic ? [8.8, 10, 8.8] : x54;
  const length = classic ? 27.6 : 34;
  const group = new THREE.Group(),
    doors: DoorMotion[] = [],
    collectors: ReturnType<typeof collector>[] = [],
    joints: ReturnType<typeof joint>[] = [],
    shells: Shell[] = [];
  group.name = variant + ' ' + fleetNumber;
  const { materials, daylight, map, setService, setNext, setLamps, setStops, look, ride } = finishes(line, destination, fleetNumber, low, { mark: palette.mark, lamps: modelled() }, false, classic || !follows() ? undefined : slimLamps);
  setStops(line, stops);
  let z = -length / 2;
  const sections: BodySection[] = [];
  for (const [i, length] of lengths.entries()) {
    yield;
    const section: BodySection = { length, group: new THREE.Group() };
    section.group.name = 'Section ' + (i + 1);
    section.group.position.z = z + length / 2;
    z += length;
    group.add(section.group);
    const shell = yield* bodySteps(section, i, lengths.length - 1, materials, low, classic, doors, collectors, palette, livery);
    if (shell) shells.push(shell);
    // Where the roof ends over the windows, aside of the middle and above the rails.
    section.group.userData.eaves = [1.2, 2.737];
    sections.push(section);
  }
  yield;
  for (let i = 1; i < sections.length; i++)
    joints.push(joint(sections[i - 1], sections[i], materials.paint, low));
  const tip = -sections[0].length / 2;
  const { arm, middle, turn, foot, long } = pairOfBlades();
  const desk = low ? null : articCab(x54Nose, {
    rake: 0.345, bow: 0.196, width: 1.02, blade: { x: hubs(), y: HUB, radius: arm, from: HUB + foot, to: HUB + foot + long, most: Math.sin(middle + turn) },
  }, 1.65, 'posts-x54');
  if (desk) {
    desk.position.z = tip;
    sections[0].group.add(desk);
  }
  const screen = desk && dashboard(desk, [0, 0, 0], articPanel, { line, destination }, 'VAUNU  ' + fleetNumber, [1, 1, 1, 1, 1]);
  const blades = low ? null : wipers(sections[0].group, tip);
  if (desk && screen && blades && !classic) {
    const rear = new THREE.Group();
    rear.rotation.y = Math.PI;
    sections[sections.length - 1].group.add(rear);
    const other = desk.twin();
    other.position.z = tip;
    other.add(screen.copy());
    rear.add(other);
    rear.add(blades.mesh.clone());
  }
  const cabs = (classic ? [sections[0]] : [sections[0], sections[sections.length - 1]]).map(({ shell, length }) =>
    cabIn(shell!, { eye: { x: 0, y: driverSeat.y, z: driverSeat.z - length / 2 }, desk: 1.35, top: 2.57, crew: fleetNumber }));
  namesake(sections, fleetNumber);
  const strew = !low && !classic && follows() ? leftBehind(sections[0].group, materials, { from: tip + 3.2, to: tip + 6.2, aside: 0.24, floor: 0.3605 }, fleetNumber) : undefined;
  const settle: ReturnType<typeof joinShut>[] = [];
  for (const root of new Set(doors.map(d => d.g.parent!))) {
    yield;
    settle.push(joinShut(root, doors.map(d => d.g).filter(g => g.parent === root)));
  }
  function update(state: VehicleState = {}) {
    const { speed = 0, doors: open = 0, doorSide = 1, night = 0, reverse = false, wireHeight = 5.5 } = state;
    const f = THREE.MathUtils.clamp(open, 0, 1);
    for (const { g, s, side, t, travel } of doors) {
      if (side !== doorSide) {
        g.position.set(quiver(g), 0, 0);
        continue;
      }
      g.position.x = s * 0.111 * Math.min(1, f * 6) + quiver(g);
      g.position.z = t * travel * Math.max(0, (f - 0.15) / 0.85);
    }
    for (const join of settle) join();
    for (const shell of shells) shell.settle();
    if (state.destination && (state.destination !== destination || state.line !== line)) {
      line = state.line ?? line;
      destination = state.destination;
      setService(line, destination);
    }
    setNext(state.nextStop);
    strew?.(state.season);
    screen?.refresh(speed, f, state, undefined, reverse);
    desk?.follow(state.brake ? -state.brake : state.traction ?? 0, f > 0, state.time);
    desk?.wipe(state.wipers);
    blades?.refresh(state);
    setLamps(reverse, night);
    ride(speed, reverse);
    // The driver changes ends to go the other way.
    for (const [i, drive] of cabs.entries()) drive(!cabs[1] || (i === 1) === reverse);
    daylight.value = 1 - 0.91 * night;
    for (const move of collectors) move(wireHeight);
    for (const connect of joints) connect();
  }
  update();
  function dispose() {
    for (const { leave } of shells) leave();
    group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry instanceof THREE.BufferGeometry && !o.geometry.userData.shared) o.geometry.dispose();
    });
    new Set(Object.values(materials)).forEach((m) => m.dispose());
    map.dispose();
    desk?.material.dispose();
    screen?.dispose();
    blades?.dispose();
    group.removeFromParent();
  }
  return {
    group,
    sections,
    seats: sections.flatMap(s => s.seats ?? []).sort((a, b) => a.section - b.section || a.z - b.z || a.x - b.x),
    length,
    livery,
    fleetNumber,
    update,
    look(eye?: THREE.Vector3, outside?: number) {
      for (const shell of shells) shell.look(eye);
      return look(eye, outside);
    },
    setStops,
    dispose,
    driverEye: { section: 0, position: new THREE.Vector3(0, driverSeat.y, tip + driverSeat.z), yaw: 0, pitch: driverSeat.pitch },
    passengerEye: { section: 0, position: new THREE.Vector3(0.914, 1.525, 0.735), yaw: -1.22, pitch: -0.13 },
  };
}
