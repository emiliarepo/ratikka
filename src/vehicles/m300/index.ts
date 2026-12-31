import {classicRows} from '../metro-classic/geometry.js';
import {buildClassicCar} from '../metro-classic/index.js';
import {stockGeometry,type MetroStock} from '../metro-stock.js';
import * as T from 'three';
import {complete,type Finished} from '../../core/works.js';
import {keepDry} from '../../render/dry.js';
import {cabIn} from '../saloon/cab-glass.js';
import {driverSeat} from '../desk/console.js';
import { buildDeskSteps, type DeskState } from './desk.js';
import {finishes,saloonLighting} from './finishes.js';
import { buildCar, buildGangway } from './model.js';

import {M300_FLOOR,M300_WIDTH,m300CarFrame,m300Side,type M300Pose,type M300Rail,type M300Side} from './geometry.js';
export {M300_LENGTH,M300_WIDTH,M300_FLOOR,M300_DOOR_WIDTH,M300_DOORS,type M300Pose,type M300Side} from './geometry.js';
type Car = Finished<typeof buildCar>|Finished<typeof buildClassicCar>;
interface Options {
  detail?: 'near' | 'far';
  line?: string;
  fi?: string;
  sv?: string;
}


type Train = Options & {stock?:MetroStock};
export function createMetroTrain(options: Train = {}) {
  return complete(trainSteps(options));
}

/** The same train, made in steps. Local +X is right and -Z points towards the leading cab. */
export function* trainSteps({stock='M300', detail = 'near', line = 'M1', fi = 'Kivenlahti', sv = 'Stensvik' }: Train = {}) {
  const group = new T.Group();
  group.name = stock;
  const geometry=stockGeometry(stock),{cab}=geometry;
  const seatZ=stock==='M300'?5.55:classicRows(stock)[11].z;
  const near = detail === 'near';
  const { materials, map, setDestination: drawDestination, lamps } = finishes(near,stock);
  let currentLine = line, currentFi = fi;
  function setDestination(nextLine: string, nextFi: string, nextSv: string) {
    currentLine = nextLine;
    currentFi = nextFi;
    drawDestination(nextLine, nextFi, nextSv);
  }
  setDestination(line, fi, sv);
  const cars: (Car & {centre:number;doors:number[]})[] = [];
  let cabs: Finished<typeof buildDeskSteps> | undefined;
  let lighting: ReturnType<typeof saloonLighting> | undefined;
  function dispose() {
    lighting?.dispose();
    cabs?.dispose();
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
  let built = false;
  try {
    for (const [i, centre] of geometry.centres.entries()) {
      yield;
      const doors = geometry.doors.slice(i * 3, i * 3 + 3).map((s) => centre - s);
      const car = stock!=='M300' ? yield* buildClassicCar(stock,materials,near,i,doors) : yield* buildCar(materials, near, i, doors);
      group.add(car.body);
      keepDry(car.body,22.1,M300_WIDTH);
      cars.push({ ...car, centre, doors });
    }
    yield;
    const links = new Map<number,T.Group>();
    if (stock!=='M100') {
      const link=buildGangway(materials,near);
      if(stock==='M200')link.scale.z=1.26;
      links.set(0,link);
      if(stock==='M300')links.set(1,link.clone());
      links.set(2,link.clone());
      group.add(...links.values());
      // A joint has the light of the car before it.
      for (const [i, joint] of links) joint.userData.daylit = cars[i].shell.userData.daylit;
    }
    const forward = new T.Vector3(),
      right = new T.Vector3(),
      up = new T.Vector3(),
      axes = new T.Matrix4();
    let leadingS = 0;
    /** `settle` may move the bodies before the gangways join them. */
    function update(route: M300Rail, s: number, doorOpenness = 0, side: M300Side = 'right', settle?: () => void) {
      leadingS = s + cars[3].centre;
      const open = T.MathUtils.clamp(doorOpenness, 0, 1);
      for (const car of cars) {
        m300CarFrame(route, s, car.centre, car.body.position, forward, right, up,geometry.bogie);
        car.body.quaternion.setFromRotationMatrix(axes.makeBasis(right, up, forward.negate()));
        car.open(side === 'left' ? open : 0, side === 'right' ? open : 0);
      }
      settle?.();
      for (const [i, joint] of links.entries()) {
        const a = cars[i].body,
          b = cars[i + 1].body;
        right
          .set(0, 0, stock==='M200'||i === 0 ? -11 : -11.055)
          .applyQuaternion(a.quaternion)
          .add(a.position);
        forward
          .set(0, 0, stock==='M200'||i === 2 ? 11 : 11.055)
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
    const seat = (side: M300Side) => new T.Vector3(m300Side(side) * (stock==='M300'?1.17:1.2), 2.31, seatZ);
    function door(index: number, side: M300Side) {
      if (!Number.isInteger(index) || index < 0 || index >= geometry.doors.length) throw new RangeError(stock+' door index');
      const i = Math.floor(index / 3);
      return point(i, (m300Side(side) * M300_WIDTH) / 2, M300_FLOOR, cars[i].doors[index % 3]);
    }
    // The shell of the last classic car is turned round.
    for (const {body, shell} of [cars[3], cars[0]]) {
      const first = body === cars[3].body, turned = first || shell !== body;
      cabIn(shell, {eye: {x: cab.cabX, y: cab.cabY, z: turned ? cab.cabZ : -cab.cabZ}, desk: 2.02, top: stock === 'M200' ? 2.84 : 3.2, crew: 7}, first);
    }
    cabs = near ? yield* buildDeskSteps(cars[3].body, cars[0].body, stock) : undefined;
    /** What the driver sees. `darkness` is how dark it is around the screens. */
    function desk(state: DeskState, darkness = 0) {
      cabs?.update(state, currentLine, currentFi, darkness);
    }
    function saloonLight(darkness: number) {
      if (!near || (!lighting && darkness <= 0)) return;
      lighting ??= saloonLighting(cars[3].body, materials);
      lighting.update(leadingS, T.MathUtils.clamp(darkness, 0, 1));
    }
    /** What the saloon turns into in a tunnel, to be prepared while it is still light. */
    function saloonShades() {
      return near ? (lighting ??= saloonLighting(cars[3].body, materials)).shades : undefined;
    }
    built = true;
    return {
      group,geometry,
      driverEye:{position:new T.Vector3(cab.cabX,cab.cabY,cab.cabZ),yaw:0,pitch:driverSeat.pitch},
      passengerEye:{position:seat('left'),yaw:.47,pitch:-.09},
      /** Car bodies from the leading cab. */
      sections:cars.map(car=>({group:car.body})).reverse(),
      leadCab:cars[3].partition?{car:cars[3].body,partition:cars[3].partition}:undefined,
      update,
      setDestination,
      saloonLight,
      saloonShades,
      stationLight(level: number, roof = 0) { lamps.value = level; lamps.roof = roof; },
      door,
      passengerDoorEye(index: number) {
        if (!Number.isInteger(index) || index < 0 || index >= geometry.doors.length) throw new RangeError(stock+' door index');
        const car = Math.floor(index / 3);
        return point(car, 0, M300_FLOOR + 1.58, cars[car].doors[index % 3]);
      },
      desk,
      dispose,
      cab: () => point(3,cab.cabX,cab.cabY,cab.cabZ),
      seat: (side: M300Side = 'right') => { const {x,y,z}=seat(side); return point(3,x,y,z); },
    };
  } finally {
    if (!built) dispose();
  }
}
