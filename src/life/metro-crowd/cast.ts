import type { SkyTime } from '../../render/weather.js';
import { smooth as ramp } from '../../core/route.js';
import { ITAKESKUS, itisLocal } from '../../stations/metro/itakeskus/layout.js';
import { M300_DOORS } from '../../vehicles/m300/index.js';
import type { Place } from './places.js';
import type { Station, Obstacle } from '../../stations/parts/platforms/index.js';
import { stationFrame } from '../../stations/parts/platforms/frame.js';

export interface CrowdFrame extends Partial<Pick<SkyTime, 'season' | 'weather'>> {
  clock: number;
  eye: { x: number; y: number; z: number };
  inside: boolean;
  stops: readonly { station: string; direction: 0 | 1; seconds: number; doors: number }[];
  audio?: { context: AudioContext; bus: AudioNode };
}

const durations = {
  reunion: 4,
  directions: 6,
  selfie: 5,
  map: 12,
  coffee: 3,
  farewell: 4,
  watch: 3,
  stretch: 5,
  guitar: 20,
  accordion: 20,
};
type Act = keyof typeof durations;
export const encounters = Object.keys(durations) as Act[];
type Role =
  | { kind: 'wait'; turn: number }
  | { kind: 'walk'; run: number }
  | { kind: 'scene'; act: Act; guest: boolean };
export interface Person {
  x: number;
  inset: number;
  role: Role;
  style: number;
  phase: number;
  scale: number;
}
export function cast(
  station: Station,
  obstacles: readonly Obstacle[],
  high: boolean,
  seed: number,
  places: readonly Place[] = [],
) {
  const fixtures = obstacles.filter(o => o.stationId === station.id);
  for (const { station: stationId, direction, at: [x, , z] } of places) {
    if (stationId === station.id && direction !== undefined) fixtures.push({ stationId, x, z, radius: 0.81 });
  }
  const island: [number, number, number][] = [];
  for (const c of station.id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  return ([0, 1] as const).map((direction) => {
    const deck = station.platforms?.[direction];
    const frame = stationFrame(deck ? { ...station, platform: deck } : station);
    const { world, length, half } = frame;
    // Both verified active Itis strips face the same local platform edge;
    // the closed third face is not a waiting area. Use the physical
    // transform, independent of how each compiled deck orders its corners.
    const itis = station.id === ITAKESKUS && deck;
    const side = itis ?
      (itisLocal(world([length/2,0,1]))[2]<itisLocal(world([length/2,0,-1]))[2]?1:-1):
      (direction===0?1:-1)*(deck?-1:1);
    const at = (x: number, inset: number) => world([x, 0, side * (half(x) - inset)]);
    const blocked = [...fixtures];
    for (const entrance of station.entrances) {
      const landing=entrance.landings?entrance.landings[direction]:entrance.landing;
      if(!landing)continue;
      const [x,,z]=landing;
      blocked.push({ stationId: station.id, x, z, radius: 2 });
    }
    const people: Person[] = [];
    const occupied: [number, number, number][] = deck ? [] : island;
    const radius = Math.min(half(0), half(length));
    const narrow = !deck && radius < 3.8;
    const aisle = itis ? (direction === 0 ? 1.8 : 2.15) : 2.3;
    function add(x: number, inset: number, role: Role, phase: number, include = true) {
      const run =
        role.kind === 'walk' ? role.run : role.kind === 'scene' && role.guest && role.act === 'reunion' ? 3 : 0;
      const end = x + run;
      if (x < 2 || end > length - 2 || inset < aisle) return false;
      const lane = side * (radius - inset);
      if (occupied.some(([a, b, z]) => Math.abs(z - lane) < 0.83 && x < b + 0.9 && end > a - 0.9)) return false;
      for (let u = x; u <= end + 0.001; u += 0.5) {
        const point = at(u, inset);
        if (blocked.some((o) => Math.hypot(point[0] - o.x, point[2] - o.z) < o.radius + 0.83)) return false;
      }
      occupied.push([x, end, lane]);
      const scale = 0.91 + random() * 0.17,
        style = Math.floor(random() * 65536);
      if (include) people.push({ x, inset, role, phase, scale, style });
      return true;
    }
    const rear = itis ? aisle : deck ? Math.min(3.48, 2 * radius - 0.55) : Math.min(5.52, radius - (narrow ? 0.08 : 0.46));
    if (random() < 0.76) {
      const act = encounters[Math.floor(random() * encounters.length)],
        phase = random() * 90;
      const solo = act === 'watch' || act === 'stretch';
      const reserved = occupied.length, initial = seed;
      for (const offset of [0, -9, 9, -18, 18, -27, 27, -36, 36]) {
        const mid = length / 2 + offset;
        if (!add(mid - 0.65, rear, { kind: 'scene', act, guest: false }, phase)) continue;
        if (solo || add(mid + 0.65, rear, { kind: 'scene', act, guest: true }, phase)) break;
        people.length = 0;
        occupied.length = reserved;
        seed = initial;
      }
    }
    for (const door of M300_DOORS) {
      const skip = random(),
        n = 1 + Math.floor(random() * 3),
        sign = random() < 0.5 ? 1 : -1;
      for (let j = 0; j < n; j++) {
        const inset = deck ? Math.min(rear, 3.4 + random() * 0.16) : Math.min(radius - 0.08, 2.42 + random() * 0.28);
        const turn = j === 0 && n > 1 ? 0.83 * sign : j === 1 ? -0.76 * sign : random() - 0.5;
        const x = length / 2 + door + sign * (1.12 + j * 1.04);
        if (skip < 0.72) add(x, inset, { kind: 'wait', turn }, random() * 90, high || j < 2);
      }
    }
    const count = narrow ? 0 : 4;
    for (let i = 0; i < count; i++) {
      const span = (length - 10) / count;
      const start = 5 + span * i, run = Math.floor(span - 2);
      const inset = deck ? (itis ? rear : 2.45) : Math.min(4, radius - 0.46);
      const phase = random() * 90, include = high || i !== 3;
      if (add(start, inset, { kind: 'walk', run }, phase, include)) continue;
      for (let x = start; x <= start + run - 7; x += 3) {
        if (add(x, inset, { kind: 'walk', run: 7 }, phase, include)) break;
      }
    }
    const [a, , b] = at(0, 0),
      [c, , d] = at(length, 0);
    return {
      station: station.id,
      centre: frame.centre,
      length,
      people,
      direction,
      side,
      heading: Math.atan2(c - a, d - b),
      at,
    };
  });
}

export function pose(p: Person, clock: number, side: number, attention: number, detailed = false) {
  const { role, phase } = p;
  const t = clock + phase;
  let x = p.x,
    turn = 0,
    step = 0,
    walking = 0,
    gesture = 0;
  if (role.kind === 'wait') {
    if (detailed) {
      // Neighbours keep their feet angled towards each other. A train
      // draws their eyes at different times, then their shoulders.
      turn = -side * Math.PI / 2 + 0.68 * role.turn;
      const delay = (p.style % 11) * 0.035;
      const glance = ramp(3 * Math.sin(t * 0.39) - 1.94);
      gesture = Math.max(0.52 * glance, ramp((attention - delay) / 0.62) * (0.66 + 0.34 * (phase % 1)));
    } else turn = -side * (Math.PI / 2 - side * role.turn * (1 - attention) + attention * 0.28 * side);
  } else if (role.kind === 'walk') {
    const travel = role.run / (1.13 + (phase % 0.31)),
      leg = travel + 5;
    const u = t % (2 * leg),
      back = u >= leg,
      v = u % leg;
    const distance = role.run * Math.min(1, v / travel);
    x += back ? role.run - distance : distance;
    turn = Math.PI * (back ? 1 - ramp((v - travel - 2) / 1.3) : ramp((v - travel - 2) / 1.3));
    walking = ramp(v * 3) * ramp((travel - v) * 3);
    step = (distance * 4.85) / p.scale;
  } else {
    const u = t % 90;
    gesture = ramp((u - 5) / 0.85) * ramp((5 + durations[role.act] - u) / 0.85);
    turn = role.guest ? Math.PI : 0;
    if (role.act === 'reunion' && role.guest) {
      const distance = 3 * (1 - ramp((u - 2) / 4) + ramp((u - 26) / 4));
      x += distance;
      walking = Math.sin((Math.PI * distance) / 3);
      turn = Math.PI * (1 - ramp(u - 25) + ramp((u - 32) / 2));
      step = ((u < 25 ? -distance : distance) * 4.85) / p.scale;
    }
    if (!role.guest && (role.act === 'accordion' || role.act === 'guitar')) turn = -side * 0.98;
    if (role.act === 'selfie') turn -= side * (role.guest ? -1 : 1) * gesture * 1.48;
    if (role.act === 'watch' || role.act === 'stretch') turn = -side * 1.2;
  }
  return { x, turn, step, walking, gesture };
}
