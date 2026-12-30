import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';

export type Region = readonly [u0: number, v0: number, u1: number, v1: number];
const WIDE = 3072, HIGH = 1232, MAP = 736, FOOT = 768;
const region = (x: number, y: number, w: number, h: number): Region => [x / WIDE, 1 - (y + h) / HIGH, (x + w) / WIDE, 1 - y / HIGH];
/** The map of the line, a panel without one, the notice on the wall of the cab, and the signs beside a door. */
export const map = region(0, 0, WIDE, MAP), plain = region(2, 0, 4, MAP), notice = region(16, FOOT, 384, 454), button = region(432, FOOT, 92, 448), zone = region(552, FOOT, 240, 454);

const teal = '#0b6470', ink = '#1c2c33';
type Pen = CanvasRenderingContext2D;

/** A stop as the prints name it. */
export interface StopName { fi: string; sv?: string }
/** A ring with the letters of the zones that this tram stays in. */
function zones(c: Pen, letters: string, x: number, y: number, r: number) {
  c.fillStyle = teal;
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fill();
  c.strokeStyle = 'white';
  c.lineWidth = r * 0.08;
  c.beginPath();
  c.arc(x, y, r * 0.84, 0, 2 * Math.PI);
  c.stroke();
  c.fillStyle = 'white';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `bold ${r * 0.9}px Arial, sans-serif`;
  c.fillText(letters, x, y + r * 0.05, r * 1.4);
}
/** One long line with every stop on it, in both languages and small print, as on the real panel. */
function line(c: Pen, name: string, stops: readonly StopName[]) {
  c.fillStyle = '#f0f1ee';
  c.fillRect(0, 0, WIDE, MAP);
  c.fillStyle = teal;
  c.fillRect(0, 10, WIDE, 9);
  c.fillRect(0, MAP - 19, WIDE, 9);
  const y = 560, from = 214, to = WIDE - 700, at = (i: number) => from + ((to - from) * i) / Math.max(1, stops.length - 1);
  c.beginPath();
  c.roundRect(48, y - 42, 98, 84, 12);
  c.fill();
  c.textBaseline = 'middle';
  c.fillStyle = 'white';
  c.textAlign = 'center';
  c.font = 'bold 56px Arial, sans-serif';
  c.fillText(name, 97, y + 4, 84);
  c.strokeStyle = teal;
  c.lineWidth = 11;
  c.beginPath();
  c.moveTo(from, y);
  c.lineTo(to, y);
  c.stroke();
  const pitch = (to - from) / Math.max(1, stops.length - 1), size = Math.min(23, 0.42 * pitch);
  stops.forEach(({ fi, sv }, i) => {
    const end = i === 0 || i === stops.length - 1;
    c.fillStyle = 'white';
    c.lineWidth = end ? 5 : 3.5;
    c.beginPath();
    c.arc(at(i), y, end ? 12 : 7, 0, 2 * Math.PI);
    c.fill();
    c.stroke();
    c.save();
    c.translate(at(i) + 2, y - 18);
    c.rotate(-Math.PI / 4);
    c.textAlign = 'left';
    c.fillStyle = ink;
    c.font = `bold ${end ? size * 1.12 : size}px Arial, sans-serif`;
    c.fillText(fi, 0, sv && sv !== fi ? -size * 0.36 : 0, 600);
    if (sv && sv !== fi) {
      c.fillStyle = '#51646b';
      c.font = `${size * 0.78}px Arial, sans-serif`;
      c.fillText(sv, size * 0.5, size * 0.5, 600);
    }
    c.restore();
    // A short tick and the number of the stop below the line.
    c.fillStyle = '#6d7c82';
    c.fillRect(at(i) - 1, y + 15, 2, 11);
    c.textAlign = 'center';
    c.font = '15px Arial, sans-serif';
    if (end || i % 5 === 4) c.fillText(String(i + 1), at(i), y + 39);
  });
  // What to know before the ride, in three languages, beside the sign of the zones.
  const left = WIDE - 610;
  c.fillStyle = '#dfe5e3';
  c.fillRect(left - 34, 46, 2, MAP - 92);
  zones(c, 'AB', left + 62, 116, 62);
  c.textAlign = 'left';
  c.fillStyle = ink;
  c.font = 'bold 31px Arial, sans-serif';
  c.fillText('Vyöhykkeet A ja B', left + 150, 96);
  c.font = '25px Arial, sans-serif';
  c.fillText('Zonerna A och B · Zones A and B', left + 150, 134);
  const paragraphs = [
    ['Osta lippu ennen matkaa.', 'Lippuja ei myydä vaunussa. Näytä lippu tarkastajalle pyydettäessä.'],
    ['Köp biljetten före resan.', 'Biljetter säljs inte i vagnen. Visa biljetten för kontrollanten på begäran.'],
    ['Buy your ticket before you board.', 'No tickets are sold on board. Show your ticket to the inspector on request.'],
    ['Paina nappia ennen pysäkkiäsi.', 'Tryck på knappen före din hållplats. Press the button before your stop.'],
  ];
  paragraphs.forEach(([head, rest], k) => {
    const top = 226 + k * 112;
    c.fillStyle = ink;
    c.font = 'bold 23px Arial, sans-serif';
    c.fillText(head, left, top, 560);
    c.fillStyle = '#51646b';
    c.font = '16.5px Arial, sans-serif';
    const words = rest.split(' ');
    let row = '', y = top + 29;
    for (const word of words) {
      if (c.measureText(row + word).width > 540) {
        c.fillText(row, left, y);
        row = '';
        y += 22;
      }
      row += word + ' ';
    }
    c.fillText(row, left, y);
  });
}
/** A sticker for a door post: the zones and how to open the door. */
function sticker(c: Pen) {
  c.translate(552, FOOT);
  c.fillStyle = '#f0f1ee';
  c.fillRect(0, 0, 240, 454);
  zones(c, 'AB', 120, 116, 88);
  c.fillStyle = ink;
  c.font = 'bold 27px Arial, sans-serif';
  c.fillText('Vyöhyke', 120, 246, 220);
  c.font = '23px Arial, sans-serif';
  c.fillText('Zon · Zone', 120, 280, 220);
  c.fillStyle = teal;
  c.fillRect(24, 310, 192, 3);
  c.fillStyle = '#51646b';
  c.font = '17px Arial, sans-serif';
  ['Avaa ovi napista,', 'kun valo palaa.', 'Öppna med knappen', 'när ljuset lyser.'].forEach((text, i) => c.fillText(text, 120, 340 + i * 26, 220));
  c.setTransform(1, 0, 0, 1, 0, 0);
}
/** Three rules in pictures: hold on, give up your seat, and leave the driver in peace. */
function rules(c: Pen) {
  c.translate(16, FOOT);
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
  c.translate(432, FOOT);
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
export function prints(name: string, stops: readonly StopName[]) {
  const key = [name, ...stops.flatMap(({ fi, sv }) => [fi, sv])].join('|'), own = known.get(key);
  if (own) return own;
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = HIGH;
  const c = canvas.getContext('2d');
  if (!c) throw Error('Cannot draw the prints of a saloon without a 2D context');
  line(c, name, stops);
  rules(c);
  wayOut(c);
  sticker(c);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  known.set(key, texture);
  return texture;
}
