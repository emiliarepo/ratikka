import { dwell } from '../../travel/metro/service.js';
import type { MetroTrack } from '../../travel/metro/track.js';
import { doorSeconds, type MetroStock } from '../../vehicles/metro-stock.js';

export interface MetroSoundFrame {
  dt: number;
  clock: number;
  view: 'platform' | 'cab' | 'saloon' | 'exterior';
  speed: number;
  acceleration: number;
  doors: number;
  station: number;
  distance: number;
  pan: number;
  curvature?: number;
  stock: MetroStock;
  /** The track of this train, how far along it is in metres, and where on it the ear is. */
  track?: MetroTrack;
  s?: number;
  ear?: number;
  manualDoors?: boolean;
  muted?: boolean;
  /** Boarding code from the fitted stop in this direction. */
  next?: string;
  calls: boolean;
}

export function metroCues() {
  let previous: Pick<MetroSoundFrame, 'clock' | 'speed' | 'doors'> | undefined;
  let leg: string | undefined,
    departed = 0,
    opening: number | undefined;
  let called = false,
    warned = false;
  function reset() {
    previous = leg = opening = undefined;
    called = warned = false;
  }
  function update(f: MetroSoundFrame) {
    const { clock, doors, speed, next } = f;
    if (previous && clock < previous.clock) reset();
    const prior = previous;
    if (prior && clock === prior.clock) return;
    previous = { clock, doors, speed };
    if (next !== leg) {
      leg = next;
      departed = clock;
      called = false;
    }
    const call = next && !called && clock - departed >= 4 && speed > 0.5;
    if (call) called = true;
    const contiguous = prior && clock - prior.clock <= Math.max(0.25, f.dt * 1.5);
    const delta = contiguous ? doors - prior.doors : 0;
    const open = delta > 0 && prior?.doors === 0;
    if (open && !f.manualDoors) opening = clock - doors * doorSeconds;
    // Use the dwell clock after opening. Mid-dwell boarding only reveals the first closing frame.
    if (!contiguous || doors === 0 || open) warned = false;
    const warn =
      !warned &&
      ((opening !== undefined && doors === 1 && clock - opening >= dwell - 0.35 - 0.45 - doorSeconds - 1.1) ||
        (delta < 0 && prior?.doors === 1));
    if (warn) warned = true;
    if (!contiguous || warn || delta < 0 || doors === 0) opening = undefined;
    return {
      call: call && !f.muted && f.calls && f.view !== 'platform' ? next : undefined,
      open,
      warn,
      close: delta < 0 && doors === 0,
      slide: Math.sign(delta),
      start: contiguous && prior.speed <= 0.15 && speed > 0.15,
    };
  }
  return { update, reset };
}
