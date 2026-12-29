import * as THREE from 'three';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { Fn, fwidth, length, materialColor, mix, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import type { Panel } from './console.js';
import { initialLevel } from '../../render/levels.js';
import { openSky } from '../../render/gpu/lit.js';
import { tones, windowSun } from '../../render/rainlight/shaders.js';
import { painted } from '../seen.js';

/** The picture of all three screens, before it is made finer for a near eye. */
export const WIDE = 1200, HIGH = 192;
const FINE = initialLevel.compact ? 1 : 1.5;
// Black glass is never quite black: the panel leaks a little, and its matt face spreads the light of the sky.
const haze = tones.skyMid.mul(uv().y.mul(.012).add(.007)).mul(windowSun.add(.6)).mul(openSky).add(vec3(.0025, .003, .0036));
const shown = (materialColor as unknown as Node<'vec4'>).rgb;
const paper = Fn(() => shown.add(haze))();
// Close up, each point of the picture shows its three colours.
const crystal = Fn(() => {
  const at = uv().mul(vec2(WIDE, HIGH)), near = smoothstep(.16, .42, length(fwidth(at))).oneMinus();
  const stripe = at.x.fract().mul(3).floor();
  const colours = vec3(stripe.equal(0).select(1.7, .65), stripe.equal(1).select(1.7, .65), stripe.equal(2).select(1.7, .65)).mul(at.y.fract().sub(.5).abs().mul(-.9).add(1.22));
  return shown.mul(mix(vec3(1), colours, near)).add(haze);
})();

/** Three panels in one drawing: screens, or the faces of dials. */
export function screens(parent: THREE.Object3D, tip: THREE.Vector3Tuple, { y, z, lean, w, h, step }: Panel, dials = false) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDE * FINE;
  canvas.height = HIGH * FINE;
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
  if (material instanceof MeshBasicNodeMaterial) material.colorNode = dials ? paper : crystal;
  // Leave physical gaps between the panels without extra draw calls.
  const geometry = new THREE.BufferGeometry(), vertices: number[] = [], places: number[] = [], indices: number[] = [];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * step, j = i * 4;
    for (const v of [-1, 1])
      for (const side of [-1, 1]) {
        vertices.push(x + (side * w) / 2, (v * h) / 2, 0);
        places.push((i + (side + 1) / 2) / 3, (v + 1) / 2);
      }
    indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(places, 2));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Driver display';
  // The pane lies on the board, under the rim of its frame.
  mesh.position.set(tip[0], tip[1] + y + 0.003 * Math.sin(lean), tip[2] + z + 0.003 * Math.cos(lean));
  mesh.rotation.x = -lean;
  parent.add(mesh);
  const screen = painted();
  screen.watch(mesh);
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
      material.color.setScalar(1 - 0.72 * night);
      if (key === previous) return;
      previous = key;
      screen.change(() => {
        draw();
        map.needsUpdate = true;
      });
    },
    copy: () => screen.watch(mesh.clone()),
    dispose() {
      map.dispose();
      material.dispose();
    },
  };
}
