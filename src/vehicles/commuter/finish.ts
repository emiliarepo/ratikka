import type { Rect } from './batch.js';
import type { Print } from './type.js';
import * as T from 'three';
import type { Node } from 'three/webgpu';
import {
  If, abs, atan, attribute, cameraWorldMatrix, diffuseColor, dot, float, floor, fract, max, mix, normalView, normalWorldGeometry, positionLocal, positionWorld, positionViewDirection,
  pow, reflect, select, sin, smoothstep, varying, vec3, vec4,
} from 'three/tsl';
import { addLamplight } from '../../render/lamplight.js';
import { dress } from '../../render/dress.js';
import { openSky, seen, tunnelled } from '../../render/gpu/lit.js';
import { ownNumber, steady } from '../../render/gpu/nodes.js';
import { cabGlass, glazed } from '../saloon/cab-glass.js';
import { drawnPicture } from '../../render/drawn.js';

// Rectangles in the generated print sheet, measured from its top left.
export const sign: Rect = [6, 6, 1012, 132],
  badge: Rect = [6, 150, 490, 138],
  fleetA: Rect = [520, 150, 232, 138],
  fleetB: Rect = [774, 150, 232, 138],
  pane: Rect = [6, 300, 600, 206],
  doorPane: Rect = [268, 300, 66, 206],
  button: Rect = [620, 300, 110, 110],
  plate: Rect = [750, 300, 262, 190];
export const GLASS = 1,
  SALOON = 2,
  LED = 3,
  WHITE = 4,
  RED = 5,
  STRIP = 6;

/** Of each arrow: its straight side, its tip and how high that is, and its top and bottom. */
const ARROWS = [
  [-7.32, -24.41, -2.79, -14.98, 9.53],
  [7.25, 26.17, -3.31, -14.23, 7.61],
] as const;

export function brush(c: CanvasRenderingContext2D) {
  function rect(x: number, y: number, w: number, h: number, color: string | CanvasGradient) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function type(s: string, x: number, y: number, size: number, width: number, color = '#fff') {
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.font = 'bold ' + size + 'px Arial, sans-serif';
    c.fillStyle = color;
    c.fillText(s, x, y, width);
  }
  /** The arrows on a door button. As letters they come from a font that the browser looks for when the first train is
   * painted, which holds up a whole frame. */
  function arrows(x: number, y: number) {
    c.fillStyle = '#fff';
    c.beginPath();
    for (const [side, tip, height, top, bottom] of ARROWS) {
      c.moveTo(x + side, y + top);
      c.lineTo(x + tip, y + height);
      c.lineTo(x + side, y + bottom);
      c.closePath();
    }
    c.fill();
  }
  return { rect, type, arrows };
}

export function printSm5(c: CanvasRenderingContext2D, line: string, destination: string, number: number) {
  const { rect, type, arrows } = brush(c);
  rect(0, 0, 1024, 512, 'white');
  rect(0, 0, 1024, 143, '#100f11');
  c.shadowColor = '#ff8300';
  c.shadowBlur = 10;
  type(line, 105, 79, 132, 165, '#ffde69');
  type(destination.toLocaleUpperCase('fi'), 609, 77, 97, 790, '#ffc549');
  c.shadowBlur = 0;
  for (let x = 0; x < 1024; x += 6) rect(x, 0, 1.5, 141, '#201613');
  for (let y = 0; y < 141; y += 6) rect(0, y, 1024, 1.5, '#201613');
  rect(0, 146, 504, 145, '#9b358a');
  type('HSL  |  HRT', 250, 202, 79, 443);
  type('Helsingin seudun liikenne', 250, 259, 34, 441);
  for (const [x, letter] of [
    [636, 'A'],
    [890, 'B'],
  ] as const) {
    type(number + ' ' + letter, x, 198, 98, 220, '#165170');
    type('LÄHIJUNA   /   Sm5', x, 262, 23, 213, '#315269');
  }
  // A shallow painted compartment seen through the glazing. Keep the
  // light diffusers, reflections and seat backs readable at grazing angles.
  const light = c.createLinearGradient(0, 300, 0, 506);
  light.addColorStop(0, '#817f78');
  light.addColorStop(0.28, '#dbcfac');
  light.addColorStop(1, '#655f64');
  rect(...pane, light);
  rect(10, 311, 593, 6, '#fff6d8');
  for (let x of [30, 330]) {
    rect(x, 339, 260, 116, '#44444a');
    rect(x + 7, 345, 246, 103, '#262d36');
    rect(x + 10, 349, 240, 5, '#687779');
  }
  for (let x of [65, 208, 395, 532]) {
    c.fillStyle = '#283649';
    c.beginPath();
    c.roundRect(x - 55, 419, 110, 110, 19);
    c.fill();
    rect(x - 39, 422, 78, 6, '#99a5aa');
    rect(x - 43, 440, 86, 65, '#47405a');
  }
  rect(301, 303, 7, 200, '#dac065');
  rect(...button, '#1f272c');
  for (const [r, color] of [
    [49, '#95ffb6'],
    [41, '#263637'],
    [35, '#147596'],
  ] as const) {
    c.beginPath();
    c.arc(675, 355, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  arrows(675, 356);
  rect(...plate, '#353f48');
  type('Sm5  ' + number, 881, 347, 45, 226);
  type('JUNAKALUSTO OY', 881, 394, 23, 221);
  type('160 km/h   ·   25 kV', 881, 445, 21, 220);
}

function atlas(print: Print, line: string, destination: string, number: number) {
  let shown = destination;
  const map = drawnPicture(1024, 512, (c) => print.paint(c, line, shown, number));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return {map, repaint(destination: string) {
    if (shown === destination) return;
    shown = destination;
    map.needsUpdate = true;
  }};
}

/** Night from 0 to 1, and 1 or -1 for the end that leads. A coupled unit has 2 for white lamps only, 3 for red ones only and 0 for none. */
interface Own { state: { value: T.Vector2 } }
const night = ownNumber<Own>((m) => m.state.value.x),
  leading = ownNumber<Own>((m) => m.state.value.y);
const code = varying(attribute<'float'>('finishId', 'float')),
  one = float(1);
const coat = tunnelled(seen((sum, light) => {
  const f = abs(code).toVar(),
    print = diffuseColor.rgb as unknown as Node<'vec3'>;
  // The roof curves away from the lamps and the skirt is below the platform.
  const h = positionLocal.y, side = smoothstep(.67, 1.65, h).mul(smoothstep(3.28, 4.1, h).oneMinus());
  const lamps = vec3(0).toVar();
  addLamplight({ indirectDiffuse: lamps }, positionWorld.add(normalWorldGeometry.mul(1.3)), normalWorldGeometry, undefined, .36);
  const glint = smoothstep(2.4, 3.02, h).mul(smoothstep(3.02, 3.46, h).oneMinus());
  sum.mulAssign(mix(1, side.mul(.57).add(.39), night));
  sum.addAssign(lamps.mul(side.mul(.84).add(.18)).mul(glint.mul(2.3).add(1)));
  If(f.greaterThan(0.5).and(f.lessThan(2.5)), () => glazed(() => {
    const day = light.indirectDiffuse.div(max(print, 0.001));
    sum.assign(cabGlass(day, vec3(0.6, 0.57, 0.5).mul(night)));
  }, () => {
    const eye = positionViewDirection,
      ray = cameraWorldMatrix.mul(vec4(reflect(eye.negate(), normalView), 0)).xyz.toVar(),
      rim = pow(one.sub(abs(dot(normalView, eye)).min(1)), 3).toVar(),
      block = floor(atan(ray.x, ray.z).mul(10)),
      roof = fract(sin(block).mul(152)).mul(0.13).add(0.08).toVar(),
      sky = mix(vec3(0.019, 0.032, 0.045), vec3(0.39, 0.55, 0.68), smoothstep(roof.sub(0.026), roof.add(0.026), ray.y))
        .mul(one.sub(smoothstep(0.15, 0.83, ray.y).mul(0.6))),
      room = select(f.greaterThan(1.5), night.mul(0.89).add(0.102).mul(one.sub(rim.mul(0.72))), 0.16);
    sum.assign(sum.mul(0.14).add(sky.mul(openSky).mul(one.sub(night.mul(0.94))).mul(rim.mul(0.53).add(0.18))).add(print.mul(room)));
  }, f.lessThan(1.5))).ElseIf(f.greaterThan(2.5).and(f.lessThan(3.5)), () => {
    sum.assign(print.mul(1.65));
  }).ElseIf(f.greaterThan(3.5).and(f.lessThan(5.5)), () => {
    // Without a direction the vehicle stands inside the train and shows no lamps.
    const ahead = f.lessThan(4.5);
    If(code.mul(leading).mul(select(ahead, 1, -1)).greaterThan(0).and(abs(leading).notEqual(select(ahead, 3, 2))), () => {
      sum.assign(select(ahead, vec3(3, 2.55, 1.67), vec3(1.7, 0.009, 0.012)));
    });
  }).ElseIf(f.greaterThan(5.5), () => {
    sum.addAssign(print.mul(night.add(0.25)));
  });
}));

export function finish(print: Print, line: string, destination: string, number: number) {
  const state = { value: new T.Vector2(0, 1) };
  const { map, repaint } = atlas(print, line, destination, number);
  const own: Own = { state };
  const material = Object.assign(
    new T.MeshStandardMaterial({ map, side: T.DoubleSide, vertexColors: true, roughness: 0.36 }),
    own,
  );
  steady(
    dress(material, {}, coat),
    map,
    { get value() { return state.value.x; } },
    { get value() { return state.value.y; } },
  );
  return { material, state, repaint };
}
