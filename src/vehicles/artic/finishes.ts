import { HIDE } from '../saloon/fabric.js';
import { initialLevel } from '../../render/levels.js';
import {asset} from '../../core/city-url.js'
import * as THREE from 'three';
import { finite, record as isRecord } from '../../core/rc.js';
import type { Palette } from './livery.js';
import { aglow, glowing, tramMaterials } from './shader.js';
import { modelled } from '../../render/models.js';
import { headlit } from '../../render/overcast.js';
import { ownNumber } from '../../render/gpu/nodes.js';
import { mirror, roomOf, type Behind } from '../saloon/glass.js';
import { lampCover } from '../saloon/beams.js';
import { places } from './seat.js';
import { LAMPS_SHINE, lampSign } from './matrix.js';
import { dress, painted } from '../../render/dress.js';
import { abs, fract, positionGeometry, select } from 'three/tsl';
import { dusty } from '../saloon/lived.js';
import { coverAt } from '../saloon/sunlight.js';

const saloonBehind: Behind = {
  seat: 0xe29b38, wall: 0xd4dcdd, heights: [1.62, 1.17, 2.37, 2.55],
  fittings: { glass: 1.15, ceiling: 2.66, driver: 2.87, strip: [0.565, 0.063, 2.2], rail: [0.412, 2.383, 1.66], light: 0xfff0d2 },
  row: [places[0][0], places[1][0], HIDE],
};
/** The same with the slim lamps of the Artic on Ultra, which are weaker in the panes at night. */
export const slimLamps: Behind = { ...saloonBehind, fittings: { ...saloonBehind.fittings, strip: [WHITE[0], WHITE[1], 2.2], light: 0xa89c86 } };

// Shared by all trams, like every shader of theirs. The step of the graphics is not known yet when this file loads.
const ceilingLamp = positionGeometry.y.greaterThan(2.5), cover = follows() ? lampCover(mirror.strip).mul(dusty(abs(fract(positionGeometry.z.div(mirror.strip.z)).sub(0.5)).oneMinus().sub(0.5).mul(mirror.strip.z))) : lampCover(mirror.strip);
const lampColour = painted.mul(select(ceilingLamp, cover.mul(coverAt(positionGeometry.z, mirror.strip.z)), 1));
/** To eyes in the street at dusk the lamps dazzle like the saloon around them. */
const dazzling = painted.mul(select(ceilingLamp, cover.mul(aglow.mul(1.6)).mul(coverAt(positionGeometry.z, mirror.strip.z)), aglow.mul(0.15).add(0.85)));

import { prints, type StopName } from './prints.js';
import { WHITE, chartLight, follows } from '../saloon/daylit.js';
export type Materials = ReturnType<typeof finishes>['materials'];
const own = (get: (material: { coat: { daylight: { value: number } } }) => number) => ownNumber(get);
export type AtlasRegion = readonly [u0: number, v0: number, u1: number, v1: number];

// Only load a supplied original. Neither the mark nor the identity guide is
// part of the repository. No replacement glyphs are drawn in an unbranded build.
let operator: { width: number; height: number; outline: Path2D } | null = null;
export async function loadOperatorMark(url = asset('vehicle-mark.json')) {
  const request = await fetch(url);
  if (!request.ok) return false;
  const record: unknown = await request.json();
  if (record === null) return false;
  if (!isRecord(record)) throw Error('Invalid vehicle decal');
  const { width, height, path } = record;
  if (!finite(width) || width <= 0 || !finite(height) || height <= 0 ||
      typeof path !== 'string' || !path.trim())
    throw Error('Invalid vehicle decal');
  if (Math.abs(width / height - 2.6834) > 0.002) throw Error('Invalid vehicle decal proportions');
  operator = { width, height, outline: new Path2D(path) };
  return true;
}

// The same generated atlas supplies destination blinds, fleet markings, and cab instruments.
export function finishes(
  line: string, destination: string, fleetNumber: number, low: boolean, palette: Pick<Palette, 'mark'> & { lamps?: boolean },
  stableGlazing = false, behind = saloonBehind,
) {
  const canvas = document.createElement('canvas');
  // A sign of lamps is dark between them, so its material shines more, and other prints are darker by as much.
  const lamplit = !!palette.lamps && !low;
  const tone = (colour: string) => lamplit ? new THREE.Color(colour).multiplyScalar(1 / LAMPS_SHINE).getStyle() : colour;
  // A phone shows a metre of a sign on 550 pixels only when it is less than two metres away.
  const half = low || initialLevel.compact;
  canvas.width = half ? 512 : 1024;
  canvas.height = half ? 256 : 512;
  const context = canvas.getContext('2d');
  if (!context) throw Error('Cannot draw tram markings without a 2D context');
  const c = context;
  if (half) c.scale(0.5, 0.5);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const text = (s: string | number, x: number, y: number, px: number, w: number, color = 'white') => {
    c.fillStyle = color;
    c.font = 'bold ' + px + 'px Arial, sans-serif';
    c.fillText(String(s), x, y, w);
  };
  const ink = tone('#133048');
  text(fleetNumber, 172, 270, 142, 320, ink);
  // The ink is a true area mask. Minified mips preserve fractional coverage,
  // even where a loop or the thin HRT strokes occupy less than one pixel.
  if (operator) {
    c.save();
    const scale = 460 / operator.width;
    c.translate(712 - 230, 279 - (operator.height * scale) / 2);
    c.scale(scale, scale);
    c.fillStyle = 'white';
    c.fill(operator.outline);
    c.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  let ahead = '', shown = [line, destination] as const;
  /** The display in the saloon: the line, and on Ultra the next stop below it in larger letters. */
  function display() {
    const [line, destination] = shown, next = follows() ? ahead : '';
    c.fillStyle = tone('#0c2437');
    c.fillRect(0, 384, 1024, 128);
    if (!next) text(line + '   ' + destination, 512, 447, 94, 966, tone('#e1fbff'));
    else {
      text(line + '   ' + destination, 512, 412, 42, 966, tone('#9fc4d0'));
      text(next, 512, 471, 70, 966, tone('#f4fdff'));
    }
    map.needsUpdate = true;
  }
  /** Announce the next stop on the display. */
  function setNext(stop = '') {
    if (!follows() || low || stop === ahead) return;
    ahead = stop;
    display();
  }
  function setService(line: string, destination: string) {
    shown = [line, destination];
    c.fillStyle = '#080e14';
    c.fillRect(0, 0, 1024, 176);
    if (!lamplit) {
      text(line, 133, 91, 157, 225, '#fff5d9');
      text(destination, 633, 92, 124, 740, '#fff8e6');
      c.fillStyle = '#070c12';
      for (let x = 0; x < 1024; x += 6) c.fillRect(x, 0, 1, 176);
      for (let y = 0; y < 176; y += 6) c.fillRect(0, y, 1024, 1);
    } else lampSign(c, line, destination);
    display();
  }
  setService(line, destination);
  const opts = { side: THREE.DoubleSide, vertexColors: true } satisfies THREE.MaterialParameters;
  const basic = (options: THREE.MeshBasicMaterialParameters = {}) =>
    new THREE.MeshBasicMaterial({ ...opts, toneMapped: false, ...options });
  const daylight = { value: 1 },
    outdoors = { value: 1 },
    drag = { value: 0 };
  const room = roomOf(behind, fleetNumber);
  const { paint, glass } = tramMaterials(map, new THREE.Color(palette.mark), daylight, stableGlazing, room, outdoors, drag);
  const lamps: THREE.MeshBasicMaterial = Object.assign(basic(), { room, coat: { daylight, outdoors } });
  dress(lamps, { colorNode: modelled() ? dazzling : lampColour });
  const chart: THREE.MeshBasicMaterial = Object.assign(new THREE.MeshBasicMaterial(opts), { room, coat: { daylight, outdoors } });
  if (follows()) dress(chart, { colorNode: painted.mul(chartLight(own(({ coat }) => coat.daylight.value))).mul(aglow) });
  /** Hang up the map of this line. */
  const setStops = (line: string, stops: readonly StopName[]) => { if (follows()) chart.map = prints(line, stops); };
  setStops(line, []);
  const materials = {
    chart,
    paint,
    glass,
    print: basic({ map, alphaTest: 0.36 }),
    glow: lamps,
    head: basic(),
    tail: basic(),
  };
  if (lamplit) materials.print.color.setScalar(LAMPS_SHINE);
  if (low) materials.glass = paint;
  function setLamps(reverse: boolean, night: number) {
    const lit = THREE.MathUtils.smoothstep(headlit(night), 0.04, 0.45);
    const { head, tail } = materials;
    // A model has a small light in a bowl, and dazzles as much as the large disc.
    (reverse ? tail : head).color.setHex(0xfff9ed).multiplyScalar(1 + (lamplit ? 30 : 15) * lit);
    (reverse ? head : tail).color.setHex(0xff2436).multiplyScalar(1 + 4 * lit);
  }
  /** Whether somebody sees the saloon from the street, where it is the brightest thing at dusk. A rider's eyes are used to its light.
   * `outside` is 1 for the street and 0 in the saloon. Returns how much brighter it is, for the people who sit in it. */
  const look = (eye?: unknown, outside = 1) => {
    outdoors.value = eye ? outside : 0;
    return modelled() ? glowing({ daylight, outdoors }) : 1;
  };
  /** Rain runs down straight on a tram that stands, and slants back on one that rides. */
  const ride = (speed: number, reverse: boolean) => { drag.value = Math.min(1, Math.max(0, speed) / 16) * (reverse ? -1 : 1); };
  return { materials, daylight, ride, map, setService, setNext, setLamps, setStops, look };
}
export const sign: AtlasRegion = [0, 0.658, 1, 1],
  fleet: AtlasRegion = [0.01, 0.31, 0.33, 0.64],
  inside: AtlasRegion = [0, 0, 1, 0.25];
