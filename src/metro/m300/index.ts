import * as T from 'three';
import { buildDesk, type DeskState } from './desk.js';
import { buildCar, buildGangway, finishes, saloonLighting } from './model.js';

import {M300_DOORS,M300_FLOOR,M300_WIDTH,m300CarCentres,m300CarFrame,m300Side,type M300Pose,type M300Rail,type M300Side} from './geometry.js';
export {M300_LENGTH,M300_WIDTH,M300_FLOOR,M300_DOOR_WIDTH,M300_DOORS,type M300Pose,type M300Side} from './geometry.js';
interface Options {
  detail?: 'near' | 'far';
  line?: string;
  fi?: string;
  sv?: string;
}


// Local +X is right and -Z points towards the leading cab.
export function createM300({ detail = 'near', line = 'M1', fi = 'Kivenlahti', sv = 'Stensvik' }: Options = {}) {
  const group = new T.Group();
  group.name = 'M300';
  const near = detail === 'near';
  const { materials, map, setDestination } = finishes(near);
  setDestination(line, fi, sv);
  const cars = m300CarCentres.map((centre, i) => {
    const doors = M300_DOORS.slice(i * 3, i * 3 + 3).map((s) => centre - s);
    const car = buildCar(materials, near, i === 0 ? 1 : i === 3 ? -1 : 0, doors);
    group.add(car.body);
    return { ...car, centre, doors };
  });
  const link = buildGangway(materials, near);
  const links = [link, link.clone(), link.clone()];
  group.add(...links);
  const forward = new T.Vector3(),
    right = new T.Vector3(),
    up = new T.Vector3(),
    axes = new T.Matrix4();
  let leadingS = 0;
  function update(route: M300Rail, s: number, doorOpenness = 0, side: M300Side = 'right') {
    leadingS = s + cars[3].centre;
    const open = T.MathUtils.clamp(doorOpenness, 0, 1);
    for (const car of cars) {
      m300CarFrame(route, s, car.centre, car.body.position, forward, right, up);
      car.body.quaternion.setFromRotationMatrix(axes.makeBasis(right, up, forward.negate()));
      car.open(side === 'left' ? open : 0, side === 'right' ? open : 0);
    }
    for (const [i, joint] of links.entries()) {
      const a = cars[i].body,
        b = cars[i + 1].body;
      right
        .set(0, 0, i === 0 ? -11 : -11.055)
        .applyQuaternion(a.quaternion)
        .add(a.position);
      forward
        .set(0, 0, i === 2 ? 11 : 11.055)
        .applyQuaternion(b.quaternion)
        .add(b.position);
      joint.position.lerpVectors(right, forward, 0.5);
      joint.quaternion.slerpQuaternions(a.quaternion, b.quaternion, 0.5);
    }
  }
  function point(i: number, x: number, y: number, z: number): M300Pose {
    const { body } = cars[i];
    const p = new T.Vector3(x, y, z).applyQuaternion(body.quaternion).add(body.position);
    const d = new T.Vector3(0, 0, -1).applyQuaternion(body.quaternion);
    const length = Math.hypot(d.x, d.z);
    return { x: p.x, y: p.y, z: p.z, tx: d.x / length, tz: d.z / length };
  }
  function aisleEye(x: number, z: number, height: number) {
    const sample = (i: number) => point(i, x, height + M300_FLOOR, z + cars[i].centre);
    for (let i = 0; i < cars.length - 1; i++) {
      const centre = (cars[i].centre + cars[i + 1].centre) / 2;
      const gap = z + centre;
      if (gap >= .4) return sample(i);
      if (gap <= -.4) continue;
      const a = sample(i), b = sample(i + 1);
      const mix = (u: number, v: number) => T.MathUtils.lerp(u, v, .5 - gap / .8);
      const tx = mix(a.tx, b.tx), tz = mix(a.tz, b.tz), length = Math.hypot(tx, tz);
      return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), tx: tx / length, tz: tz / length };
    }
    return sample(cars.length - 1);
  }
  function door(index: number, side: M300Side) {
    if (!Number.isInteger(index) || index < 0 || index >= M300_DOORS.length) throw new RangeError('M300 door index');
    const i = Math.floor(index / 3);
    return point(i, (m300Side(side) * M300_WIDTH) / 2, M300_FLOOR, cars[i].doors[index % 3]);
  }
  let instruments: ReturnType<typeof buildDesk> | undefined;
  function desk(state: DeskState) {
    if (!near) return;
    instruments ??= buildDesk(cars[3].body, materials);
    instruments.update(state);
  }
  let lighting: ReturnType<typeof saloonLighting> | undefined;
  function saloonLight(darkness: number) {
    if (!near || (!lighting && darkness <= 0)) return;
    lighting ??= saloonLighting(cars[3].body, materials);
    lighting.update(leadingS, T.MathUtils.clamp(darkness, 0, 1));
  }
  function dispose() {
    lighting?.dispose();
    instruments?.dispose();
    const geometries = new Set<T.BufferGeometry>();
    group.traverse((object) => {
      if (object instanceof T.Mesh) geometries.add(object.geometry);
    });
    for (const g of geometries) g.dispose();
    for (const m of new Set(Object.values(materials))) m.dispose();
    map.dispose();
    group.removeFromParent();
    group.clear();
  }
  return {
    group,
    leadCab:cars[3].partition?{car:cars[3].body,partition:cars[3].partition}:undefined,
    update,
    setDestination,
    saloonLight,
    door,
    aisleEye,
    passengerDoorEye(index: number) {
      if (!Number.isInteger(index) || index < 0 || index >= M300_DOORS.length) throw new RangeError('M300 door index');
      const car = Math.floor(index / 3);
      return point(car, 0, M300_FLOOR + 1.58, cars[car].doors[index % 3]);
    },
    desk,
    dispose,
    cab: () => point(3, 0, 2.52, -9.36),
    seat: (side: M300Side = 'right') => point(3, m300Side(side) * 1.17, 2.31, 5.55),
  };
}
