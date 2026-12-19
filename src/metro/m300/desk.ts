import {stockGeometry,type MetroStock} from '../stock.js';
import * as T from 'three';
import { batch } from '../../tram/geometry.js';

export const M300_PANEL_WIDTH = 1024 * 0.00146;

export interface DeskState {
  speed: number;
  limit: number;
  distance: number;
  doors: number;
  power: number;
  brake: number;
  clock: number;
  stop: string;
  ready: boolean;
}

export function buildDesk(body: T.Group, materials: Parameters<typeof batch>[1],stock:MetroStock='M300') {
  const classic=stock!=='M300', {cabX,cabZ}=stockGeometry(stock).cab;
  const lever = new T.Group();
  lever.name = stock+' controller';
  lever.position.set(cabX+(classic?.516:.56), 2.032, classic?cabZ-.575:-10.06);
  body.add(lever);
  const kit = batch(lever, materials);
  kit.rod(0xadb4bd, [0, 0, 0], [0, 0.165, 0], 0.017, 'glow');
  kit.rod(0x282e36, [-0.078, 0.165, 0], [0.072, 0.165, 0], 0.036, 'glow', 16);
  kit.rod(0xf76321, [-0.08, 0.165, 0], [-0.064, 0.165, 0], 0.037, 'glow', 16);
  kit.box(0x8c969f, 0, 0.197, 0, 0.09, 0.015, 0.028, 'glow');
  kit.finish();

  const canvas = typeof document === 'undefined' ? undefined : document.createElement('canvas');
  if (canvas) {
    canvas.width = 1024;
    canvas.height = 512;
  }
  const map = canvas ? new T.CanvasTexture(canvas) : new T.Texture();
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const material = new T.MeshBasicMaterial({ map, toneMapped: false });
  const ctx = canvas?.getContext('2d');
  const white = '#edfaff',
    cyan = '#9fd4e0',
    amber = '#f0a626',
    bg = '#0c131a';
  function rect(x: number, y: number, w: number, h: number, color: string) {
    if (!ctx) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function label(value: string, x: number, y: number, size: number, width: number, color = white) {
    if (!ctx) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px Arial';
    ctx.fillText(value, x, y, width);
  }
  rect(0, 0, 1024, 512, bg);

  // Bay 1 (0..256, 0..206): TCMS Train Diagnostics screen
  rect(4, 4, 248, 198, '#16212c');
  rect(12, 12, 232, 22, '#223344');
  label(stock+' TCMS · 750V DC', 128, 23, 14, 220, cyan);
  // 4-car consist outline
  for (let i = 0; i < 4; i++) {
    rect(18 + i * 40, 56, 36, 26, '#293e52');
    rect(21 + i * 40, 60, 30, 12, '#7db6cc');
  }
  rect(18, 92, 156, 6, '#385168');
  if (ctx) {
    // Voltage & brake pressure mini-dials on right side of TCMS
    for (const [cy, col] of [[68, '#d8e4ec'], [134, '#4aa8e0']] as const) {
      ctx.beginPath();
      ctx.arc(212, cy, 24, 0, Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = col;
      ctx.stroke();
    }
  }
  rect(12, 174, 60, 20, '#3a86d4');
  rect(76, 174, 54, 20, '#e8c436');
  rect(134, 174, 110, 20, '#1e2e3d');

  // Bay 2 (256..512, 0..206): Circular Analog Speedometer + Amber ATP Target
  rect(260, 4, 248, 198, '#11161c');
  if (ctx) {
    // Outer dial ring & ticks (0..100 km/h)
    ctx.beginPath();
    ctx.arc(384, 98, 86, Math.PI * 0.78, Math.PI * 2.22);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#5a6672';
    ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (0.78 + (i / 10) * 1.44);
      ctx.beginPath();
      ctx.moveTo(384 + Math.cos(a) * 72, 98 + Math.sin(a) * 72);
      ctx.lineTo(384 + Math.cos(a) * 85, 98 + Math.sin(a) * 85);
      ctx.lineWidth = i % 2 === 0 ? 3 : 2;
      ctx.strokeStyle = i >= 8 ? '#ff5340' : '#d8e2ea';
      ctx.stroke();
    }
    // Red-ring speed limit badge on upper-right of dial
    ctx.beginPath();
    ctx.arc(452, 54, 34, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ff5340';
    ctx.stroke();
    ctx.fillStyle = white;
    ctx.fill();
  }
  label('km/h', 384, 134, 18, 80, cyan);
  // Iconic glowing amber digital box at bottom of speedometer
  rect(344, 154, 80, 38, amber);
  label('ATP', 384, 173, 18, 72, '#14120c');

  // Bay 3 (512..832, 0..206): ATP Speed-Curve & Next-Station / Distance / Clock / Status
  rect(516, 4, 312, 198, '#121c26');
  rect(522, 52, 300, 2, '#2d4454');
  // Green ATP target speed envelope graph (left sub-area of Bay 3)
  if (ctx) {
    ctx.fillStyle = '#1b2b3a';
    ctx.fillRect(522, 58, 126, 78);
    ctx.beginPath();
    ctx.moveTo(526, 128);
    ctx.lineTo(548, 78);
    ctx.lineTo(604, 78);
    ctx.lineTo(642, 128);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#52d66e';
    ctx.stroke();
  }
  label('m', 770, 108, 26, 32, cyan);
  label(':', 730, 168, 34, 14, white);

  // Bay 4 (832..1024, 0..206): VIRTA Power Panel (4 illuminated yellow buttons + LEDs)
  rect(836, 4, 184, 198, '#14181e');
  rect(852, 24, 24, 14, '#54e068');
  rect(884, 24, 24, 14, '#54e068');
  rect(956, 22, 18, 18, '#e03628');
  rect(982, 22, 18, 18, '#f0d436');
  label('VIRTA', 928, 72, 18, 140, white);
  if (ctx) {
    for (let i = 0; i < 4; i++) {
      const cx = 860 + i * 44;
      ctx.beginPath();
      ctx.arc(cx, 128, 17, 0, Math.PI * 2);
      ctx.fillStyle = '#f5d636';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#2d333c';
      ctx.stroke();
    }
  }

  // Dynamic digit & status strips in lower half of atlas (y = 214..500)
  for (let i = 0; i < 10; i++) {
    label(String(i), 32 + i * 64, 267, 100, 60);
  }
  rect(672, 328, 352, 72, white);
  for (let i = 0; i < 10; i++) label(String(i), 688 + i * 32, 361, 48, 30, bg);
  for (const [i, name] of ['OVET AUKI', 'SEIS', 'VALMIS', 'AJOSSA'].entries()) {
    rect(i * 256, 408, 252, 88, ['#ffbd5b', '#ff7164', '#78e5b4', '#91ced6'][i]);
    label(name, i * 256 + 126, 456, 43, 216, bg);
  }

  // Map 4 bays across the 1.50 m inclined instrument hood. Only UVs update while moving.
  const positions: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const scaleX = (classic?1.38:M300_PANEL_WIDTH) / 1024,
    scaleY = 0.00108;
  function quad(x: number, y: number, w: number, h: number, tw = w, th = h) {
    const n = positions.length / 3;
    for (const [u, v] of [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ]) {
      const dy = (103 - y - h * v) * scaleY;
      positions.push(
        cabX+(x + w * u - 512) * scaleX,
        (classic?2.135:2.138) + dy * Math.cos(0.32),
        (classic?cabZ-.654:-10.376) + (n >= 4 ? 0.002 : 0) - dy * Math.sin(0.32),
      );
      uv.push(0, 0);
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    let offset: number | null = 0;
    return (tx: number, ty: number, shift: number | null = 0) => {
      if (offset !== shift) {
        offset = shift;
        for (let j = n; j < n + 4; j++) position.setX(j, shift === null ? positions[n * 3] : positions[j * 3] + shift * scaleX);
        position.needsUpdate = true;
      }
      const i = n * 2;
      uv[i] = uv[i + 6] = tx / 1024;
      uv[i + 2] = uv[i + 4] = (tx + tw) / 1024;
      uv[i + 1] = uv[i + 3] = 1 - (ty + th) / 512;
      uv[i + 5] = uv[i + 7] = 1 - ty / 512;
    };
  }
  // Base 4-bay instrument hood background
  quad(0, 0, 1024, 206)(0, 0);
  function digits(x: number, y: number, count: number, w: number, h: number, dark = false, centered = false) {
    const slots = Array.from({ length: count }, (_, i) => quad(x + i * w, y, w, h, dark ? 30 : 62, dark ? 68 : 104));
    return (value: number, pad = false) => {
      let n = Math.round(T.MathUtils.clamp(value, 0, 10 ** count - 1));
      const shift = centered ? -((count - String(n).length) * w) / 2 : 0;
      for (let i = count - 1; i >= 0; i--) {
        const digit = n || pad || i === count - 1 ? n % 10 : 10;
        slots[i](dark ? 673 + 32 * digit : 1 + 64 * digit, dark ? 330 : 214, digit === 10 ? null : shift);
        n = Math.floor(n / 10);
      }
    };
  }
  // Speedometer center digits & red-ring speed limit in Bay 2
  const speed = digits(314, 52, 3, 46, 72, false, true),
    limit = digits(424, 34, 3, 19, 40, true, true);
  // Distance, clock & status pill in Bay 3
  const distance = digits(654, 72, 4, 22, 56),
    hours = digits(674, 148, 2, 24, 42),
    minutes = digits(740, 148, 2, 24, 42);
  const status = quad(524, 148, 134, 42, 252, 88);

  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  const position = new T.Float32BufferAttribute(positions, 3);
  geometry.setAttribute('position', position);
  const coords = new T.Float32BufferAttribute(uv, 2);
  geometry.setAttribute('uv', coords);
  const panel = new T.Mesh(geometry, material);
  panel.name = stock+' instruments';
  body.add(panel);

  let stop: string | undefined,
    lastSpeed = -1,
    lastLimit = -1,
    lastDistance = -1,
    lastMinute = -1,
    lastMode = -1;
  function update(s: DeskState) {
    lever.rotation.x = 0.49 * (s.brake - s.power);
    if (stop !== s.stop) {
      stop = s.stop;
      rect(520, 6, 304, 44, '#121c26');
      label(stop, 672, 28, 28, 294, cyan);
      map.needsUpdate = true;
    }
    const v = Math.round(Math.abs(s.speed) * 3.6),
      cap = Math.round(s.limit * 3.6),
      metres = Math.round(s.distance);
    const minute = Math.floor(s.clock / 60) % 1440,
      mode = s.doors > 0 ? 0 : !s.ready ? 1 : v > 0 ? 3 : 2;
    if (v === lastSpeed && cap === lastLimit && metres === lastDistance && minute === lastMinute && mode === lastMode)
      return;
    lastSpeed = v;
    lastLimit = cap;
    lastDistance = metres;
    lastMinute = minute;
    lastMode = mode;
    speed(v);
    limit(cap);
    distance(metres);
    hours(Math.floor(minute / 60), true);
    minutes(minute % 60, true);
    status(mode * 256, 408);
    coords.set(uv);
    coords.needsUpdate = true;
  }
  return {
    update,
    dispose() {
      map.dispose();
      material.dispose();
    },
  };
}
