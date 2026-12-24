import { dwell } from '../../travel/metro/service.js';
import { doorSeconds } from '../../vehicles/metro-stock.js';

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
    warned = false,
    travel = 0,
    axle = 0;
  function reset() {
    previous = leg = opening = undefined;
    called = warned = false;
    travel = axle = 0;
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
    if (contiguous) travel += (prior.speed + speed) * 0.5 * (clock - prior.clock);
    const gap = [18, 2.4, 14, 2.4, 31, 2.4][axle];
    const joint = travel >= gap;
    if (joint) {
      travel %= gap;
      axle = (axle + 1) % 6;
    }
    return {
      call: call && !f.muted && f.calls && f.view !== 'platform' ? next : undefined,
      open,
      warn,
      close: delta < 0 && doors === 0,
      slide: Math.sign(delta),
      joint,
      start: contiguous && prior.speed <= 0.15 && speed > 0.15,
    };
  }
  return { update, reset };
}
