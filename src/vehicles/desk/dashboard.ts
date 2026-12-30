import type { Object3D, Vector3Tuple } from 'three';
import type { VehicleState } from '../artic/index.js';
import type { Panel } from './console.js';
import { initialLevel } from '../../render/levels.js';
import { HIGH, WIDE, row, screens } from './screens.js';

const white = '#e9ece8', grey = '#8b9391', green = '#6fd08c', amber = '#f0a62e', ink = '#08090a';

/** The three screens of a modern cab: the service, the speed and the doors. The speed goes up to `top`, and `cars` has the doors on one side of each car.
 * A `train` shows its name, the voltage of its line and the brakes of each car as well. */
export function dashboard(parent: Object3D, tip: Vector3Tuple, panel: Panel, service: { line?: string; destination?: string }, title: string, cars: readonly number[], top = 80, train?: { name: string; volts: string }) {
  const { rect, text, ring, c, show, copy, dispose } = screens(parent, row(tip, panel)), tick = top > 100 ? 20 : 10;
  /** Small signs beside the numbers, 18 points wide: what is on is lit, the rest is dim. A phone leaves them out. */
  const signs = {
    beam: [[2, -7, 2, 7], [-8, -5, -1, -5], [-8, 0, -1, 0], [-8, 5, -1, 5], [2, -7, 7, -4, 8, 0, 7, 4, 2, 7]],
    hold: [[-3, 5, -3, -5, 2, -5, 4, -2.5, 2, 0, -3, 0], [-8, -6, -8, 6], [8, -6, 8, 6]],
    lock: [[-6, -1, 6, -1, 6, 8, -6, 8, -6, -1], [-4, -1, -4, -6, 0, -8, 4, -6, 4, -1]],
    sand: [[-6, -7, 6, -7, 1, 1, -1, 1, -6, -7], [-5, 6, -4, 6], [0, 6, 1, 6], [5, 6, 6, 6]],
    wire: [[-8, -7, 8, -7], [0, -7, -6, 0, 0, 7], [0, -7, 6, 0, 0, 7], [-7, 8, 7, 8]],
    heat: [[-5, 7, -7, 2, -3, -3, -5, -8], [1, 7, -1, 2, 3, -3, 1, -8], [7, 7, 5, 2, 9, -3, 7, -8]],
    net: [[-7, 7, -7, 4], [-2, 7, -2, 1], [3, 7, 3, -3], [8, 7, 8, -7]],
    talk: [[-8, -6, 8, -6, 8, 4, 1, 4, -4, 8, -4, 4, -8, 4, -8, -6]],
  } as const;
  function sign(name: keyof typeof signs, x: number, y: number, color: string) {
    c.strokeStyle = color;
    c.lineWidth = 1.8;
    for (const path of signs[name]) {
      c.beginPath();
      for (let i = 0; i < path.length; i += 2) c.lineTo(x + path[i], y + path[i + 1]);
      c.stroke();
    }
  }
  /** What a camera over the doors sees: the side of the car, the kerb and the pavement. */
  function camera(x: number, y: number, w: number, h: number, side: number, night: number) {
    const tone = (v: number) => {
      const n = Math.round(v * (1 - 0.55 * night));
      return `rgb(${n},${n + 3},${n + 2})`;
    };
    const shape = (color: string, ...at: number[]) => {
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < at.length; i += 2) c.lineTo(x + (side > 0 ? at[i] : 1 - at[i]) * w, y + at[i + 1] * h);
      c.fill();
    };
    rect(x, y, w, h, tone(74));
    shape(tone(142), 0, 0, 1, 0, 1, 0.24, 0.4, 0.2, 0, 0.2);
    shape(tone(104), 0.4, 0.2, 1, 0.24, 1, 1, 0.62, 1);
    shape(tone(134), 0.38, 0.2, 0.41, 0.2, 0.68, 1, 0.58, 1);
    shape(tone(172), 0, 0, 0.3, 0.17, 0.37, 0.2, 0.42, 1, 0, 1);
    shape(tone(34), 0.05, 0.12, 0.31, 0.22, 0.34, 0.5, 0.05, 0.56);
    for (const u of [0.13, 0.22]) shape(tone(120), u, 0.1, u + 0.012, 0.1, u + 0.03, 0.9, u + 0.015, 0.9);
    c.strokeStyle = '#59615f';
    c.lineWidth = 1.5;
    c.strokeRect(x, y, w, h);
  }
  function refresh(speed: number, open: number, state: VehicleState, status = title, reverse = false) {
    const { clock, limit, nextStop, distance, traction = 0, brake = 0, doorSide = 1, night = 0 } = state;
    const kph = Math.round(Math.abs(speed) * 3.6);
    const effort = Math.round(20 * (brake > 0 ? -brake : traction));
    const gap = Math.ceil(open * 6);
    const metres = distance !== undefined && Number.isFinite(distance) ? Math.max(0, Math.round(distance)) : null;
    const minute = clock !== undefined && Number.isFinite(clock) ? Math.floor(clock / 60) % 1440 : null;
    const key = [state.line, state.destination, kph, effort, gap, open === 1, reverse, doorSide, minute, limit, nextStop, metres, status, night > 0.3].join('|');
    show(key, night, () => {
      rect(0, 0, WIDE, HIGH, ink);
      // Service: where the tram goes and where it stops next.
      rect(10, 10, 72, 44, white);
      text(state.line ?? service.line ?? '', 46, 47, 41, ink, 66, 'center', 700);
      text(state.destination ?? service.destination ?? '', 96, 45, 36, white, 290);
      rect(10, 64, 380, 1.5, '#3c4342');
      text('SEURAAVA PYSÄKKI', 11, 86, 17, grey);
      text(nextStop || '—', 10, 130, 45, white, 378, 'left', 600);
      rect(10, 146, 380, 1.5, '#3c4342');
      const pad = (n: number) => String(n).padStart(2, '0');
      text(minute === null ? '--:--' : pad(Math.floor(minute / 60)) + ':' + pad(minute % 60), 10, 183, 34, white, 180);
      if (!initialLevel.compact)
        for (const [i, [name, on]] of ([['net', true], ['wire', true], ['heat', true], ['talk', false]] as const).entries()) sign(name, 134 + i * 34, 171, on ? grey : '#414846');
      if (metres !== null) text(metres + ' m', 390, 183, 34, white, 190, 'right');

      // Speed, on a dial that a glance can read, with the limit marked on its rim.
      const x = 540, y = 112;
      const angle = (n: number) => Math.PI * (0.86 + (1.28 * Math.min(n, top)) / top);
      if (!initialLevel.compact)
        for (const [i, [name, color]] of ([['beam', night > 0.3 ? '#5d9cf0' : green], ['lock', gap ? amber : green], ['hold', effort < 0 ? amber : '#414846'], ['sand', '#414846']] as const).entries())
          sign(name, 418, 26 + i * 46, color);
      const over = limit !== undefined && limit > 0 && kph > limit;
      ring(x, y, 96, angle(0), angle(top), 3, '#4d5553');
      if (kph) ring(x, y, 89, angle(0), angle(kph), 11, over ? amber : white);
      for (let i = 0; i <= (top / tick) * 5; i++) ring(x, y, 94, angle((i * tick) / 5) - 0.006, angle((i * tick) / 5) + 0.006, 4, grey);
      for (let i = 0; i * tick <= top; i++) {
        const n = i * tick, a = angle(n);
        ring(x, y, i % 2 ? 91 : 88, a - 0.012, a + 0.012, i % 2 ? 10 : 16, white);
        if (i % 2 === 0) text(n, x + 69 * Math.cos(a), y + 6 + 69 * Math.sin(a), 16, grey, 28, 'center');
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

      // Doors, on the vehicle seen from above.
      text(train?.volts ?? 'OVET', 812, 37, 25, train ? white : grey);
      if (train) text(train.name, 912, 37, 25, grey, 90);
      text(status, 1188, 37, 25, grey, 236, 'right');
      const active = gap ? amber : green, watched = !train && !initialLevel.compact, right = watched ? 1040 : 1188;
      c.beginPath();
      c.moveTo(812, 98);
      c.bezierCurveTo(812, 70, 822, 64, 838, 64);
      c.lineTo(right - 26, 64);
      c.bezierCurveTo(right - 10, 64, right, 70, right, 98);
      c.bezierCurveTo(right, 126, right - 10, 132, right - 26, 132);
      c.lineTo(838, 132);
      c.bezierCurveTo(822, 132, 812, 126, 812, 98);
      c.strokeStyle = grey;
      c.lineWidth = 2;
      c.stroke();
      const long = (right - 812) / cars.length;
      for (const [i, doors] of cars.entries()) {
        if (i) rect(811 + i * long, 64, 2, 68, '#4d5553');
        if (train) {
          rect(826 + i * long, 89, long - 28, 18, '#2a2f2e');
          rect(826 + i * long, 89, ((long - 28) * Math.max(0, -effort)) / 20, 18, amber);
        }
        for (let j = 0; j < doors; j++) {
          const middle = 812 + (i + (j + 0.5) / doors) * long;
          for (const side of [-1, 1]) {
            const own = !gap || side === doorSide;
            for (const leaf of [-1, 1])
              rect(middle + leaf * ((watched ? 5 : 8) + (own ? gap * (watched ? 0.9 : 1.6) : 0)) - (watched ? 4.5 : 7), side < 0 ? 59 : 127, watched ? 9 : 14, 10, own ? active : grey);
          }
        }
      }
      text(
        gap ? (doorSide === 1 ? 'OIKEA' : 'VASEN') + '  ·  ' + (open === 1 ? 'AUKI' : 'LIIKE') : 'OVET KIINNI',
        train ? 812 : watched ? 926 : 1000, 176, watched ? 30 : 34, active, train ? 270 : watched ? 228 : 368, train ? 'left' : 'center', 600,
      );
      if (watched)
        for (const [i, side] of [-1, 1].entries()) {
          camera(1056 + i * 68, 54, 62, 104, -side, night > 0.3 ? 1 : 0);
          text(side < 0 ? 'V' : 'O', 1087 + i * 68, 178, 16, gap && side === doorSide ? amber : grey, 40, 'center');
        }
      if (train) text('JARRUT', 1188, 174, 22, effort < 0 ? amber : grey, 100, 'right');
    });
  }
  return { copy, refresh, dispose };
}
