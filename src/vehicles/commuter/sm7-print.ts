import type { Rect } from './batch.js';
import { brush } from './finish.js';

// Rectangles in the print sheet of the Sm7. The pixel at (695, 462) stays white.
export const livery: Rect = [6, 6, 1012, 300],
  sign: Rect = [6, 316, 560, 76],
  logoOnGreen: Rect = [580, 316, 200, 90],
  logoOnWhite: Rect = [800, 316, 200, 90],
  pane: Rect = [6, 404, 300, 102],
  doorPane: Rect = [124, 404, 32, 102],
  button: Rect = [320, 404, 100, 100],
  fleet: Rect = [440, 424, 180, 64];
const paint = '#00a94f';

/** Stripes that turn from green on the left to white on the right, with slanted ends. */
function stripes(c: CanvasRenderingContext2D) {
  const [left, top, width, height] = livery;
  const metre = width / 9.4,
    slant = 1.68 * metre,
    pitch = height / 22;
  c.save();
  c.beginPath();
  c.rect(0, 0, 1024, top + height + 4);
  c.clip();
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 1024, 312);
  c.fillStyle = paint;
  const lean = (y: number) => (slant * (top + height - y)) / height;
  c.beginPath();
  c.moveTo(0, top + height + 6);
  c.lineTo(left, top + height + 6);
  c.lineTo(left + lean(top - 6), top - 6);
  c.lineTo(0, top - 6);
  c.fill();
  for (let k = -1; k <= 22; k++) {
    const y = top + (k + 0.5) * pitch,
      from = left + lean(y),
      bend = from + 2.4 * metre,
      thin = bend + 1.1 * metre,
      to = left + width - slant + lean(y);
    c.beginPath();
    c.moveTo(from - 2, y - 0.35 * pitch);
    c.lineTo(bend, y - 0.35 * pitch);
    c.lineTo(thin, y - 0.13 * pitch);
    c.lineTo(to, y - 0.13 * pitch);
    c.lineTo(to - 0.02 * metre, y + 0.13 * pitch);
    c.lineTo(thin, y + 0.13 * pitch);
    c.lineTo(bend, y + 0.35 * pitch);
    c.lineTo(from - 2, y + 0.35 * pitch);
    c.fill();
  }
  c.restore();
}

export function printSm7(c: CanvasRenderingContext2D, line: string, destination: string, number: number) {
  const { rect, type } = brush(c);
  rect(0, 0, 1024, 512, '#fff');
  stripes(c);
  const [sx, sy, sw, sh] = sign;
  rect(sx - 4, sy - 3, sw + 8, sh + 6, '#0c0d0e');
  type(line, sx + 46, sy + 42, 74, 84, '#ffb64a');
  type(destination, sx + 326, sy + 42, 64, 450, '#ffae38');
  for (let x = sx; x < sx + sw; x += 4) rect(x, sy, 1, sh, '#14110d');
  for (let y = sy; y < sy + sh; y += 4) rect(sx, y, sw, 1, '#14110d');
  // The operator's initials in plain type.
  for (const [[x, y, w, h], ink, ground] of [
    [logoOnGreen, '#f4f6f4', paint],
    [logoOnWhite, paint, '#fff'],
  ] as const) {
    rect(x - 6, y - 3, w + 12, h + 6, ground);
    c.save();
    c.translate(x + w / 2, y + h / 2 + 5);
    c.transform(1, 0, -0.12, 1, 0, 0);
    type('VR', 0, 0, 100, w - 16, ink);
    c.lineWidth = 5;
    c.strokeStyle = ink;
    c.strokeText('VR', 0, 0, w - 16);
    c.restore();
  }
  const [fx, fy, fw, fh] = fleet;
  rect(fx - 4, fy - 4, fw + 8, fh + 8, paint);
  type('Sm7 ' + String(number).padStart(2, '0'), fx + fw / 2, fy + fh / 2 + 3, 46, fw - 8, '#f4f6f4');
  // A compartment behind the glass: light strips, pale walls and green seats with tan headrests.
  const [px, py, pw, ph] = pane;
  const light = c.createLinearGradient(0, py, 0, py + ph);
  light.addColorStop(0, '#8b8b86');
  light.addColorStop(0.3, '#d9d5c6');
  light.addColorStop(1, '#6d706c');
  rect(px, py, pw, ph, light);
  rect(px, py + 7, pw, 4, '#fff8e4');
  rect(px + 66, py + 20, 168, 50, '#5f6b70');
  for (const x of [36, 92, 208, 264]) {
    c.fillStyle = '#28504c';
    c.beginPath();
    c.roundRect(px + x - 25, py + 48, 50, 60, 9);
    c.fill();
    rect(px + x - 20, py + 46, 40, 14, '#c2a27a');
  }
  const [bx, by, bw] = button,
    mid = bw / 2;
  rect(bx, by, bw, bw, paint);
  for (const [r, color] of [
    [46, '#d8dedb'],
    [38, '#1d7f86'],
  ] as const) {
    c.beginPath();
    c.arc(bx + mid, by + mid, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  type('◀ ▶', bx + mid, by + mid + 1, 26, 60);
}
