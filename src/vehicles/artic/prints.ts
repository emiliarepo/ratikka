import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';

export type Region = readonly [u0: number, v0: number, u1: number, v1: number];
const WIDE = 2048, HIGH = 1024, MAP = 496;
const region = (x: number, y: number, w: number, h: number): Region => [x / WIDE, 1 - (y + h) / HIGH, (x + w) / WIDE, 1 - y / HIGH];
/** The map of the line, a panel without one, the notice on the wall of the cab, and the sign beside a door. */
export const map = region(0, 0, WIDE, MAP), plain = region(2, 0, 4, MAP), notice = region(16, 528, 384, 454), button = region(432, 528, 92, 448);

const teal = '#0b6470', ink = '#1c2c33';
type Pen = CanvasRenderingContext2D;

/** One long line with every stop on it. Names lean away from it above and below by turns, so that they have room. */
function line(c: Pen, name: string, stops: readonly string[]) {
  c.fillStyle = '#eef1ef';
  c.fillRect(0, 0, WIDE, MAP);
  c.fillStyle = teal;
  c.fillRect(0, 8, WIDE, 15);
  c.fillRect(0, MAP - 23, WIDE, 15);
  const y = 350, from = 150, to = WIDE - 290, at = (i: number) => from + ((to - from) * i) / Math.max(1, stops.length - 1);
  c.beginPath();
  c.roundRect(38, y - 34, 78, 68, 12);
  c.fill();
  c.textBaseline = 'middle';
  c.fillStyle = 'white';
  c.textAlign = 'center';
  c.font = 'bold 46px Arial, sans-serif';
  c.fillText(name, 77, y + 3, 66);
  c.strokeStyle = teal;
  c.lineWidth = 13;
  c.beginPath();
  c.moveTo(from, y);
  c.lineTo(to, y);
  c.stroke();
  c.textAlign = 'left';
  const size = Math.min(27, 0.82 * (to - from) / Math.max(1, stops.length - 1));
  stops.forEach((stop, i) => {
    const end = i === 0 || i === stops.length - 1;
    c.fillStyle = 'white';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(at(i), y, end ? 14 : 9, 0, 2 * Math.PI);
    c.fill();
    c.stroke();
    c.save();
    c.translate(at(i) + 4, y - 22);
    c.rotate(-Math.PI / 4);
    c.fillStyle = ink;
    c.font = `${end ? 'bold ' : ''}${end ? size * 1.15 : size}px Arial, sans-serif`;
    c.fillText(stop, 0, 0, 380);
    c.restore();
  });
}
/** Three rules in pictures: hold on, give up your seat, and leave the driver in peace. */
function rules(c: Pen) {
  c.translate(16, 528);
  c.fillStyle = '#1565b0';
  c.fillRect(0, 0, 384, 454);
  c.fillStyle = c.strokeStyle = 'white';
  c.textAlign = 'center';
  c.font = 'bold 40px Arial, sans-serif';
  c.fillText('Älä häiritse', 192, 44, 350);
  c.fillText('kuljettajaa', 192, 88, 350);
  c.font = '27px Arial, sans-serif';
  c.fillText('Stör inte föraren', 192, 130, 350);
  c.beginPath();
  c.roundRect(72, 164, 240, 180, 14);
  c.fill();
  c.fillStyle = '#1d2b36';
  c.beginPath();
  c.arc(192, 222, 27, 0, 2 * Math.PI);
  c.fill();
  c.beginPath();
  c.roundRect(145, 256, 94, 88, [38, 38, 0, 0]);
  c.fill();
  c.strokeStyle = '#d3222a';
  c.lineWidth = 15;
  c.beginPath();
  c.moveTo(92, 330);
  c.lineTo(292, 178);
  c.stroke();
  c.fillStyle = 'white';
  c.font = '25px Arial, sans-serif';
  c.fillText('Pidä kiinni matkan aikana', 192, 384, 350);
  c.fillText('Håll i dig under färden', 192, 420, 350);
  c.setTransform(1, 0, 0, 1, 0, 0);
}
/** A way out in green, and the red handle that opens the door by hand. */
function wayOut(c: Pen) {
  c.translate(432, 528);
  c.fillStyle = '#15181b';
  c.fillRect(0, 0, 92, 448);
  c.fillStyle = '#1f9a55';
  c.fillRect(12, 26, 68, 86);
  c.fillStyle = 'white';
  c.fillRect(48, 40, 22, 58);
  c.beginPath();
  c.arc(33, 50, 7, 0, 2 * Math.PI);
  c.fill();
  c.strokeStyle = 'white';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(33, 58);
  c.lineTo(31, 76);
  c.lineTo(41, 96);
  c.moveTo(31, 76);
  c.lineTo(20, 94);
  c.moveTo(20, 68);
  c.lineTo(46, 64);
  c.stroke();
  c.fillStyle = '#c8252b';
  c.beginPath();
  c.roundRect(20, 300, 52, 104, 9);
  c.fill();
  c.fillStyle = '#f2f2ef';
  c.fillRect(34, 322, 24, 60);
  c.fillStyle = '#8d979b';
  c.font = '15px Arial, sans-serif';
  c.textAlign = 'center';
  c.fillText('HÄTÄ', 46, 424, 76);
  c.setTransform(1, 0, 0, 1, 0, 0);
}

const known = new Map<string, Texture>();
/** The prints in the saloon of a line, shared by all its trams. */
export function prints(name: string, stops: readonly string[]) {
  const key = [name, ...stops].join('|'), own = known.get(key);
  if (own) return own;
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = HIGH;
  const c = canvas.getContext('2d');
  if (!c) throw Error('Cannot draw the prints of a saloon without a 2D context');
  line(c, name, stops);
  rules(c);
  wayOut(c);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  known.set(key, texture);
  return texture;
}
