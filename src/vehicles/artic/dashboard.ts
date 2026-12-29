import * as THREE from 'three';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { abs, float, Fn, materialColor, max, modelViewMatrix, positionViewDirection, smoothstep, uv, vec2, vec3, vec4 } from 'three/tsl';
import type { VehicleState } from './index.js';
import { desk } from './cab.js';
import { initialLevel } from '../../render/levels.js';
import { tones, windowSun } from '../../render/rainlight/shaders.js';
import { painted } from '../seen.js';

// Reflect the side windows in the protective glass, in the tilted screen's
// own frame. Keep the recessed edge dark where it sits beneath the bezel.
const cover = Fn(() => {
  const panel = (materialColor as unknown as Node<'vec4'>).rgb;
  const eye = vec4(positionViewDirection, 0).mul(modelViewMatrix).xyz.toVar();
  const face = abs(uv().mul(vec2(3, 1)).fract().sub(.5));
  const edge = smoothstep(.417, .5, max(face.x, face.y));
  const across = abs(eye.x.add(eye.y.mul(.26))).toVar();
  const window = smoothstep(.22, .39, across).mul(smoothstep(.44, .47, across).oneMinus().add(smoothstep(.49, .53, across)));
  const sky = smoothstep(-.4, .26, eye.y).mul(window);
  const light = vec3(.08, .125, .17).mul(sky).add(vec3(.008, .015, .023).mul(window));
  // The screens keep their own brightness, so the sky of a clear day may not outshine them.
  const above = tones.skyMid.div(max(1, tones.skyMid.b.mul(2.2)));
  return panel.add(light.add(.059).mul(float(1).sub(panel)).mul(above).mul(windowSun.add(1))).mul(edge.mul(-.55).add(1));
})();

export function dashboard(parent: THREE.Group, tip: number, line: string, destination: string, fleetNumber: number) {
  const panel = document.createElement('canvas');
  panel.width = 1200;
  panel.height = 224;
  const context = panel.getContext('2d');
  if (!context) throw Error('Cannot draw tram instruments without a 2D context');
  const c = context;
  const map = new THREE.CanvasTexture(panel);
  map.colorSpace = THREE.SRGBColorSpace;
  // Keep the CanvasTexture mip chain for the oblique wing displays.
  map.anisotropy = 4;
  const material = initialLevel.compact
    ? new THREE.MeshBasicMaterial({ map, toneMapped: false })
    : new MeshBasicNodeMaterial({ map, toneMapped: false });
  if (material instanceof MeshBasicNodeMaterial) material.colorNode = cover;
  // Leave physical gaps between LCDs without extra draw calls.
  const geometry = new THREE.BufferGeometry(),
    vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * desk.step,
      j = i * 4;
    for (const y of [-1, 1])
      for (const side of [-1, 1]) {
        vertices.push(x + side * 0.15, y * 0.084, 0);
        uv.push((i + (side + 1) / 2) / 3, (y + 1) / 2);
      }
    indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Driver display';
  mesh.position.set(0, desk.height, tip + desk.depth);
  mesh.rotation.x = -desk.angle;
  parent.add(mesh);
  const screen = painted();
  screen.watch(mesh);
  const white = '#f3f8fa',
    aqua = '#6ae6c1',
    muted = '#abbdc8',
    amber = '#ffc05c',
    ink = '#101a22';
  const rect = (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  function text(
    value: string | number, x: number, y: number, px: number, color = white,
    width = 380, align: CanvasTextAlign = 'left', mono = false,
  ) {
    c.font = 'bold ' + px + 'px ' + (mono ? 'Menlo, monospace' : 'Arial, sans-serif');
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
  const shade = c.createLinearGradient(0, 0, 0, 224);
  shade.addColorStop(0, '#243646');
  shade.addColorStop(1, '#0b1118');
  let previous: string | undefined;
  function refresh(speed: number, open: number, reverse: boolean, state: VehicleState) {
    const { clock, limit, nextStop, distance, traction = 0, brake = 0, doorSide = 1, night = 0 } = state;
    const kph = Math.round(Math.abs(speed) * 3.6);
    const effort = Math.round(20 * (brake > 0 ? -brake : traction));
    const gap = Math.ceil(open * 6);
    const metres = distance !== undefined && Number.isFinite(distance) ? Math.max(0, Math.round(distance)) : null;
    const minute = clock !== undefined && Number.isFinite(clock) ? Math.floor(clock / 60) % 1440 : null;
    material.color.setScalar(1 - 0.64 * night);
    const key = [state.line, state.destination, kph, effort, gap, open === 1, reverse, doorSide, minute, limit, nextStop, metres].join('|');
    if (key === previous) return;
    previous = key;
    screen.change(() => {
      rect(0, 0, 1200, 224, shade);
      rect(0, 0, 400, 62, '#305773');
      rect(0, 0, 82, 62, '#d7e8f0');
      text(state.line ?? line, 41, 49, 49, ink, 76, 'center');
      text(state.destination ?? destination, 96, 46, 41, white, 290);
      text('SEURAAVA PYSÄKKI', 14, 98, 25, muted);
      text(nextStop || '—', 14, 151, 47, white, 372);
      rect(14, 167, 372, 2, '#597281');
      const pad = (n: number) => String(n).padStart(2, '0');
      text(
        minute === null ? '--:--' : pad(Math.floor(minute / 60)) + ':' + pad(minute % 60),
        14,
        211,
        41,
        aqua,
        180,
        'left',
        true,
      );
      if (metres !== null) text(metres + ' m', 385, 211, 39, white, 190, 'right', true);

      const start = Math.PI * 0.93,
        span = Math.PI * 1.14;
      const angle = (n: number) => start + span * Math.min(n / 80, 1);
      const over = limit !== undefined && limit > 0 && kph > limit;
      ring(552, 151, 126, start, start + span, 12, '#526776');
      if (kph) ring(552, 151, 126, start, angle(kph), 12, over ? amber : aqua);
      for (let n = 0; n <= 80; n += 5) {
        const a = angle(n);
        ring(552, 151, 116, a - 0.009, a + 0.009, n % 20 ? 7 : 15, white);
      }
      for (const n of [0, 20, 40, 60, 80]) {
        const a = angle(n);
        text(n, 552 + 96 * Math.cos(a), 158 + 96 * Math.sin(a), 20, muted, 28, 'center');
      }
      text(kph, 552, 159, 101, over ? amber : white, 172, 'center', true);
      text('km/h', 552, 201, 32, muted, 110, 'center');
      if (limit !== undefined && limit > 0) {
        ring(744, 55, 39, 0, 2 * Math.PI, 9, '#fe6252');
        c.fillStyle = white;
        c.fill();
        text(Math.round(limit), 744, 70, 43, ink, 65, 'center');
      }
      text(reverse ? 'TAAKSE' : 'ETEEN', 743, 195, 26, aqua, 96, 'center');
      text(
        effort < 0 ? 'JARRU' : effort > 0 ? 'VETO' : 'VAPAA',
        745,
        136,
        23,
        effort < 0 ? amber : muted,
        95,
        'center',
      );
      rect(697, 146, 94, 10, '#465964');
      rect(697, 146, (94 * Math.abs(effort)) / 20, 10, effort < 0 ? amber : aqua);

      rect(800, 0, 400, 48, '#354959');
      text('OVET', 815, 35, 30);
      text('VAUNU  ' + fleetNumber, 1184, 35, 27, muted, 236, 'right');
      const active = gap ? amber : aqua;
      for (let i = 0; i < 5; i++) {
        const x = 845 + i * 77;
        rect(x - 32, 68, 64, 76, '#526372');
        rect(x - 29, 71, 58, 70, ink);
        for (const s of [-1, 1]) {
          const left = x + s * (12 + gap * 1.5) - 10;
          rect(left, 77, 20, 58, active);
          rect(left + 4, 84, 12, 25, ink);
        }
      }
      text(
        gap ? (doorSide === 1 ? 'OIKEA' : 'VASEN') + '  ·  ' + (open === 1 ? 'AUKI' : 'LIIKE') : 'OVET KIINNI',
        1000,
        201,
        40,
        active,
        368,
        'center',
      );
      map.needsUpdate = true;
    });
  }
  return {
    copy: () => screen.watch(mesh.clone()),
    refresh,
    dispose() {
      map.dispose();
      material.dispose();
    },
  };
}
