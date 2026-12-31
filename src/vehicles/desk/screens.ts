import * as THREE from 'three';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { attribute, Fn, fwidth, length, materialColor, mix, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import type { Panel } from './console.js';
import { initialLevel } from '../../render/levels.js';
import { openSky } from '../../render/gpu/lit.js';
import { tones, windowSun } from '../../render/rainlight/shaders.js';
import { held } from './light.js';
import { painted } from '../seen.js';
import { displayLater } from '../../render/optics/later.js';

/** The picture of all three screens, before it is made finer for a near eye. */
export const WIDE = 1200, HIGH = 192;
const FINE = initialLevel.compact ? 1 : 1.5;
/** How bright the screens still are at night. The picture of a phone does not get used to the dark, so there they stay easy to read. */
const LEAST = initialLevel.compact ? 0.6 : 0.28;
/** By day a screen is dimmer than the street behind it. */
const DAY = initialLevel.deep ? 0.68 : 1;
// Black glass is never quite black: the panel leaks a little, and its matt face spreads the light of the sky.
const haze = tones.skyMid.mul(uv().y.mul(.012).add(.007)).mul(windowSun.add(.6)).mul(openSky).mul(held).add(vec3(.0025, .003, .0036));
const shown = (materialColor as unknown as Node<'vec4'>).rgb;
const paper = Fn(() => shown.add(haze))();
/** Close up, each point of a screen shows its three colours. The face of a dial, with a matt of 1, does not. */
const crystal = (wide: number, high: number) => Fn(() => {
  const at = uv().mul(vec2(wide, high)), near = smoothstep(.16, .42, length(fwidth(at))).oneMinus().mul(attribute<'float'>('matt', 'float').oneMinus());
  const stripe = at.x.fract().mul(3).floor();
  const colours = vec3(stripe.equal(0).select(1.7, .65), stripe.equal(1).select(1.7, .65), stripe.equal(2).select(1.7, .65)).mul(at.y.fract().sub(.5).abs().mul(-.9).add(1.22));
  return shown.mul(mix(vec3(1), colours, near)).add(haze);
})();

/** A screen on a desk: its middle, how it leans back and turns, its size in metres, and its place in the drawing. A `dial` is printed. */
export interface Face {
  at: THREE.Vector3Tuple; lean: number; turn?: number; w: number; h: number;
  from: readonly [x: number, y: number, w: number, h: number]; dial?: boolean;
}
/** Three panels beside each other: screens, or the faces of dials. The panes lie on the board, under the rims of their frames. */
export const row = ([a, b, c]: THREE.Vector3Tuple, { y, z, lean, w, h, step }: Panel, dial = false): Face[] => [0, 1, 2].map(i => ({
  at: [a + (i - 1) * step, b + y + 0.003 * Math.sin(lean), c + z + 0.003 * Math.cos(lean)], lean, w, h, from: [(i * WIDE) / 3, 0, WIDE / 3, HIGH], dial,
}));

/** The screens of a desk, in one drawing and one draw call. */
export function screens(parent: THREE.Object3D, faces: readonly Face[], wide = WIDE, high = HIGH) {
  const canvas = document.createElement('canvas');
  canvas.width = wide * FINE;
  canvas.height = high * FINE;
  const context = canvas.getContext('2d');
  if (!context) throw Error('Cannot draw instruments without a 2D context');
  const c = context;
  c.scale(FINE, FINE);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  // Keep the CanvasTexture mip chain for the oblique wing displays.
  map.anisotropy = 4;
  const material = initialLevel.compact
    ? new THREE.MeshBasicMaterial({ map, toneMapped: false })
    : new MeshBasicNodeMaterial({ map, toneMapped: false });
  const lit = faces.every(face => face.dial) ? paper : crystal(wide, high);
  if (material instanceof MeshBasicNodeMaterial) material.colorNode = lit;
  const later = (mesh: THREE.Mesh) => (initialLevel.passes === 3 ? displayLater(mesh, () => lit) : mesh);
  const geometry = new THREE.BufferGeometry(), vertices: number[] = [], places: number[] = [], matt: number[] = [], indices: number[] = [];
  const point = new THREE.Vector3(), turned = new THREE.Euler();
  for (const [i, { at, lean, turn = 0, w, h, from: [x, y, wide0, high0], dial }] of faces.entries()) {
    turned.set(-lean, turn, 0, 'YXZ');
    for (const v of [0, 1])
      for (const u of [0, 1]) {
        point.set((u - 0.5) * w, (v - 0.5) * h, 0).applyEuler(turned);
        vertices.push(point.x + at[0], point.y + at[1], point.z + at[2]);
        places.push((x + u * wide0) / wide, 1 - (y + (1 - v) * high0) / high);
        matt.push(Number(dial ?? false));
      }
    indices.push(...[0, 1, 2, 2, 1, 3].map(n => i * 4 + n));
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(places, 2));
  geometry.setAttribute('matt', new THREE.Float32BufferAttribute(matt, 1));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Driver display';
  parent.add(mesh);
  const screen = painted();
  screen.watch(later(mesh));
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  function text(
    value: string | number, x: number, y: number, px: number, color = '#e9ece8',
    width = 380, align: CanvasTextAlign = 'left', weight = 500,
  ) {
    c.font = weight + ' ' + px + 'px "Helvetica Neue", Roboto, Arial, sans-serif';
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(String(value), x, y, width);
  }
  function ring(x: number, y: number, r: number, a: number, b: number, width: number, color: string) {
    c.beginPath();
    c.arc(x, y, r, a, b);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  let previous: string | undefined;
  return {
    c, rect, text, ring,
    /** Draw only when something in `key` has changed. The sensor beside the screens dims them with the street. */
    show(key: string, night: number, draw: () => void) {
      material.color.setScalar(DAY - (DAY - LEAST) * night);
      if (key === previous) return;
      previous = key;
      screen.change(() => {
        draw();
        map.needsUpdate = true;
      });
    },
    copy: () => screen.watch(later(mesh.clone())),
    dispose() {
      map.dispose();
      material.dispose();
    },
  };
}
export type Pen = Pick<ReturnType<typeof screens>, 'c' | 'rect' | 'text' | 'ring'>;
