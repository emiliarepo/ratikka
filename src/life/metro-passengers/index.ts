import {classicRows} from '../../vehicles/metro-classic/geometry.js'
import {stockGeometry,type MetroStock} from '../../vehicles/metro-stock.js'
import * as T from 'three';
import {complete} from '../../core/works.js';
import type { StreetPerson } from '../people/index.js';
import { seed as hash, shape, transform, type Part } from '../people/kit.js';
import { pedestrians } from '../people/people.js';
import { M300_WIDTH, type createMetroTrain } from '../../vehicles/m300/index.js';

type Train = ReturnType<typeof createMetroTrain>;

// Coordinates relative to the middle door. Each bay has three rows either side of its centre.
function riders(car: number, seed: number, high: boolean,stock:MetroStock) {
  const sign=car%2?1:-1
  const rows=stock==='M300'?undefined:classicRows(stock)
  const {centres,doors}=stockGeometry(stock)
  const middle=centres[car]-doors[car*3+1]
  const people: StreetPerson[] = [];
  function seat(bay: number, side: number, row: number, aisle = false) {
    const classic=rows?.[(bay>0?8:2)+(row<0?row+3:row+2)]
    const dir = classic?-sign*classic.dir:Math.sign(row);
    people.push({
      id: hash(seed + car * 32 + people.length),
      x: side * (aisle ? .773 : 1.12),
      y: 0,
      z: classic?sign*classic.z-middle:bay * 3.5 + dir * (0.42 + (Math.abs(row) - 1) * 0.83),
      yaw: dir > 0 ? 0 : Math.PI,
      speed: 0,
      pose: 'sit',
    });
  }
  const side = hash(seed + car) % 2 ? 1 : -1;
  seat(1, side, -1, true);
  seat(1, -side, -2);
  seat(-1, side, 2);
  seat(-1, -side, -3, true);
  if (high) {
    seat(-1, side, -2);
    seat(-1, -side, 1);
    if (car !== 3) seat(1, side, 3);
  }
  if (car !== 0 && !rows) {
    people.push({
      id: hash(seed + car * 32 + 16),
      x: -side * 0.78,
      y: 0,
      z: 8.67,
      yaw: -side * 0.38,
      speed: 0,
      pose: 'stand',
      aboard: true,
    });
  }
  return people;
}

// Bake the shared articulated poses once. Only the car frame and the blend change during a trip.
function* saloons(seed: number, high: boolean, stock:MetroStock) {
  const parts: { geometry: T.BufferGeometry; matrix: T.Matrix4; tint: T.Color; seated: boolean }[] = [];
  let seated = false;
  const part: Part = (_, build) => {
    let geometry: T.BufferGeometry;
    return (base, tint = 0xffffff, ...pose) => {
      geometry ??= shape(build);
      parts.push({ geometry, matrix: transform(base, ...pose), tint: new T.Color(tint), seated });
    };
  };
  const person = pedestrians(part);
  const point = new T.Vector3(),
    normal = new T.Vector3(),
    rgb = new T.Color();
  const meshes: T.BufferGeometry[] = [];
  for (const car of [0, 1, 2, 3]) {
    yield;
    const cast = riders(car, seed, high,stock);
    const mesh = new T.BufferGeometry();
    function pose(time: number) {
      parts.length = 0;
      for (const rider of cast) {
        seated = rider.pose === 'sit';
        person(rider, time, 'autumn', 0, null);
      }
      const count = parts.reduce((n, p) => n + p.geometry.attributes.position.count, 0);
      const positions = new T.BufferAttribute(new Float32Array(count * 3), 3);
      const colors = time === 0 ? new T.BufferAttribute(new Float32Array(count * 3), 3) : undefined;
      const indices: number[] = [];
      let offset = 0;
      for (const { geometry, matrix, tint, seated } of parts) {
        const a = geometry.attributes;
        const normals = new T.Matrix3().getNormalMatrix(matrix);
        for (let i = 0; i < a.position.count; i++) {
          point.fromBufferAttribute(a.position, i).applyMatrix4(matrix);
          // The street bench is 45 cm high. Raise the lap to the train cushion while keeping shoes planted.
          if (seated) point.y += 0.043 * T.MathUtils.smoothstep(point.y, 0.1, 0.45);
          positions.setXYZ(offset + i, point.x, point.y, point.z);
          if (colors) {
            normal.fromBufferAttribute(a.normal, i).applyNormalMatrix(normals);
            rgb
              .fromBufferAttribute(a.color, i)
              .multiply(tint)
              .multiplyScalar(0.78 + 0.22 * normal.y + 0.1 * normal.x);
            colors.setXYZ(offset + i, rgb.r, rgb.g, rgb.b);
          }
        }
        if (colors) for (const index of geometry.index!.array) indices.push(index + offset);
        offset += a.position.count;
      }
      if (colors) {
        mesh.setIndex(indices);
        mesh.setAttribute('color', colors);
      }
      return positions;
    }
    mesh.setAttribute('position', pose(0));
    yield;
    const sway = pose(2.2);
    yield;
    mesh.morphAttributes.position = [sway, pose(4.5)];
    meshes.push(mesh);
  }
  return meshes;
}

export function createCarriage(quality: 'light' | 'high', seed: number, stock:MetroStock='M300') {
  return complete(carriageSteps(quality, seed, stock));
}

/** The same passengers, seated in steps. */
export function* carriageSteps(quality: 'light' | 'high', seed: number, stock:MetroStock='M300') {
  const group = new T.Group();
  const material = new T.MeshBasicMaterial({ vertexColors: true });
  const { centres, doors } = stockGeometry(stock);
  /** Where people sit, in the frame the walking rider uses. */
  const people = centres.flatMap((_, car) => riders(car, seed, quality === 'high', stock).map(({ id, x, z, yaw, pose }) => ({ id, x, z: z - doors[car * 3 + 1], yaw, pose })));
  const cars = (yield* saloons(seed, quality === 'high', stock)).map((geometry) => new T.Mesh(geometry, material));
  group.add(...cars);
  const right = new T.Vector3(),
    up = new T.Vector3(),
    back = new T.Vector3(),
    axes = new T.Matrix4();
  function update(train: Train, clock: number, doors: number, _inside: boolean) {
    for (const [i, car] of cars.entries()) {
      const centre = train.door(i * 3 + 1, 'right'),
        rear = train.door(i * 3, 'right');
      right.set(-centre.tz, 0, centre.tx);
      back.set(rear.x - centre.x, rear.y - centre.y, rear.z - centre.z).normalize();
      up.crossVectors(back, right);
      car.position.set(centre.x, centre.y, centre.z).addScaledVector(right, -M300_WIDTH / 2);
      car.quaternion.setFromRotationMatrix(axes.makeBasis(right, up, back));
      const t = clock * (0.76 + i * 0.07) + i * 2 + doors * 0.36;
      const sway = 0.5 + 0.5 * Math.sin(t);
      const glance = 0.5 + 0.5 * Math.cos(t * 0.61);
      car.morphTargetInfluences![0] = sway * (1 - glance);
      car.morphTargetInfluences![1] = glance;
    }
  }
  function dispose() {
    group.removeFromParent();
    group.clear();
    for (const car of cars) car.geometry.dispose();
    material.dispose();
  }
  return { group, people, update, dispose };
}
