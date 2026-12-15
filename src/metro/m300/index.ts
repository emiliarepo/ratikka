import * as T from 'three';
import { buildDesk, type DeskState } from './desk.js';
import { buildCar, buildGangway, finishes, saloonLighting } from './model.js';

export const M300_LENGTH = 88.22,
  M300_WIDTH = 3.2,
  M300_FLOOR = 1.1,
  M300_DOOR_WIDTH = 1.3;
export const M300_DOORS: readonly number[] = [
  -39.31, -32.31, -25.31, -18.055, -11.055, -4.055, 4.055, 11.055, 18.055, 25.31, 32.31, 39.31,
];
export type M300Side = 'left' | 'right';
export interface M300Pose {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
}
interface Route {
  pose(s: number): M300Pose;
}
interface Options {
  detail?: 'near' | 'far';
  line?: string;
  fi?: string;
  sv?: string;
}

const centres = [-33.11, -11.055, 11.055, 33.11];
const lateral = (side: M300Side) => (side === 'right' ? 1 : -1);

// Local +X is right and -Z points towards the leading cab.
export function createM300({ detail = 'near', line = 'M1', fi = 'Kivenlahti', sv = 'Stensvik' }: Options = {}) {
  const group = new T.Group();
  group.name = 'M300';
  const near = detail === 'near';
  const { materials, map, setDestination } = finishes(near);
  setDestination(line, fi, sv);
  const cars = centres.map((centre, i) => {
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
  function update(route: Route, s: number, doorOpenness = 0, side: M300Side = 'right') {
    leadingS = s + cars[3].centre;
    const open = T.MathUtils.clamp(doorOpenness, 0, 1);
    for (const car of cars) {
      const a = route.pose(s + car.centre - 7.85),
        b = route.pose(s + car.centre + 7.85);
      car.body.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      forward.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
      right.set(-forward.z, 0, forward.x).normalize();
      up.crossVectors(right, forward);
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
  function door(index: number, side: M300Side) {
    if (!Number.isInteger(index) || index < 0 || index >= M300_DOORS.length) throw new RangeError('M300 door index');
    const i = Math.floor(index / 3);
    return point(i, (lateral(side) * M300_WIDTH) / 2, M300_FLOOR, cars[i].doors[index % 3]);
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
    update,
    setDestination,
    saloonLight,
    door,
    desk,
    dispose,
    cab: () => point(3, 0, 2.52, -9.36),
    seat: (side: M300Side = 'right') => point(3, lateral(side) * 1.17, 2.31, 5.55),
  };
}
