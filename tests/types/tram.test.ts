// Both vehicle factories and the lazy fleet loader must expose the same live controls and cameras.
import type { Camera, CanvasTexture } from 'three';
import type { Route } from '../../src/core/route.js';
import type { Session, SessionSave, Train } from '../../src/travel/session.js';
import { createTram, type Service, type Vehicle, type VehicleState } from '../../src/vehicles/artic/index.js';
import { createValmet } from '../../src/vehicles/valmet/index.js';
import { finishes } from '../../src/vehicles/artic/finishes.js';
import { fleetFor, finishesByFleet } from '../../src/vehicles/artic/livery.js';
import { cameraInCar, loadValmet, makeCar } from '../../src/scene/fleet.js';

export function checkTram(detail: Service['detail']) {
  const palette = finishesByFleet[fleetFor('15')];
  const kit = finishes('15', 'Keilaniemi', 611, detail === 'low', palette);
  const texture: CanvasTexture<HTMLCanvasElement> = kit.map;
  if (texture.image.width !== (detail === 'low' ? 512 : 1024)) throw Error('Unexpected atlas size');
  texture.dispose();
  for (const material of new Set(Object.values(kit.materials))) material.dispose();

  const state: VehicleState = { doors: 1, doorSide: -1, brake: 0.4, reverse: true, wireHeight: 5.7 };
  const vehicles: Vehicle[] = [createTram({ detail }), createValmet({ detail })];
  for (const vehicle of vehicles) {
    vehicle.update(state);
    vehicle.dispose();
  }
}

export async function savedCar(session: Session, route: Route, train: Train, camera: Camera) {
  const saved: SessionSave | null = session.save();
  if (!saved) return;
  if (saved.stock === 'valmet') await loadValmet();
  const car = makeCar(route, 'high', saved.number, saved.stock);
  try {
    car.pose(train.s, train, { night: 0, weather: 'rain', time: 12, clock: saved.time });
    const look = { pitch: -0.02, yaw: 0.1 };
    cameraInCar(camera, car, 'saloon', look, false, saved.seat);
    if (car.livery === 'valmet') {
      car.cabView(camera, look);
      car.desk?.read({ ...train, wipers: true });
    } else {
      cameraInCar(camera, car, 'cab', look, true);
    }
  } finally {
    car.dispose();
  }
}
