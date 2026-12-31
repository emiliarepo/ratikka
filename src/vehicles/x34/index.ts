import { DASHES } from '../saloon/fabric.js';
import {seating} from '../saloon/portraits.js'
import * as T from 'three';
import { complete, type Work } from '../../core/works.js';
import { joinShut } from '../artic/shut.js';
import type { Route, Section } from '../../core/route.js';
import type { Service, Vehicle, VehicleState } from '../artic/index.js';
import { cabIn } from '../saloon/cab-glass.js';
import { batch } from '../artic/geometry.js';
import { finishes, type Materials } from '../artic/finishes.js';
import type { Behind } from '../saloon/glass.js';
import { driverSeat } from '../desk/console.js';
import { dashboard } from '../desk/dashboard.js';
import { articPanel, articCab } from '../artic/console.js';
import { joint } from '../artic/joint.js';
import { collector } from '../artic/running.js';
import { wheel } from '../wheel.js';
import { articulation, centres, x34Spec as spec } from './spec.js';
import { seats } from './interior.js';
import { seal, steel, tip, wiper, x34Nose } from './ends.js';
import { body, type Move } from './body.js';
import { saloon } from './saloon.js';
import { RAIL, ROW, hall, look as roomLook, room, strapPlaces } from './room.js';
import { dayIn, follows } from '../saloon/daylit.js';
import { leftBehind } from '../saloon/leftbehind.js';
import { namesake } from '../saloon/lived.js';
import { strapsAt } from '../artic/saloon.js';

export { x34Spec, x34Sections, floorHeight } from './spec.js';

export interface X34 extends Vehicle {
  livery: 'artic';
  spec: typeof spec;
  place(route: Route, s: number): Section[];
  /** Is told where the eye is, or nothing while it is inside. */
  look(eye?: T.Vector3): number;
  cabView(eye: T.Camera, look?: { yaw?: number; pitch?: number }): void;
}

const behind: Behind = {
  seat: 0xd7273c, wall: 0xb9bfbe, heights: [1.99, 1.29, 2.52, 2.55],
  fittings: { glass: 1.14, ceiling: 2.62, driver: 3.05, strip: [0.479, 0.041, 2.6], rail: [0.445, 2.35, 1.65], light: 0xffecd0 },
  row: [0.495, 0.926, DASHES],
};
/** The same with the lamps and the seats of Ultra. */
const rebuilt: Behind = { ...behind, fittings: { ...behind.fittings, strip: [roomLook.lamps[0][0], roomLook.lamps[0][1], 2.6], rail: [0.3, 2.6, 1.65], light: 0xa89c86 }, row: [...ROW, DASHES] };

function truck(parent: T.Group, materials: Materials, z: number, low: boolean) {
  const g = new T.Group(),
    b = batch(g, materials);
  g.name = 'Bogie';
  parent.add(g);
  g.position.z = z;
  const r = spec.wheelDiameter / 2;
  b.box(0x26303a, 0, 0.26, 0, 1.617, 0.219, 2.214);
  for (const s of [-1, 1]) {
    b.box(seal, s * 0.724, 0.127, 0, 0.14, 0.121, 0.929);
    for (const t of [-1, 1]) {
      const u = (t * spec.axleSpacing) / 2;
      wheel(b, s, r, u, low);
      if (low) continue;
      b.rod(seal, [s * 0.555, r, u], [s * 0.592, r, u], 0.27, 'paint', 16);
      b.rod(steel, [s * 0.592, r, u], [s * 0.847, r, u], 0.127);
      b.box(0x404a50, s * 0.787, 0.225, u, 0.24, 0.161, 0.347);
      for (let j = 0; j < 4; j++)
        b.rod(steel, [s * 0.799, 0.272 + j * 0.045, t * 0.533], [s * 0.799, 0.3 + j * 0.045, t * 0.533], 0.104);
    }
  }
  b.finish();
  return g;
}

type Options = Partial<Service> & { number?: number };
export function createX34(options: Options = {}): X34 {
  return complete(x34Steps(options));
}

/** The same tram, made in steps. */
export function* x34Steps({
  number = 441,
  line = '4',
  destination = 'Katajanokka',
  detail = 'high',
}: Options = {}): Work<X34> {
  if (!Number.isInteger(number) || number < 403 || number > 472)
    throw new RangeError('Helsinki X34 fleet number must be 403–472');
  if (detail !== 'high' && detail !== 'low') throw new RangeError('Expected high or low detail');
  const low = detail === 'low',
    group = new T.Group(),
    moves: Move[] = [],
    settle: (() => void)[] = [];
  group.name = 'Artic X34 ' + number;
  const { materials, map, setService, setNext, setLamps, daylight, look } = finishes(line, destination, number, low, { mark: 0xffffff }, true, follows() ? rebuilt : behind);
  const ctx = map.image.getContext('2d');
  if (!ctx) throw Error('Missing X34 marking canvas');
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 177, 359, 199);
  ctx.clip();
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffce55';
  ctx.fillRect(0, 177, 359, 199);
  ctx.restore();
  const sections: { length: number; group: T.Group }[] = [];
  for (const [i, length] of spec.lengths.entries()) {
    yield;
    const part = new T.Group();
    group.add(part);
    part.name = 'X34 ' + 'ACB'[i];
    part.position.z = centres[i];
    const b = batch(part, materials);
    const panes = body(b, i, part, materials, low, moves);
    yield;
    seating(part,seats.filter(s=>s.section===i));
    if (!low && follows()) {
      yield* dayIn(part, hall(i, panes), roomLook);
      room(b, i);
      yield* strapsAt(part, materials, strapPlaces(i), RAIL[1], 40 * i, 0x8c1d25);
    } else if (!low) saloon(b, i);
    yield* b.finishing();
    yield;
    const leaves = part.children.filter(o => o.name === 'Door');
    if (leaves.length) settle.push(joinShut(part, leaves));
    part.userData.eaves = [1.2, 2.692];
    // The middle car stands on two bogies, the others on one.
    Object.assign(part.userData, i === 1 ? { axle: 0, apart: spec.bogies[2] } : { axle: spec.bogies[i ? 3 : 0] - centres[i], apart: 0 });
    sections.push({ length, group: part });
  }
  yield;
  namesake(sections, number);
  const strew = !low && follows() ? leftBehind(sections[1].group, materials, { from: -0.62, to: 0.62, aside: 0.4, floor: 0.3605 }, number) : undefined;
  const a = sections[0].group;
  const wire = collector(a, materials, spec.collector.z, false);
  const joints = [
    joint(sections[0], sections[1], materials.paint, low),
    joint(sections[1], sections[2], materials.paint, low),
  ];
  const trucks = spec.bogies.map((z, j) => {
    const i = [0, 1, 1, 2][j];
    return truck(sections[i].group, materials, z - centres[i], low);
  });
  function cab() {
    const desk = articCab(x34Nose, {
      rake: 0.107, bow: 0.156, width: 0.95, blade: { x: 0, y: 1.375, radius: 0.96, from: 0.755, to: 1.665, most: 0.688 },
    }, 1.39, 'posts-x34');
    desk.position.z = tip;
    a.add(desk);
    return { desk, screen: dashboard(desk, [0, 0, 0], articPanel, { line, destination }, 'VAUNU  ' + number, [1, 1, 1, 1, 1]), wipe: wiper(a) };
  }
  yield;
  const controls = low ? null : cab();
  yield;
  const inverse = new T.Quaternion(),
    tangent = new T.Euler();
  function place(route: Route, s: number) {
    const { parts, stations } = articulation(route, s);
    for (const [i, p] of parts.entries()) {
      const g = sections[i].group;
      g.position.set(p.x, p.y, p.z);
      g.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    }
    for (const [j, g] of trucks.entries()) {
      const at = stations[j],
        a = route.pose(at + 0.85),
        b = route.pose(at - 0.85);
      tangent.set(
        Math.atan2(a.y - b.y, Math.hypot(a.x - b.x, a.z - b.z)),
        Math.atan2(b.x - a.x, b.z - a.z),
        0,
        'YXZ',
      );
      g.quaternion.setFromEuler(tangent).premultiply(inverse.copy(g.parent!.quaternion).invert());
    }
    return parts;
  }
  function update(state: VehicleState = {}) {
    const open = (state.doorSide ?? 1) === 1 ? T.MathUtils.clamp(state.doors ?? 0, 0, 1) : 0;
    for (const move of moves) move(open);
    for (const join of settle) join();
    const next = state.line ?? line,
      to = state.destination ?? destination;
    if (next !== line || to !== destination) {
      line = next;
      destination = to;
      setService(line, destination);
    }
    setNext(state.nextStop);
    strew?.(state.season);
    const reverse = state.reverse ?? state.direction === -1;
    setLamps(reverse, state.night ?? 0);
    daylight.value = 1 - 0.91 * (state.night ?? 0);
    controls?.screen.refresh(state.speed ?? 0, open, { ...state, line, destination }, undefined, reverse);
    if (controls) {
      controls.wipe(state);
      controls.desk.wipe(state.wipers);
      controls.desk.follow(state.brake ? -state.brake : state.traction ?? 0, !!state.doors, state.time);
    }
    wire(state.wireHeight ?? spec.collector.nominalHeight);
    for (const connect of joints) connect();
  }
  update();
  const { x, y, z } = spec.driver;
  cabIn(a, { eye: spec.driver, desk: 1.45, top: 2.64, crew: number, controls: controls?.desk });
  const driverEye = { section: 0, position: new T.Vector3(x, y, z), yaw: 0, pitch: driverSeat.pitch };
  const passenger = seats.find((s) => s.section === 0 && s.x > 0.8 && s.facing === 1)!;
  return {
    group,
    look,
    sections,
    spec,
    livery: 'artic',
    length: spec.length,
    fleetNumber: number,
    seats: low ? [] : seats.map((s) => ({ ...s, z: s.localZ })),
    driverEye,
    passengerEye: {
      section: 0,
      position: new T.Vector3(passenger.x, passenger.eyeY, passenger.localZ - 0.055),
      yaw: -1.07,
      pitch: -0.075,
    },
    place,
    update,
    cabView(eye, { yaw = 0, pitch = 0 } = {}) {
      a.localToWorld(eye.position.copy(driverEye.position));
      eye.rotation.set(driverEye.pitch + pitch, yaw, 0, 'YXZ');
      eye.quaternion.premultiply(a.getWorldQuaternion(inverse));
    },
    dispose() {
      group.removeFromParent();
      const all = new Set<T.Material>(Object.values(materials));
      group.traverse((o) => {
        if (o instanceof T.Mesh) {
          const mesh: T.Mesh = o;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) for (const m of mesh.material) all.add(m);
          else all.add(mesh.material);
        }
      });
      for (const m of all) {
        if ('map' in m && m.map instanceof T.Texture) m.map.dispose();
        m.dispose();
      }
    },
  };
}
