import * as T from 'three';
import { batch } from '../../tram/geometry.js';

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

export function buildDesk(body: T.Group, materials: Parameters<typeof batch>[1]) {
  const lever = new T.Group();
  lever.name = 'M300 controller';
  lever.position.set(-0.567, 2.03, -10.176);
  body.add(lever);
  const kit = batch(lever, materials);
  kit.rod(0xadb4bd, [0, 0, 0], [0, 0.185, 0], 0.018, 'glow');
  kit.rod(0x313840, [-0.072, 0.185, 0], [0.072, 0.185, 0], 0.042, 'glow', 16);
  kit.rod(0xf76321, [-0.074, 0.185, 0], [-0.059, 0.185, 0], 0.043, 'glow', 16);
  kit.box(0x8c969f, 0, 0.221, 0, 0.094, 0.018, 0.033, 'glow');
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
    cyan = '#79dcff',
    bg = '#091820';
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

  rect(330, 15, 4, 176, '#446075');
  label('km/h', 165, 173, 38, 190, cyan);
  if (ctx) {
    ctx.beginPath();
    ctx.arc(423, 103, 74, 0, 2 * Math.PI);
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#ff493f';
    ctx.stroke();
    ctx.fillStyle = white;
    ctx.fill();
  }
  label('m', 764, 145, 44, 48, cyan);
  label(':', 918, 146, 52, 16);
  for (let i = 0; i < 10; i++) {
    label(String(i), 32 + i * 64, 267, 100, 60);
  }
  rect(672, 328, 352, 72, white);
  for (let i = 0; i < 10; i++) label(String(i), 688 + i * 32, 361, 48, 30, bg);
  for (const [i, name] of ['OVET AUKI', 'SEIS', 'VALMIS'].entries()) {
    rect(i * 330, 408, 324, 88, ['#ffb341', '#ff655c', '#60e6ae'][i]);
    label(name, i * 330 + 162, 454, 53, 300, bg);
  }

  // Atlas pixels map to a pair of inclined screens. Only the UVs change in motion.
  const positions: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  function quad(x: number, y: number, w: number, h: number, tw = w, th = h) {
    const n = positions.length / 3;
    const centre = x < 512 ? -0.32 : 0.32;
    for (const [u, v] of [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ]) {
      const dy = (103 - y - h * v) * 0.00106;
      positions.push(
        centre + ((x % 512) + w * u - 256) * 0.00106,
        2.138 + dy * Math.cos(0.33),
        -10.369 + (n >= 8 ? 0.002 : 0) - dy * Math.sin(0.33),
      );
      uv.push(0, 0);
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    return (tx: number, ty: number) => {
      const i = n * 2;
      uv[i] = uv[i + 6] = tx / 1024;
      uv[i + 2] = uv[i + 4] = (tx + tw) / 1024;
      uv[i + 1] = uv[i + 3] = 1 - (ty + th) / 512;
      uv[i + 5] = uv[i + 7] = 1 - ty / 512;
    };
  }
  quad(0, 0, 512, 206)(0, 0);
  quad(512, 0, 512, 206)(512, 0);
  function digits(x: number, y: number, count: number, w: number, h: number, dark = false) {
    const slots = Array.from({ length: count }, (_, i) => quad(x + i * w, y, w, h, dark ? 30 : 62, dark ? 68 : 104));
    return (value: number, pad = false) => {
      let n = Math.round(T.MathUtils.clamp(value, 0, 10 ** count - 1));
      for (let i = count - 1; i >= 0; i--) {
        const digit = n || pad || i === count - 1 ? n % 10 : 10;
        slots[i](dark ? 673 + 32 * digit : 1 + 64 * digit, dark ? 330 : 214);
        n = Math.floor(n / 10);
      }
    };
  }
  const speed = digits(42, 8, 3, 78, 138),
    limit = digits(366, 62, 3, 38, 82, true);
  const distance = digits(520, 83, 4, 54, 112),
    hours = digits(825, 98, 2, 43, 87),
    minutes = digits(925, 98, 2, 43, 87);
  const status = quad(800, 10, 212, 58, 324, 88);
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  const coords = new T.Float32BufferAttribute(uv, 2);
  geometry.setAttribute('uv', coords);
  const panel = new T.Mesh(geometry, material);
  panel.name = 'M300 instruments';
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
      rect(512, 0, 285, 80, bg);
      label(stop, 654, 42, 52, 272, cyan);
      map.needsUpdate = true;
    }
    const v = Math.round(Math.abs(s.speed) * 3.6),
      cap = Math.round(s.limit * 3.6),
      metres = Math.round(s.distance);
    const minute = Math.floor(s.clock / 60) % 1440,
      mode = s.doors > 0 ? 0 : s.ready ? 2 : 1;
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
    status(mode * 330, 408);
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
