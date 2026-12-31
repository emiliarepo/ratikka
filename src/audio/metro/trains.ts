import type { MetroStock } from '../../vehicles/metro-stock.js';

/** A band of noise: its pitch in Hz, and how loud it is at full speed. */
type Band = readonly [hz: number, volume: number];
/** How one series of trains sounds from inside. */
export interface Nature {
  /** The heave of the floor, the boom of the body, the wheels, the roar of the rail and the air. */
  deep: Band;
  boom: Band;
  wheels: Band;
  roar: Band;
  air: Band;
  /** The ventilation, which also blows at a platform. */
  fan: Band;
  /** The motors: loudness, Hz for each metre a second, and the pulses that chop their current, as pairs of the speed
   * in m/s from which they hold and how many of them fall on one turn of the field. Without a pair they keep `pulse`. */
  motor: number;
  turn: number;
  pulse: number;
  steps: readonly (readonly [speed: number, pulses: number])[];
  whine: number;
  /** How hard joints knock, and the pitch that the floor answers with. */
  knock: number;
  floor: number;
}

/** Thirty years lie between the three. The oldest booms and shifts its pulses like gears, the second one hisses and
 * is lean in the bass, and the newest is heavy, soft and dull. */
export const natures: Record<MetroStock, Nature> = {
  M100: {
    deep: [66, 1.3], boom: [128, .67], wheels: [410, .255], roar: [1500, .062], air: [5600, .0092],
    fan: [172, .11], motor: .03, turn: 7.6, pulse: 340, steps: [[2.6, 15], [5.4, 9], [8.8, 5], [13, 3]], whine: .02,
    knock: 1.15, floor: 92,
  },
  M200: {
    deep: [36, .72], boom: [135, .47], wheels: [430, .247], roar: [1500, .068], air: [6200, .019],
    fan: [236, .1], motor: .016, turn: 8.3, pulse: 520, steps: [[7.5, 9], [11.5, 5]], whine: .017,
    knock: .85, floor: 128,
  },
  M300: {
    deep: [69, 1.75], boom: [122, .99], wheels: [380, .31], roar: [1500, .038], air: [5200, .0062],
    fan: [148, .12], motor: .02, turn: 8, pulse: 780, steps: [], whine: .009,
    knock: .8, floor: 78,
  },
};

/** The note of the pulses at a speed, in Hz. */
export function chopped({ pulse, steps, turn }: Nature, v: number) {
  let hz = pulse;
  for (const [from, pulses] of steps) if (v >= from) hz = pulses * turn * v;
  return hz;
}
