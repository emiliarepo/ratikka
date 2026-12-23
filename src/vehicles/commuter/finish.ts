import type { Rect } from './batch.js';
import type { Print } from './type.js';
import * as T from 'three';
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
  return { rect, type };
}

export function printSm5(c: CanvasRenderingContext2D, line: string, destination: string, number: number) {
  const { rect, type } = brush(c);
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
  type('◀ ▶', 675, 356, 26, 61);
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

export function finish(print: Print, line: string, destination: string, number: number) {
  const state = { value: new T.Vector2(0, 1) };
  const {map, repaint} = atlas(print, line, destination, number);
  const material = new T.MeshPhongMaterial({
    map,
    side: T.DoubleSide,
    vertexColors: true,
    shininess: 47,
    specular: 0x202126,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.trainState = state;
    shader.vertexShader =
      'attribute float finishId; varying float finishCode;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n finishCode=finishId;',
      );
    shader.fragmentShader =
      'varying float finishCode; uniform vec2 trainState;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
 float f=abs(finishCode), night=trainState.x;
 if(f>.5 && f<2.5){
 vec3 eye=normalize(vViewPosition);
 vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
 float rim=pow(1.-abs(dot(normal,eye)),3.);
 float az=atan(ray.x,ray.z);
 float roof=.08+.13*fract(sin(floor(az*10.))*152.);
 vec3 sky=mix(vec3(.019,.032,.045),vec3(.39,.55,.68),smoothstep(roof-.026,roof+.026,ray.y));
 sky*=1.-.6*smoothstep(.15,.83,ray.y);
 outgoingLight=outgoingLight*.14+(1.-.94*night)*sky*(.18+.53*rim)
 +diffuseColor.rgb*(f>1.5 ? (.102+night*.89)*(1.-.72*rim) : .16);
 } else if(f>2.5 && f<3.5) outgoingLight=diffuseColor.rgb*1.65;
 else if(f>3.5 && f<5.5){
 // Without a direction the vehicle stands inside the train and shows no lamps.
 if(finishCode*trainState.y*(f<4.5 ? 1. : -1.)>0.)
 outgoingLight=f<4.5 ? vec3(3.,2.55,1.67) : vec3(1.7,.009,.012);
 } else if(f>5.5) outgoingLight+=diffuseColor.rgb*(.25+night);
 #include <opaque_fragment>`,
      );
  };
  return { material, state, repaint };
}
