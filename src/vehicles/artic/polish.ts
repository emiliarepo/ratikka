import type { Node } from 'three/webgpu';
import { abs, cameraPosition, cameraWorldMatrix, clamp, cross, dot, float, fract, fwidth, length, max, min, mix, normalize, positionWorld, pow, reflect, sin, smoothstep, step, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { Object3D } from 'three';
import { grain } from '../../render/gpu/grain.js';
import { around } from '../../render/rainlight/around.js';
import { streakAt } from '../../render/rainlight/streaks.js';
import { tones } from '../../render/rainlight/shaders.js';
import { carRain } from '../cars/paintwork.js';

type F = Node<'float'>;
type V3 = Node<'vec3'>;

/** The number of a panel rides on top of its surface code, as a multiple of this. A card has no room for one more varying. */
export const PANEL = 10;
/** How many numbers there are. They and the code fit in a byte. */
export const PANELS = 24;

const told = (name: string, other: number) => uniform(other, 'float').onObjectUpdate(({ object }: { object?: Object3D | null }) => {
  // A door hangs one step below its body.
  for (let at = object?.parent; at; at = at.parent) {
    const value: unknown = at.userData[name];
    if (typeof value === 'number') return value;
  }
  return other;
});
/** Where the wheels of this body are, in metres from its middle, or far away where it has none. */
export const axle = told('axle', 99);
/** Half the way between the bogies of a body that stands on two, and 0 with one. */
export const apart = told('apart', 0);
/** 1 where the body points along -z, and -1 where it is turned. */
export const heading = told('heading', 1);

/** How dark it is when lamps begin to outshine the picture, and when they do so in full. With the sun on the horizon it is a tenth. */
export const DUSK = [0.2, 0.8] as const;

/** A picture holds a lamp or a lit window hardly brighter than white, and in the street it is a hundred times as bright as paint.
 * Lacquer gives back a twentieth of that, so it needs the light that the picture lost. By day the picture holds all there is, and a wall in the sun must
 * not stand brighter in the paint than in the street. */
export const vivid = (light: V3, dark: F) => {
  const over = max(light.x, max(light.y, light.z)).sub(0.3).max(0).toVar();
  return light.mul(over.mul(smoothstep(...DUSK, dark).mul(6.5)).min(9).add(1));
};

interface Coat {
  /** How the surface faces, for the eye. */
  normal: V3;
  p: V3; along: F;
  /** The number of the sheet, or 0 where the shapes do not tell. */
  panel: F;
  /** 1 on the old tram. Its sheets have more dents, and hang less straight. */
  aged: F;
  /** A river of water at this place: how far aside of its middle, and how much of the place it covers. */
  run: Record<'lean' | 'cover', F>;
}
/** How far the sheets lean up at the height `y`. The lower panels bulge a little, the belt under the roof is round, and each upper edge turns away to the sky. */
const bulgeAt = (y: F) => {
  const low = step(y, 1.16), belt = step(2.74, y).mul(step(y, 2.9));
  return low.mul(y.sub(0.74).mul(0.21)).add(belt.mul(y.sub(2.815).mul(2.4))).add(low.mul(smoothstep(0.98, 1.139, y).pow2().mul(0.5)));
};
/** Which way lacquer sends the look of the eye. A panel is never quite flat, hangs a little askew, and is round at its edges: so what it
 * mirrors wobbles, jumps at each joint, and draws out into a line along the shoulders. `turning` is half the turn of that way within one pixel. */
export function bentRay({ normal, p, along, panel, aged, run }: Coat) {
  const face = normalize(cameraWorldMatrix.mul(vec4(normal, 0)).xyz).toVar(), eye = normalize(positionWorld.sub(cameraPosition)).toVar();
  // Where no joint is known, a wall turns slowly from one place to the next. A jump there would tear what it mirrors in the middle of a sheet.
  const known = step(0.5, panel).toVar();
  const luck = (n: number) => mix(grain(vec2(along.mul(0.8), n)), fract(sin(panel.mul(12.9898).add(n)).mul(43758.5453)), known).sub(0.5);
  const at = vec2(along, p.y).add(panel.mul(3.7)).toVar();
  const broad = vec2(grain(at.mul(vec2(1.7, 2.1))), grain(at.mul(vec2(1.9, 1.6)).add(31))).sub(0.5).mul(aged.mul(0.03).add(0.034));
  const fine = vec2(grain(at.mul(vec2(7, 9))), grain(at.mul(vec2(8, 7)).add(17))).sub(0.5).mul(0.007);
  // The film of rain runs down in long folds, which lean to the sides.
  const folds = grain(vec2(along.mul(31), p.y.mul(1.7))).sub(0.5).mul(carRain).mul(0.03);
  // Far away a shoulder is a few pixels high and ends with a snap. A card compares pixels two by two, so it would see that snap in some pairs and not in
  // others, and the line would break into pieces. What the bulge does within a pixel therefore comes from the bulge itself.
  const tall = fwidth(p.y).toVar(), below = bulgeAt(p.y.sub(tall)).toVar(), above = bulgeAt(p.y.add(tall)).toVar(), here = bulgeAt(p.y).toVar();
  const bulge = here.mul(2).add(below).add(above).mul(0.25), bend = max(abs(here.sub(below)), abs(above.sub(here)));
  const upright = smoothstep(0.5, 0.2, abs(face.y)).toVar();
  const aside = normalize(cross(vec3(0, 1, 0), face).add(vec3(1e-4, 0, 0)));
  const sheet = face.add(aside.mul(broad.x.add(fine.x).add(folds).add(luck(1).mul(aged.mul(0.03).add(0.03))).add(run.lean.mul(run.cover).mul(0.3))).mul(upright))
    .add(vec3(0, 1, 0).mul(broad.y.add(fine.y).add(luck(5).mul(aged.mul(0.02).add(0.03)))).mul(upright)).toVar();
  const facing = clamp(dot(eye, face).negate(), 0, 1).toVar();
  const turning = length(fwidth(reflect(eye, normalize(sheet)))).mul(0.5).add(bend.mul(upright)).min(0.5).toVar();
  return { ray: normalize(reflect(eye, normalize(sheet.add(vec3(0, bulge.mul(upright), 0))))).toVar(), facing, turning };
}
/** The share of light that lacquer gives back: a twentieth straight on, and nearly all along the side. Water on it adds a little. */
export const glossy = (facing: F) => pow(facing.oneMinus(), 3.4).mul(0.86).add(0.07).add(carRain.mul(0.022));

/** The lamps in lacquer as long lines. The brushes of the washing hall turn on upright axles and scratch it along the car, and such
 * scratches spread light up and down. Low panels look down on the road. While that is wet it is a rough mirror too, and sends them the
 * lamps on the other side of it. `height` is that above the rails. Water runs down the panel in upright threads,
 * and each breaks the line a little to its side. `along` is the way along the panel. */
export function lines(ray: V3, height: F, along: F) {
  const down = step(ray.y, 0).toVar(), there = positionWorld.add(ray.mul(height.max(0.05).div(ray.y.negate().max(0.03))).mul(down)).toVar();
  const way = normalize(vec3(ray.x, abs(ray.y).max(0.012), ray.z)).toVar();
  const torn = mix(1, smoothstep(0.25, 0.7, grain(vec2(along.mul(37), height.mul(1.3)))).mul(0.85).add(0.45), carRain);
  // A street lamp outshines a shop window by far more than a picture can hold. Its light is nearly white. A sign or a signal keeps its colour.
  const light = streakAt(around, there, way, mix(0.07, 0.2, down)).min(16).toVar(), white = min(light.x, min(light.y, light.z));
  return light.mul(smoothstep(0.8, 5, white).mul(2.2).add(1)).mul(mix(0.4, carRain.mul(0.95), down)).mul(torn);
}
/** What wet lacquer keeps of its own colour at night. The lamps stand above it, so the low panels get less and less of their light. */
export const wetNight = (y: F, dark: F) => mix(1, smoothstep(0.25, 1.25, y).mul(0.34).add(0.42), dark.mul(carRain.mul(0.6).add(0.4)));

/** By day the tones of the picture lift a deep green far more than the yellow and white beside it. This takes the livery greens back to what
 * photographs show beside the yellow of the same tram, where it keeps the share `kept` of its light. The pale dots on the windows and the turquoise of line 15 are no such green. */
export const deepened = (rgb: V3, daylight: F, kept: F) => {
  const most = rgb.y.max(0.001), green = smoothstep(0.12, 0.05, rgb.x.div(most)).mul(smoothstep(0.75, 0.6, rgb.z.div(most))).mul(step(0.02, rgb.y));
  return mix(1, kept, green.mul(daylight));
};

/** The sun in the clear coat: a small bright core with a soft shine around it. `lit` is how much of the sun gets here. */
export const sunIn = (ray: V3, lit: F) => {
  const near = dot(ray, tones.sunDir).max(0).toVar();
  return vec3(1, 0.88, 0.7).mul(pow(near, 1400).mul(26).add(pow(near, 90).mul(0.55))).mul(lit);
};
/** Where a drop that ran down here has come from: the wind of the ride drags it back. */
export const dragged = (along: F, y: F, side: F, drag: F) => along.sub(float(2.9).sub(y).mul(drag).mul(side));
