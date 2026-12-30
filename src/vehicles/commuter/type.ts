import type { Batch, Rect } from './batch.js';
import type { Shell } from './cab.js';
import type { TrainInterior } from './interior.js';
import type { Trim } from './saloon.js';

/** The moulded nose, in metres from the middle of the train. */
export interface NoseShape {
  /** Where the nose meets the straight car body. */
  join: number;
  /** The foremost point under the windscreen. */
  tip: number;
  /** How far the windscreen leans back, per square metre of height. */
  rake: number;
  /** How much higher the driver sits than in the other trains, seen from outside through a windscreen that starts high. */
  seat?: number;
  /** How much the body narrows at a height above the eaves. */
  shoulder(y: number): number;
  /** Depth of the nose from the front (0 rad) round to the side (a right angle), 1 to 0. */
  plan(angle: number): number;
}
/** One car body between its joints a and b. */
export interface Car {
  i: number;
  a: number;
  b: number;
  high: boolean;
}
/** What makes one commuter train look different from another. The builder shares the rest. */
export interface TrainType {
  name: string;
  room: TrainInterior;
  nose: NoseShape;
  /** Distances of the bogies from the middle, on both halves. A shared bogie stands under a joint. */
  bogies: { motor: readonly number[]; trailing: readonly number[]; shared: readonly number[] };
  /** The bellows, and half the gap between the car bodies. They reach up to `top`, or as high as on the Sm5. */
  gap: { half: number; depth: number; fold: number; ink: number; top?: number };
  /** Height of the wall over a door, where the roof starts that high. */
  lintel?: number;
  /** The doors. `pane` is the part of the printed saloon that shows through their glass. An oval spans both leaves, and `slots` are
   *  two narrow windows in each. `bands` are painted across the outside. */
  leaf: {
    ink: number; inside: number; frame: number; glass: number; pane: Rect; oval?: true;
    slots?: { apart: number; y: number; h: number };
    bands?: readonly { y: number; h: number; ink: number }[];
  };
  print: Print;
  trim: Trim;
  face(batch: Batch, shell: Shell, end: number, high: boolean): void;
  roof(batch: Batch, s: number, high: boolean): void;
  body(batch: Batch, car: Car): void;
}
export interface Print {
  button: Rect;
  plate?: Rect;
  /** Draw the 1024 by 512 print sheet. The pixel at (695, 462) stays white for plain colours. */
  paint(c: CanvasRenderingContext2D, line: string, destination: string, number: number): void;
}
