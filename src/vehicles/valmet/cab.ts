import { initialLevel } from '../../render/levels.js';
import type { Materials } from './panels.js';
import { controller, legends } from './kahva.js';
import * as T from 'three';
import { dark, seal, steel, lining } from './panels.js';
import { batch, type Batch } from '../artic/geometry.js';

export type CabSound = Parameters<typeof controller>[4];
type Desk = ReturnType<typeof controller>;
type DisplayState = Omit<Parameters<Desk['read']>[0], 'doorSide'> & {
  doors: number;
  clock?: number;
  nextStop?: string;
};

export function cab(b: Batch, group: T.Group, materials: Materials, number: number, sound?: CabSound): {
  desk: Desk;
  draw(state: DisplayState): boolean;
} {
  b.surface(3);
  b.box(dark, 0, 1.228, -4.593, 1.539, 0.669, 0.432);
  b.box(0x293535, 0, 1.572, -4.514, 1.578, 0.116, 0.525);
  const centre = -0.049;
  b.box(seal, centre, 1.735, -4.55, 0.615, 0.253, 0.164, 'paint', -0.198);
  b.surface(2);
  b.box(0x2d4556, 0, 1.327, -3.678, 0.472, 0.144, 0.49);
  b.box(0x253747, 0, 1.642, -3.42, 0.48, 0.716, 0.11);
  b.surface(3);
  b.box(lining, -0.246, 1.439, -3.253, 1.677, 1.058, 0.061);
  b.box(0x859e9f, -0.246, 2.44975, -3.253, 1.677, 0.9635, 0.026, 'glass');
  for (const x of [-1.047, 0.17, 0.578]) b.box(dark, x, 2.429, -3.253, 0.041, 1.019, 0.044);
  b.box(seal, -0.249, 2.951, -3.253, 1.686, 0.066, 0.073);
  for (let i = 0; i < 11; i++) b.box(steel, -(0.376 + i * 0.032), 1.635, -4.684, 0.013, 0.014, 0.105);
  b.box(0x29302e, centre, 1.864, -4.513, 0.628, 0.019, 0.19, 'paint', -0.198);
  // An inset strip protects the rolled lip. Stop it at the controller plate.
  if (initialLevel.compact) b.box(steel, 0, 1.632, -4.265, 1.528, 0.008, 0.015);
  else for (const [left, right] of [[-0.764, -0.52], [-0.394, 0.764]]) {
    const mid = (left + right) / 2;
    b.box(seal, mid, 1.632, -4.265, right - left, 0.006, 0.02);
    b.box(steel, mid, 1.636, -4.265, right - left, 0.003, 0.006);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 400;
  const context = canvas.getContext('2d');
  if (!context) throw Error('Cannot draw Valmet instruments without a 2D context');
  const c = context;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  materials.instruments = new T.MeshBasicMaterial({ map, toneMapped: false });
  const board = batch(group, { ...materials, print: materials.instruments });
  const desk = controller(b, board, group, materials, sound);
  // Coordinates on the raked fascia, in the same pixels as the needles.
  // Brass rings stand proud of the glass, with a black rubber seat behind.
  const fascia = (x: number, y: number, d: number): T.Vector3Tuple => [
    centre + (x / 1024 - 0.5) * 0.59, 1.85 - y * 0.206 / 320 + d * 0.195, -4.47 + y * 0.041 / 320 + d * 0.981,
  ];
  const dials = [[445, 158, 155], [141, 134, 132]] as const;
  const section = [[1.025, -0.001, 0.11], [1.01, 0.008, 0.28], [0.985, 0.012, 1.35], [0.948, 0.012, 0.87], [0.926, 0, 0.12]];
  if (!initialLevel.compact) for (const [x, y, radius] of dials) {
    b.grid(0xb7af94, 32, section.length, (i, j) => {
      const [scale, depth, shade] = section[j], angle = (i * Math.PI) / 16;
      return [...fascia(x + radius * scale * Math.cos(angle), y - radius * scale * Math.sin(angle) * 0.875, depth), shade];
    }, true);
  }
  b.surface(0);
  board.strip(
    0xffffff,
    [fascia(0, 320, 0), fascia(1024, 320, 0)],
    [fascia(0, 0, 0), fascia(1024, 0, 0)],
    'print',
    [0, 0.2, 1, 1],
  );
  board.finish();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const label = (text: string | number, x: number, y: number, px: number, color = '#eee6c5', max = 370) => {
    c.font = 'bold ' + px + 'px monospace';
    c.fillStyle = color;
    c.fillText(String(text), x, y, max);
  };
  let last = '';
  legends(c, label);
  function draw(state: DisplayState) {
    const { effort, reverse, locked, wiping, mode } = desk.read(state);
    const speed = Math.round(Math.abs(state.speed ?? 0) * 18) / 5,
      open = state.doors > 0,
      clock = Math.floor((state.clock ?? 0) / 60),
      stop = state.nextStop ?? 'HELSINKI';
    const percent = Math.round(effort * 100);
    const key = [speed, open, clock, stop, reverse, locked, percent, wiping, mode, state.emergency].join('/');
    if (last === key) return wiping;
    last = key;
    // The lip over the instruments shades the upper half of the fascia.
    const panel = c.createLinearGradient(0, 0, 0, 320);
    panel?.addColorStop(0, '#0f1716');
    panel?.addColorStop(0.65, '#3e4b46');
    panel?.addColorStop(1, '#1b2422');
    c.fillStyle = panel;
    c.fillRect(0, 0, 1024, 320);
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
      for (let i = 0; i <= 40; i++) {
        c.strokeStyle = '#e2edda';
        c.lineWidth = i % 5 ? 2 : 4;
        c.beginPath();
        c.moveTo(...point(min + ((limit - min) * i) / 40, 0.89));
        c.lineTo(...point(min + ((limit - min) * i) / 40, i % 5 ? 0.84 : 0.77));
        c.stroke();
        if (!(i % 5))
          label(
            min + ((limit - min) * i) / 40,
            ...point(min + ((limit - min) * i) / 40, 0.633),
            r * (min < 0 ? 0.153 : 0.18),
          );
      }
      label(unit, x, y + 0.31 * r, r * 0.165);
      // The needle sits above the face, casting a short shadow.
      const [nx, ny] = point(Math.min(value, limit), 0.82);
      c.strokeStyle = '#070a09';
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(x + 3, y + 6);
      c.lineTo(nx + 3, ny + 6);
      c.stroke();
      c.strokeStyle = '#ff7339';
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(nx, ny);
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
      c.fillStyle = lens;
      c.beginPath();
      c.ellipse(x, y, r * 0.94, r * 0.82, 0, 0, Math.PI * 2);
      c.fill();
    };
    dial(...dials[0], speed, 'km/h', 80);
    dial(...dials[1], percent, '−  %  +', 100, -100);
    label('VALMET   ' + number, 141, 287, 27);
    c.fillStyle = '#101511';
    c.fillRect(619, 14, 391, 116);
    label(
      String(Math.floor(clock / 60) % 24).padStart(2, '0') + ':' + String(clock % 60).padStart(2, '0'),
      813,
      48,
      53,
      '#ffb95d',
    );
    label(stop, 813, 101, 33, '#f3c477', 370);
    const lamps: [string, boolean, string][] = [
      [open ? 'OVET' : 'LUKKO', locked, '#ffb247'],
      [reverse ? 'PER' : 'AJO', true, reverse ? '#ff9352' : '#9ce68b'],
      [state.emergency ? 'HÄTÄ' : 'JARRU', effort < 0, '#ff7052'],
      ['VETO', effort > 0, '#b1e989'],
      [mode === 'auto' ? 'AUTO' : 'PYYHIN', wiping, '#9ccde9'],
      ['VALMIS', !locked && !state.emergency, '#e4dbac'],
    ];
    for (const [i, [name, on, color]] of lamps.entries()) {
      const x = 619 + (i % 3) * 132,
        y = 150 + Math.floor(i / 3) * 80;
      c.fillStyle = '#0a100f';
      c.fillRect(x, y, 128, 73);
      c.fillStyle = on ? color : '#424b45';
      c.fillRect(x + 5, y + 5, 118, 63);
      c.fillStyle = '#ffffff46';
      c.fillRect(x + 7, y + 6, 114, 5);
      c.fillStyle = '#00000066';
      c.fillRect(x + 6, y + 62, 116, 5);
      label(name, x + 64, y + 37, 30, on ? '#151d16' : '#bbc4ac', 111);
    }
    map.needsUpdate = true;
    return wiping;
  }
  return { desk, draw };
}
