import * as T from 'three';
import { batch } from '../tram/geometry.js';
import { finishes, sign, fleet } from '../tram/finishes.js';
import { collector } from '../tram/running.js';
import { valmetSpec as spec, valmetSections } from './spec.js';
import { combineLeaves, wall, dark, steel, lining, seal } from './panels.js';
import { end, blade } from './ends.js';
import { floor, saloon } from './saloon.js';
import { cab } from './cab.js';
import { joint, roof, truck } from './running.js';
export { valmetSpec, valmetSections, floorHeight } from './spec.js';

function sides(b, section, i, materials, low, moves) {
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
    wall(b, section, i, s, start, end, s === 1 ? right[i] : left[i], materials, low, moves);
    if (i === 1) {
      if (!low && s === 1) {
        // Original wheelchair pictogram on the accessible entrance.
        const blue = 0x1366a3,
          z = -1.426,
          y = 0.998;
        b.box(blue, 1.156, y, z, 0.011, 0.217, 0.217);
        const point = (u, v) => [1.165, y + v, z - u];
        const stroke = (u, v, w, h) => b.rod(0xffffff, point(u, v), point(w, h), 0.007, 'glow', 6);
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
        b.box(0x003522, -1.154, 1.188, z - 0.668, 0.012, 0.267, 0.61);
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
  roof(b, i, start, end, low);
  if (i !== 1) {
    const t = i === 0 ? -1 : 1;
    b.box(dark, 0, 0.736, t * 4.405, 1.602, 0.318, 0.793);
    if (!low) b.box(lining, 0, 0.876, t * 4.405, 1.593, 0.067, 0.799);
    b.box(dark, -0.331, 0.679, t * 1.03, 1.33, 0.282, 4.383);
  }
  for (const t of [-1, 1]) {
    if ((i === 0 && t < 0) || (i === 2 && t > 0)) continue;
    const p = t * (section.length / 2 - 0.315);
    for (const s of [-1, 1]) b.box(lining, s * 0.949, 1.956, p, 0.281, 2.107, 0.046);
    b.box(lining, 0, 2.952, p, 1.62, 0.123, 0.051);
  }
  if (!low) floor(b, i, start, end);
  return [start, end];
}

export function createValmet({
  number = 109,
  onCabSound,
  detail = 'high',
  line = '4',
  destination = 'Katajanokka',
} = {}) {
  if (!Number.isInteger(number) || number < 71 || number > 112)
    throw new RangeError('MLNRV II fleet number must be 71–112');
  if (detail !== 'high' && detail !== 'low') throw new RangeError('Expected high or low detail');
  const low = detail === 'low',
    group = new T.Group(),
    seats = [],
    moves = [];
  group.name = 'MLNRV II ' + number;
  const { materials, map, daylight, setService } = finishes(line, destination, number, low, {
    mark: 0xffffff,
  });
  const ctx = map.image.getContext('2d');
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 177, 359, 199);
  ctx.clip();
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffda79';
  ctx.fillRect(0, 177, 359, 199);
  ctx.restore();
  materials.rubber = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true });
  let z = -spec.length / 2,
    screen,
    wiper,
    wire;
  const sections = spec.lengths.map((length, i) => {
    const section = { length, group: new T.Group() };
    section.group.name = 'Section ' + 'ACB'[i];
    section.group.position.z = z + length / 2;
    group.add(section.group);
    z += length;
    const b = batch(section.group, materials);
    const leaves = [];
    const [a, c] = sides(b, section, i, materials, low, leaves);
    if (!low) moves.push(combineLeaves(section, materials, leaves));
    if (i !== 1) end(b, i === 0, low);
    if (!low) saloon(b, i, a, c, seats);
    if (i === 0) {
      wire = collector(section.group, materials, spec.collector.z, false);
      if (!low) {
        screen = cab(b, section.group, materials, number, onCabSound);
        wiper = blade(section.group, materials);
      }
    }
    b.finish();
    return section;
  });
  const [a, c, b] = sections;
  const joints = [joint(a, c, materials, low), joint(c, b, materials, low)];
  const trucks = [
    truck(a.group, materials, -1.37, low),
    truck(c.group, materials, -3.2, low),
    truck(c.group, materials, 3.2, low),
    truck(b.group, materials, 1.37, low),
  ];
  seats.sort((u, v) => u.section - v.section || u.z - v.z || u.x - v.x);
  const inverse = new T.Quaternion(),
    identity = new T.Quaternion();
  const pivots = [
    [1, a],
    [2, b],
  ];
  // The end trucks do not bisect an articulation. Align them with the
  // track tangent beneath each pivot, including the end overhang on curves.
  const pivot = new T.Vector3(),
    tangent = new T.Euler();
  function place(route, s) {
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
    return poses;
  }
  function update(state = {}) {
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
    daylight.value = 1 - 0.91 * (state.night ?? 0);
    const reverse = state.reverse ?? state.direction === -1;
    materials.head.color.setHex(reverse ? 0xff4034 : 0xfff9ec);
    materials.tail.color.setHex(reverse ? 0xfff9ec : 0xff2727);
    wire(state.wireHeight ?? spec.collector.nominalHeight);
    if (screen) wiper(screen.draw({ ...state, reverse, doors: open }), state.time);
    for (const connect of joints) connect();
    for (const [i, section] of pivots) {
      inverse.copy(c.group.quaternion).invert();
      trucks[i].quaternion.multiplyQuaternions(inverse, section.group.quaternion).slerp(identity, 0.5);
    }
  }
  update();
  const driver = spec.driver;
  const driverEye = {
    section: 0,
    position: new T.Vector3(driver.x, driver.y, driver.z),
    yaw: 0,
    pitch: -0.17,
  };
  const orientation = new T.Quaternion();
  return {
    group,
    sections,
    length: spec.length,
    livery: 'valmet',
    fleetNumber: number,
    seats,
    place,
    update,
    spec,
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
      group.removeFromParent();
      group.traverse((o) => o.geometry?.dispose());
      for (const m of new Set(Object.values(materials))) {
        m.map?.dispose();
        m.dispose();
      }
    },
  };
}
