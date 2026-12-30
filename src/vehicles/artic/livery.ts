// X54 is a vehicle type, not a colour. Keep decoration independent of articulation,
// bogies, doors and operating direction. Colours are fitted to daylight photographs.
// `dots` are the round stickers in a curve over panels and windows. They belong on the glass, and riders see them from behind.
export const finishesByFleet = Object.freeze({
  city: { lower: 0x00834e, belt: 0xffc72b, ends: 0xf3f5f2, dots: 0x53b784, mark: 0xf7fbf6 },
  jokeri: { lower: 0x00bdc9, belt: 0x00bdc9, ends: 0xf3f5f2, dots: 0x7fdee1, mark: 0x112d3c },
  artic: { lower: 0x00855e, belt: 0xffcc48, ends: 0xffdc75, dots: 0x91c891, mark: 0xffffff },
});

export type Livery = keyof typeof finishesByFleet;
export type Palette = typeof finishesByFleet[Livery];
export type Variant = 'Artic' | 'X54';

export function fleetFor(line?: string | number, variant: Variant = 'X54'): Livery {
  if (variant === 'Artic') return 'artic';
  return /^15(?:[^0-9]|$)/.test(String(line)) ? 'jokeri' : 'city';
}
