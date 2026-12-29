import * as THREE from 'three';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { Fn, fwidth, length, materialColor, mix, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import type { VehicleState } from './index.js';
import { panel } from './console.js';
import { initialLevel } from '../../render/levels.js';
import { openSky } from '../../render/gpu/lit.js';
import { tones, windowSun } from '../../render/rainlight/shaders.js';
import { painted } from '../seen.js';

/** The picture of all three screens, before it is made finer for a near eye. */
const WIDE = 1200, HIGH = 192, FINE = initialLevel.compact ? 1 : 1.5;
// Black glass is never quite black: the panel leaks a little, and its matt face spreads the light of the sky.
// Close up, each point of the picture shows its three colours.
const cover = Fn(() => {
  const shown = (materialColor as unknown as Node<'vec4'>).rgb;
  const at = uv().mul(vec2(WIDE, HIGH)), near = smoothstep(.16, .42, length(fwidth(at))).oneMinus();
  const stripe = at.x.fract().mul(3).floor();
  const colours = vec3(stripe.equal(0).select(1.7, .65), stripe.equal(1).select(1.7, .65), stripe.equal(2).select(1.7, .65)).mul(at.y.fract().sub(.5).abs().mul(-.9).add(1.22));
  const haze = tones.skyMid.mul(uv().y.mul(.012).add(.007)).mul(windowSun.add(.6)).mul(openSky);
  return shown.mul(mix(vec3(1), colours, near)).add(haze).add(vec3(.0025, .003, .0036));
})();

export function dashboard(parent: THREE.Group, tip: number, line: string, destination: string, fleetNumber: number) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDE * FINE;
  canvas.height = HIGH * FINE;
  const context = canvas.getContext('2d');
  if (!context) throw Error('Cannot draw tram instruments without a 2D context');
  const c = context;
  c.scale(FINE, FINE);
  const map = new THREE.CanvasTexture(canvas);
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
    const x = (i - 1) * panel.step,
      j = i * 4;
    for (const y of [-1, 1])
      for (const side of [-1, 1]) {
        vertices.push(x + (side * panel.w) / 2, (y * panel.h) / 2, 0);
        uv.push((i + (side + 1) / 2) / 3, (y + 1) / 2);
      }
    indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Driver display';
  mesh.position.set(0, panel.y, tip + panel.z);
  mesh.rotation.x = -panel.lean;
  parent.add(mesh);
  const screen = painted();
  screen.watch(mesh);
  const white = '#e9ece8',
    grey = '#8b9391',
    green = '#6fd08c',
    amber = '#f0a62e',
    ink = '#08090a';
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  function text(
    value: string | number, x: number, y: number, px: number, color = white,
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
  function refresh(speed: number, open: number, reverse: boolean, state: VehicleState) {
    const { clock, limit, nextStop, distance, traction = 0, brake = 0, doorSide = 1, night = 0 } = state;
    const kph = Math.round(Math.abs(speed) * 3.6);
    const effort = Math.round(20 * (brake > 0 ? -brake : traction));
    const gap = Math.ceil(open * 6);
    const metres = distance !== undefined && Number.isFinite(distance) ? Math.max(0, Math.round(distance)) : null;
    const minute = clock !== undefined && Number.isFinite(clock) ? Math.floor(clock / 60) % 1440 : null;
    // The sensor beside the screens dims them with the street.
    material.color.setScalar(1 - 0.72 * night);
    const key = [state.line, state.destination, kph, effort, gap, open === 1, reverse, doorSide, minute, limit, nextStop, metres].join('|');
    if (key === previous) return;
    previous = key;
    screen.change(() => {
      rect(0, 0, WIDE, HIGH, ink);
      // Service: where the tram goes and where it stops next.
      rect(10, 10, 72, 44, white);
      text(state.line ?? line, 46, 47, 41, ink, 66, 'center', 700);
      text(state.destination ?? destination, 96, 45, 36, white, 290);
      rect(10, 64, 380, 1.5, '#3c4342');
      text('SEURAAVA PYSÄKKI', 11, 86, 17, grey);
      text(nextStop || '—', 10, 130, 45, white, 378, 'left', 600);
      rect(10, 146, 380, 1.5, '#3c4342');
      const pad = (n: number) => String(n).padStart(2, '0');
      text(minute === null ? '--:--' : pad(Math.floor(minute / 60)) + ':' + pad(minute % 60), 10, 183, 34, white, 180);
      if (metres !== null) text(metres + ' m', 390, 183, 34, white, 190, 'right');

      // Speed, on a dial that a glance can read, with the limit marked on its rim.
      const x = 540, y = 112;
      const angle = (n: number) => Math.PI * (0.86 + (1.28 * Math.min(n, 80)) / 80);
      const over = limit !== undefined && limit > 0 && kph > limit;
      ring(x, y, 96, angle(0), angle(80), 3, '#4d5553');
      if (kph) ring(x, y, 89, angle(0), angle(kph), 11, over ? amber : white);
      for (let n = 0; n <= 80; n += 10) {
        const a = angle(n);
        ring(x, y, n % 20 ? 91 : 88, a - 0.012, a + 0.012, n % 20 ? 10 : 16, white);
        if (n % 20 === 0) text(n, x + 69 * Math.cos(a), y + 6 + 69 * Math.sin(a), 16, grey, 28, 'center');
      }
      if (limit !== undefined && limit > 0) ring(x, y, 100, angle(limit) - 0.03, angle(limit) + 0.03, 10, '#e0483a');
      text(kph, x, y + 29, 78, over ? amber : white, 120, 'center', 600);
      text('km/h', x, y + 56, 20, grey, 90, 'center');
      if (limit !== undefined && limit > 0) {
        ring(726, 50, 34, 0, 2 * Math.PI, 8, '#e0483a');
        c.fillStyle = white;
        c.fill();
        text(Math.round(limit), 726, 64, 38, ink, 54, 'center', 700);
      }
      text(effort < 0 ? 'JARRU' : effort > 0 ? 'VETO' : 'VAPAA', 726, 117, 21, effort < 0 ? amber : grey, 110, 'center');
      rect(676, 126, 100, 10, '#2a2f2e');
      rect(726, 126, 50 * (effort / 20), 10, effort < 0 ? amber : white);
      rect(725, 122, 2, 18, grey);
      text(reverse ? 'TAAKSE' : 'ETEEN', 726, 176, 25, white, 120, 'center', 600);

      // Doors, on the tram seen from above.
      text('OVET', 812, 37, 25, grey);
      text('VAUNU  ' + fleetNumber, 1188, 37, 25, grey, 236, 'right');
      const active = gap ? amber : green;
      c.beginPath();
      c.moveTo(812, 98);
      c.bezierCurveTo(812, 70, 822, 64, 838, 64);
      c.lineTo(1162, 64);
      c.bezierCurveTo(1178, 64, 1188, 70, 1188, 98);
      c.bezierCurveTo(1188, 126, 1178, 132, 1162, 132);
      c.lineTo(838, 132);
      c.bezierCurveTo(822, 132, 812, 126, 812, 98);
      c.strokeStyle = grey;
      c.lineWidth = 2;
      c.stroke();
      for (const joint of [890, 965, 1035, 1110]) rect(joint - 1, 64, 2, 68, '#4d5553');
      for (let i = 0; i < 5; i++) {
        const middle = 860 + i * 70;
        for (const side of [-1, 1]) {
          const own = !gap || side === doorSide;
          for (const leaf of [-1, 1])
            rect(middle + leaf * (8 + (own ? gap * 1.6 : 0)) - 7, side < 0 ? 59 : 127, 14, 10, own ? active : grey);
        }
      }
      text(
        gap ? (doorSide === 1 ? 'OIKEA' : 'VASEN') + '  ·  ' + (open === 1 ? 'AUKI' : 'LIIKE') : 'OVET KIINNI',
        1000, 176, 34, active, 368, 'center', 600,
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
