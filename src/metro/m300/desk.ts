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
    cyan = '#a1d5e0',
    bg = '#08181e';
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

  rect(283, 16, 3, 174, '#365058');
  label('km/h', 141, 171, 37, 159, cyan);
  if (ctx) {
    ctx.beginPath();
    ctx.arc(398, 103, 78, 0, 2 * Math.PI);
    ctx.lineWidth = 13;
    ctx.strokeStyle = '#ff5340';
    ctx.stroke();
    ctx.fillStyle = white;
    ctx.fill();
  }
  rect(533, 75, 469, 3, '#365058');
  rect(802, 92, 3, 97, '#365058');
  label('m', 764, 146, 41, 46, cyan);
  label(':', 913, 121, 55, 17);
  for (let i = 0; i < 10; i++) {
    label(String(i), 32 + i * 64, 267, 100, 60);
  }
  rect(672, 328, 352, 72, white);
  for (let i = 0; i < 10; i++) label(String(i), 688 + i * 32, 361, 48, 30, bg);
  for (const [i, name] of ['OVET AUKI', 'SEIS', 'VALMIS', 'AJOSSA'].entries()) {
    rect(i * 256, 408, 252, 88, ['#ffbd5b', '#ff7164', '#78e5b4', '#91ced6'][i]);
    label(name, i * 256 + 126, 456, 43, 216, bg);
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
    let offset: number | null = 0;
    return (tx: number, ty: number, shift: number | null = 0) => {
      // Only a digit-count change moves a field's bounds. The texture and
      // vertex allocation stay fixed while the driver accelerates.
      if (offset !== shift) {
        offset = shift;
        for (let j = n; j < n + 4; j++) position.setX(j, shift === null ? positions[n * 3] : positions[j * 3] + shift * 0.00106);
        position.needsUpdate = true;
      }
      const i = n * 2;
      uv[i] = uv[i + 6] = tx / 1024;
      uv[i + 2] = uv[i + 4] = (tx + tw) / 1024;
      uv[i + 1] = uv[i + 3] = 1 - (ty + th) / 512;
      uv[i + 5] = uv[i + 7] = 1 - ty / 512;
    };
  }
  quad(0, 0, 512, 206)(0, 0);
  quad(512, 0, 512, 206)(512, 0);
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
  const speed = digits(18, 8, 3, 82, 136, false, true),
    limit = digits(333.5, 58, 3, 43, 90, true, true);
  const distance = digits(528, 91, 4, 51, 101),
    hours = digits(831, 83, 2, 36, 67),
    minutes = digits(923, 83, 2, 36, 67);
  const status = quad(826, 151, 174, 45, 252, 88);
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  const position = new T.Float32BufferAttribute(positions, 3);
  geometry.setAttribute('position', position);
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
      rect(512, 0, 512, 74, bg);
      label(stop, 768, 40, 50, 466, cyan);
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
