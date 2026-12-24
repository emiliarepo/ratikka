import type { Rect } from './batch.js';
import { brush } from './finish.js';

// Rectangles in the print sheet of the Sm4. The pixel at (695, 462) stays white.
export const mural: Rect = [6, 6, 560, 380],
  sign: Rect = [582, 12, 430, 76],
  logo: Rect = [590, 110, 200, 90],
  fleet: Rect = [820, 110, 180, 64],
  pane: Rect = [6, 404, 300, 102],
  doorPane: Rect = [84, 404, 72, 102],
  button: Rect = [320, 404, 100, 100];
export const paint = '#5fae3a';

/** The operator's initials in plain type, leaning forwards. */
export function initials(c: CanvasRenderingContext2D, x: number, y: number, size: number, width: number, ink: string | CanvasGradient) {
  c.save();
  c.translate(x, y);
  c.transform(1, 0, -0.16, 1, 0, 0);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold ' + size + 'px Arial, sans-serif';
  c.fillStyle = ink;
  c.strokeStyle = ink;
  c.lineWidth = size * 0.05;
  c.fillText('VR', 0, 0, width);
  c.strokeText('VR', 0, 0, width);
  c.restore();
}

export function printSm4(c: CanvasRenderingContext2D, line: string, destination: string, number: number) {
  const { rect, type } = brush(c);
  rect(0, 0, 1024, 512, '#fff');
  // The end of a car: huge pale letters over the stripe, cut off by the roof and the skirt.
  const [mx, my, mw, mh] = mural;
  c.save();
  c.beginPath();
  c.rect(0, 0, mx + mw + 5, my + mh + 5);
  c.clip();
  rect(0, my + mh * 0.62, mx + mw + 6, mh * 0.175, paint);
  const shade = c.createLinearGradient(mx, my, mx + mw, my + mh);
  shade.addColorStop(0, '#8fd6ac');
  shade.addColorStop(0.55, '#4fbd8a');
  shade.addColorStop(1, '#2fa06f');
  initials(c, mx + mw * 0.5, my + mh * 0.54, 520, mw * 0.98, shade);
  c.restore();
  const [sx, sy, sw, sh] = sign;
  rect(sx - 4, sy - 4, sw + 8, sh + 8, '#0c0d0e');
  type(line, sx + 40, sy + 42, 70, 64, '#ffb64a');
  type(destination.toLocaleUpperCase('fi'), sx + 250, sy + 42, 54, 340, '#ffae38');
  for (let x = sx; x < sx + sw; x += 4) rect(x, sy, 1, sh, '#14110d');
  for (let y = sy; y < sy + sh; y += 4) rect(sx, y, sw, 1, '#14110d');
  initials(c, logo[0] + logo[2] / 2, logo[1] + logo[3] / 2 + 5, 92, logo[2] - 24, paint);
  type(String(6300 + number), fleet[0] + fleet[2] / 2, fleet[1] + fleet[3] / 2 + 3, 50, fleet[2] - 8, '#5d6763');
  // A compartment behind the glass: a warm lamp, pale walls and green seats.
  const [px, py, pw, ph] = pane;
  const light = c.createLinearGradient(0, py, 0, py + ph);
  light.addColorStop(0, '#8a8880');
  light.addColorStop(0.3, '#ddd5bd');
  light.addColorStop(1, '#6b6c64');
  rect(px, py, pw, ph, light);
  rect(px, py + 7, pw, 5, '#fff3d2');
  rect(px + 60, py + 22, 180, 46, '#5d6a68');
  for (const x of [34, 86, 214, 266]) {
    c.fillStyle = '#2f6b45';
    c.beginPath();
    c.roundRect(px + x - 25, py + 46, 50, 62, 12);
    c.fill();
    rect(px + x - 13, py + 43, 26, 4, '#b9b3a2');
  }
  const [bx, by, bw] = button,
    mid = bw / 2;
  rect(bx, by, bw, bw, paint);
  for (const [r, color] of [
    [46, '#d5dad4'],
    [38, '#2c7f43'],
  ] as const) {
    c.beginPath();
    c.arc(bx + mid, by + mid, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  }
  type('◀ ▶', bx + mid, by + mid + 1, 26, 60);
}
