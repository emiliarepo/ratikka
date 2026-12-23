import type { Group } from 'three';
import { visitChoice, pickMoment } from '../encounters/kamppi.js';
import { isGateOpen, type GateContext } from '../encounters/choreography.js';
import { mod, smooth } from '../../core/route.js';
import type { CrowdFrame } from './cast.js';
import type { Place } from './places.js';
import type { Solo } from './music.js';
import type { Bodies } from './bodies.js';
import { rigs } from './rig.js';
import { performanceAt } from './performance.js';
import { kantele, violin, mirror, choir, supporters, keepUps, juggle } from './performers.js';
import { glider, plant, pinwheel, books, parcel, tram } from './passing.js';
import { buckets, flowers, instantPhoto, luggage, scarf, thermos } from './travellers.js';
import { balloons, parasol, skis, star } from './seasonal.js';
import { inspector, paper, wayfinding, cleaner } from './routines.js';
import { welcome, sleepy, bun, bike } from './waiting.js';
import { student, iceCream, berries, chanterelles } from './harvest.js';
import { skates, mittens, gifts } from './winter.js';
import { bakery, soup, yoyo, floorball, pizza } from './day.js';
import { boots, sled, glasses, fan, reflector } from './weather.js';

const acts = {
  kantele, inspector, paper, wayfinding, cleaner, welcome, sleepy, bun, bike, student, iceCream,
  berries, chanterelles, skates, mittens, gifts,
  violin, mirror, choir, supporters, keepUps, juggle, glider, plant, pinwheel, books, parcel, tram,
  buckets, flowers, instantPhoto, luggage, scarf, thermos, balloons, parasol, skis, star,
  bakery, soup, yoyo, floorball, pizza, boots, sled, glasses, fan, reflector,
};
export type Act = keyof typeof acts;
export const names = Object.keys(acts) as Act[];

export function programme(place: Place, ctx: GateContext): Act | null {
  const { hour, season, weather } = ctx;
  const [first, second, third] = place.acts;
  const platform = place.direction !== undefined;
  const offset = pickMoment([0, 1, 2, 3, 4, 5, 6, 7], place.key, 0);
  const slot = mod(Math.floor(hour * 2) + offset, 8);
  const pick = (options: readonly Act[]) => pickMoment(options, place.key, hour);
  if (isGateOpen({ fromHour: 21, toHour: 6 }, ctx)) {
    if (slot === 2 || slot === 5 || slot === 3) return null;
    if (slot === 7 && (hour >= 21 || hour < 1)) return 'pizza';
    return pick(platform ? ['sleepy', 'thermos', 'luggage', 'welcome'] : ['sleepy', 'cleaner', 'wayfinding', 'welcome']);
  }
  if (slot === 2 || (slot === 5 && platform)) return null;
  if (slot === 1) return second;
  if (slot === 4) return third;
  if (slot === 0 && hour >= 9) {
    if (season === 'winter') return pick(['skates', 'gifts', 'mittens']);
    if (season === 'summer') return pick(['berries', 'iceCream']);
    if (season === 'spring') return pick(['student', 'flowers']);
    return pick(['chanterelles', 'scarf']);
  }
  if (slot === 5) {
    if (weather === 'rain') return 'parasol';
    if (season === 'winter') return hour >= 16 || hour < 8 ? 'star' : 'skis';
    if (season === 'spring') return 'balloons';
    if (season === 'summer') return 'pinwheel';
    return 'scarf';
  }
  if (slot === 6) {
    if (weather === 'rain' && !platform) return 'boots';
    if (weather === 'snow' && season === 'winter' && !platform) return 'sled';
    if (weather === 'mist') return 'glasses';
    if (weather === 'clear' && season === 'summer' && hour >= 11 && hour < 18) return 'fan';
    if (weather === 'overcast' && season !== 'summer' && (hour < 9 || hour >= 16)) return 'reflector';
  }
  if (slot === 7) {
    if (hour < 10) return pick(['bakery', platform ? first : 'thermos']);
    if (hour < 14) return pick(['soup', 'bun']);
    if (hour < 17) return pick(['yoyo', 'welcome']);
    if (!platform) return pick(['floorball', 'bike']);
  }
  if (slot === 6 || slot === 7) {
    if (hour < 10) return pick(['paper', 'bun', 'wayfinding', 'inspector']);
    if (hour < 15) return pick(['kantele', 'wayfinding', 'bun', 'inspector', platform ? 'welcome' : 'bike']);
    if (hour < 19) return pick(['welcome', 'inspector', 'wayfinding', 'luggage', platform ? 'thermos' : 'bike']);
    return pick(['welcome', 'kantele', 'supporters', 'thermos']);
  }
  return first;
}

export function approach(stops: CrowdFrame['stops'], id: string, direction?: 0 | 1) {
  let attention = 0;
  for (const stop of stops) {
    if (stop.station === id && (direction === undefined || stop.direction === direction)) {
      attention = Math.max(attention, stop.doors, smooth((30 - stop.seconds) / 9) * smooth((stop.seconds + 7) / 7));
    }
  }
  return attention;
}

export function encounter(place: Place, group: Group, high: boolean, bodies: Bodies) {
  const { at, station, direction, yaw } = place;
  let batch: ReturnType<typeof rigs> | undefined;
  let salt = 0;
  for (const ch of place.key) salt = Math.imul(salt, 31) + ch.charCodeAt(0);
  const ctx = { hour: 0, season: 'summer', weather: undefined as CrowdFrame['weather'] };
  const visit = visitChoice(() => programme(place, ctx));
  function update({ clock, season = 'summer', weather, stops, eye, inside, audio }: CrowdFrame): Solo | undefined {
    const height = eye.y - at[1];
    const distance = Math.hypot(eye.x - at[0], height - 1.4, eye.z - at[2]);
    const near = Math.abs(height) < 11 && distance < (high ? 132 : 76);
    ctx.hour = mod(clock / 3600, 24);
    ctx.season = season;
    ctx.weather = weather;
    const act = visit(near, place.key, clock / 3600);
    if (!act) {
      if (batch) batch.group.visible = false;
      return;
    }
    if (!batch) {
      batch = rigs(6, high, at, at, bodies);
      batch.group.name = place.key;
      group.add(batch.group);
    }
    const arrival = approach(stops, station, direction);
    batch.group.visible = true;
    batch.begin();
    const p = performanceAt(batch, at, yaw, salt >>> 0, names.indexOf(act), eye, clock, arrival, inside, season);
    acts[act](p);
    batch.finish();
    if (audio && (act === 'violin' || act === 'choir' || act === 'kantele') && distance < 19 && Math.abs(height - 1.4) < 3.8) {
      const volume = smooth(1 - distance / 19) * (inside ? 0.23 : 0.77);
      if (act === 'choir') return { act, volume: volume * (0.62 + arrival * 0.21), t: p.time };
      return { act: act === 'violin' && arrival > 0.45 ? 'refrain' : act, volume, t: p.time };
    }
  }
  return { update, dispose: () => batch?.dispose() };
}
