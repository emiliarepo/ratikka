import type { Rect } from './batch.js';
import { brush } from './finish.js';
import { initials } from './sm4-print.js';

// Rectangles in the print sheet of the Sm2. The pixel at (695, 462) stays white.
export const letter: Rect = [6, 6, 190, 230],
  sign: Rect = [210, 12, 430, 76],
  logo: Rect = [210, 110, 200, 90],
  /** The motor car and the one with the other cab have numbers of their own. */
  fleet: readonly Rect[] = [
    [660, 12, 200, 70],
    [660, 100, 200, 70],
  ],
  pane: Rect = [6, 404, 300, 102],
  doorPane: Rect = [84, 404, 40, 102],
  button: Rect = [320, 404, 100, 100];
export const green = '#17a045';

export function printSm2(c: CanvasRenderingContext2D, line: string, destination: string, number: number) {
  const { rect, type } = brush(c);
  rect(0, 0, 1024, 512, '#fff');
  const [lx, ly, lw, lh] = letter;
  rect(lx - 4, ly - 4, lw + 8, lh + 8, '#10171a');
  type(line, lx + lw / 2, ly + lh / 2 + 8, 220, lw - 20, '#ffb22e');
  const [sx, sy, sw, sh] = sign;
  rect(sx - 4, sy - 4, sw + 8, sh + 8, '#0c0d0e');
  type(line, sx + 40, sy + 42, 70, 64, '#ffb64a');
  type(destination.toLocaleUpperCase('fi'), sx + 250, sy + 42, 54, 340, '#ffae38');
  for (let x = sx; x < sx + sw; x += 4) rect(x, sy, 1, sh, '#14110d');
  rect(logo[0] - 4, logo[1] - 4, logo[2] + 8, logo[3] + 8, green);
  initials(c, logo[0] + logo[2] / 2, logo[1] + logo[3] / 2 + 5, 92, logo[2] - 24, '#fff');
  for (const [i, [x, y, w, h]] of fleet.entries()) type(String([6050, 6250][i] + number), x + w / 2, y + h / 2 + 4, 72, w - 6, '#6f7471');
  // A compartment behind the glass: two light strips, pale walls, curtains and green seats.
  const [px, py, pw, ph] = pane;
  const light = c.createLinearGradient(0, py, 0, py + ph);
  light.addColorStop(0, '#8d8f86');
  light.addColorStop(0.3, '#dcd8bd');
  light.addColorStop(1, '#66695f');
  rect(px, py, pw, ph, light);
  rect(px, py + 7, pw, 5, '#fff3d2');
  rect(px + 60, py + 22, 180, 46, '#5d6a68');
  for (const x of [4, 146, 288]) rect(px + x, py + 14, 9, 56, '#a9b79a');
  for (const x of [40, 92, 208, 260]) {
    c.fillStyle = '#3c7a4c';
    c.beginPath();
    c.roundRect(px + x - 25, py + 46, 50, 62, 12);
    c.fill();
    rect(px + x - 15, py + 43, 30, 4, '#9aa09d');
  }
  // The handle in the middle of a leaf.
  const [bx, by, bw] = button;
  rect(bx - 6, by - 6, bw + 12, bw + 12, green);
  c.beginPath();
  c.roundRect(bx + 32, by + 8, 36, 84, 18);
  c.fillStyle = '#0c5c28';
  c.fill();
  rect(bx + 46, by + 20, 8, 60, '#c9cec9');
}
