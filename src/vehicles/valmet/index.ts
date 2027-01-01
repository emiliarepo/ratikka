import { reflection } from './reflection.js';
import { bowls } from './bowl.js';
import { CORD } from '../saloon/fabric.js';
import {seating} from '../saloon/portraits.js'
import { letIn, type Opening } from '../saloon/sunlight.js';
import type { Route, Section } from '../../core/route.js';
import type { Service, Vehicle, VehicleState } from '../artic/index.js';
import type { CarSection, Materials, Move } from './panels.js';
import type { ValmetSeat } from './saloon.js';
import * as T from 'three';
import { complete, type Work } from '../../core/works.js';
import { initialLevel } from '../../render/levels.js';
import { batch, type Batch } from '../artic/geometry.js';
import { finishes, sign, fleet } from '../artic/finishes.js';
import { collector } from '../artic/running.js';
import { valmetSpec as spec, valmetSections } from './spec.js';
import { combineLeaves, wall, dark, steel, lined, seal } from './panels.js';
import { cabIn } from '../saloon/cab-glass.js';
import { end, blade } from './ends.js';
import { floor, saloon } from './saloon.js';
import { hall, look as roomLook, room } from './room.js';
import { dayIn, follows } from '../saloon/daylit.js';
import { leftBehind } from '../saloon/leftbehind.js';
import { namesake } from '../saloon/lived.js';
import { cab } from './cab.js';
import { bumperSnow } from './snow.js';
import { modelled } from '../../render/models.js';
import { foldedUp, jointHalf, seats as layout } from './interior.js';
import type { Behind } from '../saloon/glass.js';
import { joint, roof, truck, underframe } from './running.js';
export { valmetSpec, valmetSections, floorHeight } from './spec.js';

type Options = Partial<Service> & { number?: number };

export interface Valmet extends Vehicle {
  livery: 'valmet';
  spec: typeof spec;
  seats: ValmetSeat[];
  reflected?: ReturnType<typeof reflection>;
  desk?: ReturnType<typeof cab>['desk'];
  place(route: Route, s: number): Section[];
  update(state?: VehicleState): void;
  /** Is told where the eye is, or nothing while it is inside, and how far it is out of the saloon, from 0 to 1. */
  look(eye?: T.Vector3, outside?: number): number;
  cabView(eye: T.Camera, look?: { yaw?: number; pitch?: number }): void;
}

/** One section without its cab. Doors that never open need no `moves`. */
export function sides(
  b: Batch, section: CarSection, i: number, materials: Materials, low: boolean, moves?: Move[], lights: Opening[] = [],
): [number, number] {
  const [a, c, d, e, f] = spec.doors;
  const start = i === 0 ? -4.18 : -section.length / 2 + 0.3,
    end = i === 2 ? 4.33 : section.length / 2 - 0.3;
  const left = [
    [-3.448, -2.61, -1.14, 0.33, 1.8, 3.27, 4.01, end],
    [-2.025, -0.817, 0.817, 2.025, end],
    [-3.852, -2.344, -0.836, 0.672, 2.18, end],
  ];
  const right = [
    [a, -1.036, 0.527, 2.09, c, end],
    [-2.025, -0.76, d, 2.025, end],
    [-3.67, e, -0.477, 1.137, 2.75, f],
  ];
  for (const s of [-1, 1]) {
    wall(b, section, i, s, start, end, s === 1 ? right[i] : left[i], materials, low, moves, lights);
    if (i === 1) {
      if (!low && s === 1) {
        // Original wheelchair pictogram on the accessible entrance.
        const blue = 0x1366a3,
          z = -1.426,
          y = 0.998;
        b.box(blue, 1.156, y, z, 0.011, 0.217, 0.217);
        const point = (u: number, v: number): T.Vector3Tuple => [1.165, y + v, z - u];
        const stroke = (u: number, v: number, w: number, h: number) => b.rod(0xffffff, point(u, v), point(w, h), 0.007, 'glow', 6);
        for (let k = 0; k < 12; k++) {
          const a = 1 + k * 0.35;
          stroke(
            -0.018 + 0.049 * Math.cos(a),
            -0.031 + 0.049 * Math.sin(a),
            -0.018 + 0.049 * Math.cos(a + 0.35),
            -0.031 + 0.049 * Math.sin(a + 0.35),
          );
        }
        stroke(-0.025, 0.044, -0.016, -0.016);
        stroke(-0.016, -0.016, 0.039, -0.016);
        stroke(0.039, -0.016, 0.067, -0.067);
        stroke(0.067, -0.067, 0.084, -0.057);
        stroke(-0.017, 0.014, 0.026, 0.014);
        b.rod(0xffffff, point(-0.028, 0.068), [1.172, y + 0.068, z + 0.028], 0.017, 'glow', 12);
      }
      continue;
    }
    const z = i === 0 ? -0.3 : 0.3;
    b.box(dark, s * 0.764, 0.546, z, 0.429, 0.484, 2.309);
    if (!low) {
      // Maintenance panels, catches and flush ventilation grille.
      const hatch = z + 0.559;
      b.box(0x005031, s * 1.152, 1.116, hatch, 0.006, 0.388, 1.016);
      b.box(0x007446, s * 1.157, 1.116, hatch, 0.006, 0.368, 0.995);
      for (const k of [-1, 1]) b.box(steel, s * 1.164, 1.257, hatch + k * 0.424, 0.011, 0.014, 0.047);
      if (s === -1) {
        b.box(modelled() ? 0x020806 : 0x003522, -1.154, 1.188, z - 0.668, 0.012, 0.267, 0.61);
        for (let k = 0; k < 8; k++)
          b.box(0x11613f, -1.164, 1.078 + k * 0.031, z - 0.668, 0.012, 0.013, 0.602);
      }
      for (let k = 0; k < 6; k++) b.box(steel, s * 0.977, 0.432, z + (k - 2.5) * 0.367, 0.044, 0.284, 0.351);
      b.strip(
        0xffffff,
        [
          [s * 1.155, 0.668, z + s * 0.147],
          [s * 1.155, 0.668, z - s * 0.147],
        ],
        [
          [s * 1.155, 0.85, z + s * 0.147],
          [s * 1.155, 0.85, z - s * 0.147],
        ],
        'print',
        fleet,
      );
      for (const k of [-1, 1]) b.box(0xf39124, s * 1.156, 0.658, z + k * 1.22, 0.012, 0.039, 0.096, 'glow');
    }
    if (i === 0) {
      const p = s === 1 ? -1.814 : -1.879;
      b.box(seal, s * 1.094, 2.73, p, 0.094, 0.291, 1.335);
      b.strip(
        0xffc867,
        [
          [s * 1.154, 2.61, p + s * 0.644],
          [s * 1.154, 2.61, p - s * 0.644],
        ],
        [
          [s * 1.154, 2.849, p + s * 0.644],
          [s * 1.154, 2.849, p - s * 0.644],
        ],
        'print',
        sign,
      );
    }
  }
  if (!low) letIn(section.group, 1.13, lights, i === 1 ? 0 : i === 0 ? -2.61 : 2.61);
  roof(b, i, start, end, low);
  if (i !== 1) {
    const t = i === 0 ? -1 : 1;
    // On a phone its triangles are worth more elsewhere.
    if (!initialLevel.compact) underframe(b, t, low);
    b.box(dark, 0, 0.736, t * 4.405, 1.602, 0.318, 0.793);
    if (!low) {
      // The front footwell sits under the desk. Give it the same diffuse
      // light so a coarse moving shadow cannot sparkle along the lower edge.
      if (i === 0) b.surface(3);
      b.box(i === 0 ? 0x383d3e : lined(), 0, 0.88, t * 4.405, 1.593, 0.067, 0.799);
      if (i === 0) b.surface(0);
    }
    b.box(dark, -0.331, 0.679, t * 1.03, 1.33, 0.282, 4.383);
  }
  for (const t of [-1, 1]) {
    if ((i === 0 && t < 0) || (i === 2 && t > 0)) continue;
    const p = t * (section.length / 2 - 0.315);
    if (!low && follows()) b.surface(5);
    for (const s of [-1, 1]) b.box(lined(), s * 0.949, 1.956, p, 0.281, 2.107, 0.046);
    b.box(lined(), 0, 2.952, p, 1.62, 0.123, 0.051);
    b.surface(0);
  }
  if (!low) floor(b, i, i === 0 ? start : -section.length / 2 + jointHalf, i === 2 ? end : section.length / 2 - jointHalf);
  return [start, end];
}

const behind: Behind = {
  seat: 0x106758, wall: 0xd2d8d2, heights: [2.06, 1.82, 2.94, 2.55],
  fittings: { glass: 1.1, ceiling: 2.92, driver: 3.67, strip: [0, 0.076, 1.36], rail: [0.39, 2.743, 1.484], light: 0xffe3b4 },
  row: [0.427, 0.857, CORD],
};

/** The same with the lamps of Ultra, and without the rails that the old tram never had. */
const rebuilt: Behind = { ...behind, fittings: { ...behind.fittings, strip: [0, 0.066, 1.36], rail: [0.39, 2.97, 1.484], light: 0xa8977a } };

export function createValmet(options: Options = {}): Valmet {
  return complete(valmetSteps(options));
}

/** The same tram, made in steps. */
export function* valmetSteps({
  number = 109,
  detail = 'high',
  line = '4',
  destination = 'Katajanokka',
}: Options = {}): Work<Valmet> {
  if (!Number.isInteger(number) || number < 71 || number > 112)
    throw new RangeError('MLNRV II fleet number must be 71–112');
  if (detail !== 'high' && detail !== 'low') throw new RangeError('Expected high or low detail');
  const low = detail === 'low',
    group = new T.Group(),
    seats: ValmetSeat[] = [],
    moves: Move[] = [];
  group.name = 'MLNRV II ' + number;
  const { materials: finishesByName, map, daylight, setService, setNext, setLamps, look } = finishes(line, destination, number, low, {
    mark: 0xffffff,
  }, false, follows() ? rebuilt : behind);
  finishesByName.paint.userData.valmet = true;
  finishesByName.glass.userData.valmet = true;
  bowls(finishesByName.head);
  const ctx = map.image.getContext('2d');
  if (!ctx) throw Error('Cannot draw Valmet markings without a 2D context');
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 177, 359, 199);
  ctx.clip();
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffda79';
  ctx.fillRect(0, 177, 359, 199);
  ctx.restore();
  const materials = {
    ...finishesByName,
    rubber: new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }),
  };
  let z = -spec.length / 2;
  function* buildSection(i: 0 | 1 | 2): Work<{ section: CarSection; body: Batch }> {
    const length = spec.lengths[i];
    const section = { length, group: new T.Group() };
    section.group.name = 'Section ' + 'ACB'[i];
    // Where the roof ends over the windows, aside of the middle and above the rails.
    section.group.userData.eaves = [1.17, 3.0115];
    section.group.position.z = z + length / 2;
    group.add(section.group);
    z += length;
    const b = batch(section.group, materials);
    const leaves: Move[] = [];
    const panes: Opening[] = [], [a, c] = sides(b, section, i, materials, low, leaves, panes);
    yield;
    if (!low) moves.push(combineLeaves(section, materials, leaves));
    yield;
    if (i !== 1) end(b, i === 0, low);
    seating(section.group,layout.filter(s=>s.section===i&&!s.fold));
    if (!low && follows()) {
      yield* dayIn(section.group, hall(i, a, c, panes), roomLook(i, a));
      room(b, i, a, c, seats, foldedUp(number));
    } else if (!low) saloon(b, i, a, c, seats, foldedUp(number));
    return { section, body: b };
  }
  const { section: a, body } = yield* buildSection(0);
  yield;
  const wire = collector(a.group, materials, spec.collector.z, false);
  const heaps = !low && modelled() ? [bumperSnow(a.group, materials, -1, number)] : [];
  const reflected = !low && initialLevel.deep ? reflection(number) : undefined;
  const screen = low ? undefined : {
    ...cab(body, a.group, materials, number, reflected?.map),
    wipe: blade(a.group, materials),
  };
  yield* body.finishing();
  function* finishSection(i: 1 | 2): Work<CarSection> {
    yield;
    const { section, body } = yield* buildSection(i);
    yield* body.finishing();
    return section;
  }
  const c = yield* finishSection(1), b = yield* finishSection(2);
  if (heaps.length) heaps.push(bumperSnow(b.group, materials, 1, number + 1));
  yield;
  const sections = [a, c, b];
  namesake(sections, number);
  const strew = !low && follows() ? leftBehind(c.group, finishesByName, { from: -1.3, to: 1.3, aside: 0.3, floor: 0.3905 }, number) : undefined;
  const joints = [joint(a, c, materials, low), joint(c, b, materials, low)];
  // Where the wheels throw dirt and slush: from two bogies under the middle and one under each end.
  Object.assign(a.group.userData, { axle: -1.37, apart: 0 });
  Object.assign(b.group.userData, { axle: 1.37, apart: 0 });
  Object.assign(c.group.userData, { axle: 0, apart: 3.2 });
  const trucks = [
    truck(a.group, materials, -1.37, low),
    truck(c.group, materials, -3.2, low),
    truck(c.group, materials, 3.2, low),
    truck(b.group, materials, 1.37, low),
  ];
  seats.sort((u, v) => u.section - v.section || u.z - v.z || u.x - v.x);
  const inverse = new T.Quaternion(),
    identity = new T.Quaternion();
  const pivots: [number, CarSection][] = [
    [1, a],
    [2, b],
  ];
  // The end trucks do not bisect an articulation. Align them with the
  // track tangent beneath each pivot, including the end overhang on curves.
  const pivot = new T.Vector3(),
    tangent = new T.Euler();
  function place(route: Route, s: number) {
    const poses = valmetSections(route, s);
    for (let i = 0; i < sections.length; i++) {
      const g = sections[i].group,
        p = poses[i];
      g.position.set(p.x, p.y, p.z);
      g.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
      if (i === 1) continue;
      const j = i === 0 ? 0 : 3,
        truck = trucks[j];
      pivot.copy(truck.position).applyQuaternion(g.quaternion).add(g.position);
      let at = s - spec.bogies[j];
      const estimate = route.pose(at);
      at += (pivot.x - estimate.x) * estimate.tx + (pivot.z - estimate.z) * estimate.tz;
      const track = route.pose(at);
      tangent.set(Math.atan(track.grade), -track.bearing, 0, 'YXZ');
      truck.quaternion.setFromEuler(tangent).premultiply(inverse.copy(g.quaternion).invert());
    }
    inverse.copy(c.group.quaternion).invert();
    for (const [i, section] of pivots)
      trucks[i].quaternion.multiplyQuaternions(inverse, section.group.quaternion).slerp(identity, 0.5);
    return poses;
  }
  function update(state: VehicleState = {}) {
    const open =
      state.doorSide === undefined || state.doorSide === 1 ? T.MathUtils.clamp(state.doors ?? 0, 0, 1) : 0;
    for (const move of moves) move(open);
    const next = state.line ?? line,
      to = state.destination ?? destination;
    if (next !== line || to !== destination) {
      line = next;
      destination = to;
      setService(line, destination);
    }
    setNext(state.nextStop);
    strew?.(state.season);
    for (const heap of heaps) heap.visible = state.season === 'winter';
    daylight.value = 1 - 0.91 * (state.night ?? 0);
    const reverse = state.reverse ?? state.direction === -1;
    setLamps(reverse, state.night ?? 0);
    wire(state.wireHeight ?? spec.collector.nominalHeight);
    if (screen) screen.wipe(screen.draw({ ...state, reverse, doors: open }), state.time);
    for (const connect of joints) connect();
  }
  update();
  const driver = spec.driver;
  cabIn(a.group, { eye: driver, desk: 1.76, top: 2.8, crew: number, controls: screen?.desk });
  const driverEye = {
    section: 0,
    position: new T.Vector3(driver.x, driver.y, driver.z),
    yaw: 0,
    pitch: -0.08,
  };
  const orientation = new T.Quaternion();
  return {
    group,
    look,
    sections,
    length: spec.length,
    livery: 'valmet',
    fleetNumber: number,
    seats,
    place,
    update,
    spec,
    reflected,
    desk: screen?.desk,
    driverEye,
    // Shunting changes the running direction, never the driving position.
    cabView(eye, { yaw = 0, pitch = 0 } = {}) {
      a.group.localToWorld(eye.position.copy(driverEye.position));
      eye.rotation.set(driverEye.pitch + pitch, driverEye.yaw + yaw, 0, 'YXZ');
      eye.quaternion.premultiply(a.group.getWorldQuaternion(orientation));
    },
    passengerEye: { section: 0, position: new T.Vector3(0.855, 2.09, 1.43), yaw: -1.13, pitch: -0.055 },
    dispose() {
      reflected?.map.dispose();
      group.removeFromParent();
      group.traverse((o) => {
        if (o instanceof T.Mesh) {
          const mesh: T.Mesh = o;
          mesh.geometry.dispose();
        }
      });
      for (const m of new Set<T.Material>(Object.values(materials))) {
        if ('map' in m && m.map instanceof T.Texture) m.map.dispose();
        m.dispose();
      }
    },
  };
}
