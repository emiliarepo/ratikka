/** Lamps of a line sign from side to side and from top to bottom, and how many points of the drawing each one takes. */
const ACROSS = 170, DOWN = 29, STEP = 6;

const pen = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  if (!c) throw Error('Cannot draw a line sign without a 2D context');
  return { canvas, c };
};
/** One round lamp of `radius` in the middle of its square, again and again. */
function lamps(c: CanvasRenderingContext2D, radius: number, colour: string) {
  const one = pen(STEP, STEP);
  one.c.fillStyle = colour;
  one.c.beginPath();
  one.c.arc(STEP / 2, STEP / 2, radius, 0, 2 * Math.PI);
  one.c.fill();
  return c.createPattern(one.canvas, 'repeat');
}

/** How much brighter the lamps must be to look as bright from afar as a plain print. */
export const LAMPS_SHINE = 1.9;

let made: ReturnType<typeof make> | undefined;
function make() {
  const text = pen(ACROSS, DOWN),
    lit = pen(ACROSS * STEP, DOWN * STEP);
  text.c.textAlign = 'center';
  text.c.textBaseline = 'middle';
  lit.c.imageSmoothingEnabled = false;
  return { text, lit, shape: lamps(lit.c, 2.45, '#fff'), dark: lamps(lit.c, 1.7, '#171d23') };
}

/** Draw a line sign made of small round lamps into the upper left corner of a drawing, 1020 points wide and 174 high. */
export function lampSign(to: CanvasRenderingContext2D, line: string, destination: string) {
  const { text, lit, shape, dark } = (made ??= make()),
    width = ACROSS * STEP,
    height = DOWN * STEP;
  text.c.clearRect(0, 0, ACROSS, DOWN);
  text.c.fillStyle = '#fff4dd';
  // Twice, so that a lamp at the edge of a letter is on or off rather than half lit.
  for (let i = 0; i < 2; i++) {
    text.c.font = 'bold 27px Arial, sans-serif';
    text.c.fillText(line, 21, 15.5, 38);
    text.c.font = '22px Arial, sans-serif';
    text.c.fillText(destination, 105, 15.5, 126);
  }
  lit.c.globalCompositeOperation = 'copy';
  lit.c.drawImage(text.canvas, 0, 0, width, height);
  // Only the lamps shine, and not what is between them.
  lit.c.globalCompositeOperation = 'destination-in';
  if (shape) lit.c.fillStyle = shape;
  lit.c.fillRect(0, 0, width, height);
  if (dark) to.fillStyle = dark;
  to.fillRect(0, 0, width, height);
  to.drawImage(lit.canvas, 0, 0);
}
