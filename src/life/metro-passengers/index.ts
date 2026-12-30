import {lining,passengerLoad} from '../../vehicles/saloon/layout.js'
import {classicRows} from '../../vehicles/metro-classic/geometry.js'
import {stockGeometry,type MetroStock} from '../../vehicles/metro-stock.js'
import type { Aboard } from '../../core/balance.js';
import type { StreetPerson } from '../people/index.js';
import { seed as hash } from '../people/kit.js';
import type { Bodies } from '../metro-crowd/bodies.js';
import { M300_WIDTH, type createMetroTrain } from '../../vehicles/m300/index.js';

type Position = { x: number; y: number; z: number };
type Train = ReturnType<typeof createMetroTrain>;

// Coordinates relative to the middle door. Each bay has three rows either side of its centre.
function riders(car: number, seed: number, high: boolean,stock:MetroStock,load:number) {
  const sign=car%2?1:-1
  const rows=stock==='M300'?undefined:classicRows(stock)
  const {centres,doors}=stockGeometry(stock)
  const middle=centres[car]-doors[car*3+1]
  // Trains that leave close to each other have nobody in common.
  const own = hash(seed) + car * 32;
  const people: StreetPerson[] = [];
  function seat(bay: number, side: number, row: number, aisle = false) {
    const classic=rows?.[(bay>0?8:2)+(row<0?row+3:row+2)]
    const dir = classic?-sign*classic.dir:Math.sign(row);
    const x = side * (aisle ? .773 : 1.12);
    people.push({
      id: hash(own + people.length),
      x,
      windowGap: lining[stock] - Math.abs(x),
      y: 0,
      z: classic?sign*classic.z-middle:bay * 3.5 + dir * (0.42 + (Math.abs(row) - 1) * 0.83),
      yaw: dir > 0 ? 0 : Math.PI,
      speed: 0,
      pose: 'sit',
      windowSide: side * dir,
      seat: 0.493,
    });
  }
  const side = hash(seed + car) % 2 ? 1 : -1;
  seat(1, side, -1, true);
  seat(1, -side, -2);
  if(load===0)return people;
  seat(-1, side, 2);
  seat(-1, -side, -3, true);
  if (high) {
    seat(-1, side, -2);
    seat(-1, -side, 1);
    if (car !== 3) seat(1, side, 3);
  }
  if(load===2){
    seat(1,side,-1)
    seat(-1,-side,-3)
    if(high){
      if(car!==3)seat(1,-side,2)
      seat(-1,side,1)
    }
  }
  if (car !== 0 && !rows) {
    // The left side of the front car is the bay for prams and wheelchairs.
    const wall = car === 3 ? -1 : side;
    people.push({
      id: hash(own + 16),
      x: -wall * 0.78,
      y: 0,
      z: 8.67,
      yaw: -wall * 0.38,
      speed: 0,
      pose: 'stand',
      aboard: true,
    });
  }
  return people;
}

/** The passengers of one train, who sit and stand in its cars. */
export function createCarriage(quality: 'light' | 'high', seed: number, stock:MetroStock='M300',departure=12*3600) {
  const { centres, doors } = stockGeometry(stock);
  const cars = centres.map((_, car) => riders(car, seed, quality === 'high', stock,passengerLoad(departure)));
  /** Where people sit, in the frame the walking rider uses. */
  const people = cars.flatMap((cast, car) => cast.map((p) => ({ x: p.x, z: p.z - doors[car * 3 + 1] })));
  const actors = cars.map((cast) => cast.map((p) => ({ ...p })));
  const carriage = {
    people,
    /** In the sauna everybody sits in a towel. */
    towel: false,
    update,
  };
  /** `aboard` moves them with the floor of their car. */
  function update(train: Train, clock: number, bodies: Bodies, eye: Position, season = 'autumn', aboard?: Aboard) {
    for (const [i, cast] of cars.entries()) {
      const centre = train.door(i * 3 + 1, 'right'),
        rear = train.door(i * 3, 'right');
      const dx = rear.x - centre.x, dy = rear.y - centre.y, dz = rear.z - centre.z,
        length = Math.hypot(dx, dy, dz);
      const turn = Math.atan2(-centre.tx, -centre.tz);
      for (const [j, p] of cast.entries()) {
        const across = p.x - M300_WIDTH / 2, along = p.z / length, actor = actors[i][j];
        actor.x = centre.x - centre.tz * across + dx * along;
        actor.y = centre.y + dy * along;
        actor.z = centre.z + centre.tx * across + dz * along;
        actor.yaw = turn + p.yaw;
        actor.towel = carriage.towel;
        // The springs count the cars from the leading cab.
        if (aboard) Object.assign(actor, aboard.sway(cars.length - 1 - i, p.id, p.yaw, p.pose === 'stand'));
        bodies.draw(actor, clock, season, 0, eye);
      }
    }
  }
  return carriage;
}
