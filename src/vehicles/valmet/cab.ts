import { footwell, panels } from '../desk/footwell.js';
import type { Materials } from './panels.js';
import { controller, legends } from './kahva.js';
import * as T from 'three';
import { initialLevel } from '../../render/levels.js';
import { realCab } from './bench.js';
import { faces } from './faces.js';
import { dark, seal, lining } from './panels.js';
import { batch, type Batch } from '../artic/geometry.js';
import { bank, dials, fascia, lamps, onBoard, tip, valmetCab } from './console.js';

type Desk = ReturnType<typeof controller>;
type DisplayState = Omit<Parameters<Desk['read']>[0], 'doorSide'> & {
  doors: number;
  clock?: number;
  night?: number;
  nextStop?: string;
};

/** Pools of light on the metal below the dials. Only their strength changes. */
function dialLight(group: T.Group, materials: Materials, x: number, pools: readonly (readonly [at: number, strength: number])[]) {
  const spill = new T.PlaneGeometry(.62, .15, 16, 5).rotateX(-Math.PI / 2);
  const position = spill.attributes.position, colours = [];
  for (let i = 0; i < position.count; i++) {
    const across = position.getX(i), depth = (position.getZ(i) + .075) / .15;
    const glow = (at: number) => Math.exp(-(((across - at) / .1) ** 2 + depth ** 2 * 3)) * (1 - depth);
    const intensity = pools.reduce((sum, [at, strength]) => sum + strength * glow(at), 0);
    colours.push(.165 * intensity, .064 * intensity, .014 * intensity);
  }
  spill.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  materials.spill = new T.MeshBasicMaterial({ vertexColors: true, transparent: true,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
  const reflection = new T.Mesh(spill, materials.spill);
  reflection.name = 'Valmet dial light';
  reflection.position.set(x, 1.6405, tip + .588);
  group.add(reflection);
  return reflection;
}

/** The desk of High and Ultra, with instruments of its own. */
function real(group: T.Group, materials: Materials, riders?: T.Texture): ReturnType<typeof cab> {
  const shape = realCab(riders);
  group.add(shape);
  const { material, draw } = faces(group);
  materials.instruments = material;
  const glow = dialLight(group, materials, 0, [[-.205, .6], [-.075, 1], [.05, .6]]);
  const desk = controller(shape, group);
  return {
    desk,
    draw(state) {
      const { effort, reverse, locked, wiping } = desk.read(state);
      const light = Math.round(32 * T.MathUtils.smoothstep(state.night ?? 0, 0, .48)) / 32;
      glow.visible = light > 0;
      glow.material.opacity = light;
      draw({
        effort, locked, wiping, reverse: !!reverse, open: state.doors > 0, emergency: !!state.emergency, automatic: state.wipers === undefined,
        speed: Math.round(Math.abs(state.speed ?? 0) * 18) / 5, clock: Math.floor((state.clock ?? 0) / 60), stop: state.nextStop ?? 'HELSINKI',
        light,
      });
      return wiping;
    },
  };
}

export function cab(b: Batch, group: T.Group, materials: Materials, number: number, riders?: T.Texture): {
  desk: Desk;
  draw(state: DisplayState): boolean;
} {
  b.surface(3);
  footwell(panels(b.strip, 'paint'), 0, .91, -4.377, .69, .69);
  b.box(lining, -0.246, 1.439, -3.253, 1.677, 1.058, 0.061);
  b.box(0x859e9f, -0.246, 2.44975, -3.253, 1.677, 0.9635, 0.026, 'glass');
  for (const x of [-1.047, 0.17, 0.578]) b.box(dark, x, 2.429, -3.253, 0.041, 1.019, 0.044);
  b.box(seal, -0.249, 2.951, -3.253, 1.686, 0.066, 0.073);
  b.surface(0);
  if (initialLevel.detail === 2) return real(group, materials, riders);
  const shape = valmetCab();
  group.add(shape);
  const reflection = dialLight(group, materials, fascia.x, [[-.213, .78], [-.039, 1], [.16, .42]]);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 400;
  const context = canvas.getContext('2d');
  if (!context) throw Error('Cannot draw Valmet instruments without a 2D context');
  const c = context;
  const map = new T.CanvasTexture(canvas);
  // Only the driver sees this atlas. Sample the engraved lines directly.
  map.minFilter = T.LinearFilter;
  map.generateMipmaps = false;
  map.colorSpace = T.SRGBColorSpace;
  materials.instruments = new T.MeshBasicMaterial({ map, toneMapped: false });
  const board = batch(group, { ...materials, print: materials.instruments });
  const desk = controller(shape, group);
  const on = (x: number, y: number, up: number): T.Vector3Tuple => {
    const [u, v, z] = onBoard(x, y, up);
    return [u, v, tip + z];
  };
  board.strip(0xffffff, [on(0, 320, .0008), on(1024, 320, .0008)], [on(0, 0, .0008), on(1024, 0, .0008)], 'print', [0, .2, 1, 1]);
  for (const [x, y] of lamps)
    board.strip(0xffffff, [on(x + 7, y + 66, .0072), on(x + 121, y + 66, .0072)], [on(x + 7, y + 7, .0072), on(x + 121, y + 7, .0072)], 'print',
      [(x + 7) / 1024, 1 - (y + 66) / 400, (x + 121) / 1024, 1 - (y + 7) / 400]);
  // The names above the keys.
  const plate = (x: number, y: number): T.Vector3Tuple =>
    [bank.x + x, bank.y + y * Math.cos(bank.lean) + .0008, tip + bank.z - y * Math.sin(bank.lean) + .0008];
  board.strip(0xffffff, [plate(-.215, .033), plate(.215, .033)], [plate(-.215, .075), plate(.215, .075)], 'print', [0, 0, 1, .2]);
  board.finish();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const label = (text: string | number, x: number, y: number, px: number, color = '#eee6c5', max = 370) => {
    c.font = 'bold ' + px + 'px Arial, sans-serif';
    c.fillStyle = color;
    c.fillText(String(text), x, y, max);
  };
  // A change of speed moves the needles without repainting eighty illuminated divisions.
  const scales = document.createElement('canvas');
  scales.width = 606;
  scales.height = 320;
  const scaleContext = scales.getContext('2d');
  if (!scaleContext) throw Error('Cannot draw Valmet scales without a 2D context');
  const backing = scaleContext;
  let last = '', lastLight = -1;
  legends(c, label);
  function draw(state: DisplayState) {
    const { effort, reverse, locked, wiping } = desk.read(state);
    const speed = Math.round(Math.abs(state.speed ?? 0) * 18) / 5,
      open = state.doors > 0,
      clock = Math.floor((state.clock ?? 0) / 60),
      stop = state.nextStop ?? 'HELSINKI';
    const percent = Math.round(effort * 100);
    const light = Math.round(32 * T.MathUtils.smoothstep(state.night ?? 0, 0, .48)) / 32;
    const key = [light, speed, open, clock, stop, reverse, locked, percent, wiping, state.wipers, state.emergency].join('/');
    if (last === key) return wiping;
    last = key;
    reflection.visible = light > 0;
    reflection.material.opacity = light;
    // The lip over the instruments shades the upper half of the fascia.
    const panel = c.createLinearGradient(0, 0, 0, 320);
    panel?.addColorStop(0, '#0f1716');
    panel?.addColorStop(0.65, '#2b3835');
    panel?.addColorStop(1, '#1b2422');
    c.fillStyle = panel;
    c.fillRect(0, 0, 1024, 320);
    // Keep changing light in the existing atlas, including its falloff on the casing.
    const pool = (x: number, y: number, radius: number, colour: string, strength: number) => {
      if (!light) return;
      const glow = c.createRadialGradient(x, y, 0, x, y, radius);
      glow?.addColorStop(0, colour);
      glow?.addColorStop(1, colour + '00');
      c.globalAlpha = strength * light;
      c.fillStyle = glow;
      c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
      c.globalAlpha = 1;
    };
    c.save();
    c.beginPath();
    c.rect(0, 0, 1024, 320);
    c.clip();
    pool(812, 42, 211, '#ff9434', .75);
    pool(419, -13, 118, '#de7626', .42);
    pool(136, -12, 118, '#de7626', .36);
    const dial = (x: number, y: number, r: number, value: number, unit: string, limit: number, min = 0) => {
      const point = (v: number, k: number): [number, number] => [
        x + Math.sin(((v - min) / (limit - min) - 0.5) * 4.66) * r * k,
        y - Math.cos(((v - min) / (limit - min) - 0.5) * 4.66) * r * k * 0.875,
      ];
      const bezel = c.createLinearGradient(x - r, y - r, x + r, y + r);
      bezel?.addColorStop(0, '#4d5453');
      bezel?.addColorStop(0.22, '#e1decb');
      bezel?.addColorStop(0.47, '#5a625b');
      bezel?.addColorStop(0.76, '#171b18');
      bezel?.addColorStop(1, '#b3ad93');
      const left = x - r;
      if (light !== lastLight) {
        for (const [k, col] of [
          [1, bezel],
          [0.94, '#070a09'],
          [0.89, '#151c19'],
        ] satisfies [number, string | CanvasGradient][]) {
          c.fillStyle = col;
          c.beginPath();
          c.ellipse(x, y, r * k, r * k * 0.875, 0, 0, Math.PI * 2);
          c.fill();
        }
        c.save();
        c.beginPath();
        c.ellipse(x, y, r * .93, r * .81, 0, 0, Math.PI * 2);
        c.clip();
        pool(x - r * .51, y + r * .65, r * .86, '#cc5914', .54);
        pool(x + r * .79, y - r * .22, r * .74, '#fa8b23', .42);
        const hood = c.createLinearGradient(x, y - r, x + .19 * r, y);
        hood?.addColorStop(0, '#000000f5');
        hood?.addColorStop(.4, '#030708ad');
        hood?.addColorStop(.68, '#03070800');
        c.fillStyle = hood;
        c.fillRect(x - r, y - r, r * 2, r * 2);
        const ivory = 'rgb(246,' + (237 - 41 * light) + ',' + (209 - 105 * light) + ')';
        c.shadowColor = 'rgba(255,136,30,' + light + ')';
        c.shadowBlur = 9 * light;
        for (let i = 0; i <= 40; i++) {
          c.strokeStyle = ivory;
          c.lineWidth = i % 5 ? 2.5 : 5;
          c.beginPath();
          c.moveTo(...point(min + ((limit - min) * i) / 40, 0.89));
          c.lineTo(...point(min + ((limit - min) * i) / 40, i % 5 ? 0.84 : 0.77));
          c.stroke();
          if (!(i % 5))
            label(
              min + ((limit - min) * i) / 40,
              ...point(min + ((limit - min) * i) / 40, 0.625),
              r * (min < 0 ? 0.174 : 0.2), ivory,
            );
        }
        // At rest the tip passes just left of the unit. Keep the ascenders clear of its shadow.
        label(unit, x, y + .47 * r, r * .17, ivory);
        c.restore();
        backing.drawImage(canvas, left, 0, 2 * r, 320, left, 0, 2 * r, 320);
      } else {
        c.drawImage(scales, left, 0, 2 * r, 320, left, 0, 2 * r, 320);
      }
      c.save();
      // The needle sits above the face, casting a short shadow.
      const [nx, ny] = point(Math.min(value, limit), 0.82);
      c.strokeStyle = '#070a09';
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(x + 5, y + 8);
      c.lineTo(nx + 5, ny + 8);
      c.stroke();
      c.strokeStyle = 'rgb(255,' + (101 + 40 * light) + ',54)';
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(nx, ny);
      c.stroke();
      c.strokeStyle = '#ffde9e';
      c.lineWidth = 1.6;
      c.stroke();
      c.fillStyle = bezel;
      c.beginPath();
      c.arc(x, y, 14, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#2c302e';
      c.beginPath();
      c.arc(x, y, 7, 0, Math.PI * 2);
      c.fill();
      // The windscreen shows in the upper arc of the convex dial cover.
      const lens = c.createLinearGradient(x, y - r, x + r * 0.26, y + r);
      lens?.addColorStop(0, 'rgba(0,0,0,.4)');
      lens?.addColorStop(0.18, 'rgba(159,190,204,.29)');
      lens?.addColorStop(0.44, 'rgba(185,205,209,.13)');
      lens?.addColorStop(0.48, 'rgba(105,134,148,.025)');
      lens?.addColorStop(1, 'rgba(4,8,7,.19)');
      c.globalAlpha = 1 - light * .74;
      c.fillStyle = lens;
      c.beginPath();
      c.ellipse(x, y, r * 0.94, r * 0.82, 0, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.ellipse(x, y, r * .86, r * .74, 0, 3.78, 4.65);
      c.strokeStyle = '#e4f6ff77';
      c.lineWidth = 2;
      c.stroke();
      c.restore();
    };
    dial(...dials[0], speed, 'km/h', 80);
    dial(...dials[1], percent, '−  %  +', 100, -100);
    lastLight = light;
    label('VALMET   ' + number, 141, 287, 27);
    c.fillStyle = '#626c62';
    c.fillRect(616, 12, 397, 123);
    c.fillStyle = '#080e0f';
    c.fillRect(619, 14, 391, 116);
    c.shadowBlur = light * 16;
    c.shadowColor = '#ff7618';
    label(
      String(Math.floor(clock / 60) % 24).padStart(2, '0') + ':' + String(clock % 60).padStart(2, '0'),
      813,
      48,
      55,
      '#ffb95d',
    );
    label(stop, 813, 101, 35, '#f3c477', 370);
    c.shadowBlur = 0;
    const signals: [string, boolean, string][] = [
      [open ? 'OVET' : 'LUKKO', locked, '#ffb247'],
      [reverse ? 'PER' : 'AJO', true, reverse ? '#ff9352' : '#9ce68b'],
      [state.emergency ? 'HÄTÄ' : 'JARRU', effort < 0, '#ff7052'],
      ['VETO', effort > 0, '#b1e989'],
      [state.wipers === undefined ? 'AUTO' : 'PYYHIN', wiping, '#9ccde9'],
      ['VALMIS', !locked && !state.emergency, '#e4dbac'],
    ];
    for (const [i, [name, on, color]] of signals.entries()) {
      const x = 619 + (i % 3) * 132,
        y = 150 + Math.floor(i / 3) * 80;
      c.shadowColor = color;
      c.shadowBlur = on ? 28 * light : 0;
      c.fillStyle = '#0a100f';
      c.fillRect(x, y, 128, 73);
      c.shadowBlur = 0;
      c.fillStyle = on ? color : '#323c38';
      c.fillRect(x + 5, y + 5, 118, 63);
      const cap = c.createLinearGradient(x, y, x, y + 73);
      cap?.addColorStop(0, '#ffffff97');
      cap?.addColorStop(.21, '#ffffff25');
      cap?.addColorStop(.5, '#ffffff00');
      cap?.addColorStop(.85, '#00000020');
      cap?.addColorStop(1, '#000000c0');
      c.fillStyle = cap;
      c.fillRect(x + 5, y + 5, 118, 63);
      label(name, x + 64, y + 38, 29, on ? '#151d16' : '#ecedda', 99);
    }
    c.restore();
    map.needsUpdate = true;
    return wiping;
  }
  return { desk, draw };
}
