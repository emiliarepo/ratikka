import type { Node } from 'three/webgpu';
import { abs, float, floor, fract, length, max, min, mix, select, smoothstep, sqrt, step, vec2, vec3 } from 'three/tsl';
import { grain, speckAt } from '../../render/gpu/grain.js';
import { pixel } from '../saloon/wear.js';
import { carRain, muddy, roofSnow } from '../cars/paintwork.js';
import { blizzard } from '../../render/blizzard.js';
import { rainClock } from '../../render/rain/air.js';
import { apart, axle } from './polish.js';

export { carRain, roofSnow };
type F = Node<'float'>;
type V3 = Node<'vec3'>;

/** Dust of the brakes and the street in dry weather, grey dirt of wet streets in late autumn, and salt in the winter. */
const film = () => mix(mix(vec3(0.088, 0.072, 0.056), vec3(0.185, 0.175, 0.16), muddy), vec3(0.34, 0.35, 0.36), roofSnow.mul(0.7));

/** Edges that hold water back and let it go in drops: the gutter, the panels over the windows, their sills, and the edge of the skirt.
 * As the height of the edge, how far below it the marks reach, and how dark they are. */
const edges = [[2.905, 0.22, 0.4], [2.38, 0.16, 0.22], [1.143, 0.5, 0.46], [0.56, 0.3, 0.4]] as const;

/** How far along the car a place is from where the wheels of the next bogie throw most, before and behind it. */
const fromSpray = (p: V3) => abs(abs(abs(p.z.sub(axle)).sub(apart)).sub(1.35));

/** Where the wheels throw what lies on the rails: up behind each of them, both ways, as the car runs both ways. */
const thrown = (p: V3, clouds: F) => {
  const far = fromSpray(p).toVar();
  return smoothstep(0.1, 1.15, far.add(clouds.mul(0.35))).oneMinus().mul(smoothstep(0.25, 1.05, p.y.add(clouds.mul(0.5)).sub(0.2)).oneMinus());
};

/** What wind, water and wheels leave on the paint. `p` is a place on the body and `along` how far it is along the wall there. `own` is the
 * strongest channel of the paint without its light. */
export function streaked(paint: V3, p: V3, along: F, flat: F, own: F) {
  // Water finds the same few places again and again: a screw, the end of a joint, a handle. Each run has a width, a length and a strength of its own.
  const wander = grain(vec2(along.mul(3.1), p.y.mul(2.2))).sub(0.5).mul(0.03);
  const at = along.add(wander).toVar();
  let marks: F = float(0);
  for (const [row, [height, reach, most]] of edges.entries()) {
    const down = float(height).sub(p.y).toVar();
    for (const [every, share, least] of [[0.83, 0.6, 0.022], [0.31, 0.26, 0.012]] as const) {
      const cell = at.div(every).add(row * 3.7).toVar(), id = vec3(floor(cell), row * 5 + 2, every * 100);
      const luck = speckAt(id).toVar(), other = speckAt(id.zxy.add(11)).toVar(), third = fract(other.mul(23)).toVar();
      const wide = luck.mul(luck).mul(0.05).add(least).toVar();
      const aside = abs(fract(cell).sub(other.mul(0.6).add(0.2))).mul(every).toVar();
      const long = third.mul(third).mul(1.5).add(0.3).mul(reach).toVar(), far = down.div(long).clamp(0, 1).toVar();
      // It leaves the edge at its full width and dries out in a narrow end. Its sides are soft, or it would look like a joint.
      const run = smoothstep(0, wide, aside.add(far.mul(wide).mul(0.4))).oneMinus();
      marks = max(marks, step(0, down).mul(step(fract(luck.mul(37)), share)).mul(run).mul(far.oneMinus()).mul(third.mul(0.6).add(0.4)).mul(grain(vec2(at.mul(90), p.y.mul(7))).mul(0.6).add(0.6)).mul(most * 0.95));
    }
    // A thin film right under the edge joins them.
    marks = max(marks, step(0, down).mul(smoothstep(0, 0.035, down).oneMinus()).mul(grain(vec2(at.mul(13), row * 3.1))).mul(most * 0.8));
  }
  // The wheels throw their water behind the bogies, and it dries in clouds.
  const clouds = grain(vec2(along.mul(1.7), p.y.mul(3.3))).mul(0.6).add(grain(vec2(along.mul(6.1), p.y.mul(11))).mul(0.4)).toVar();
  const low = smoothstep(0.2, 1.15, p.y.add(clouds.mul(0.4)).sub(0.2)).oneMinus();
  // The brush of the washing hall misses the hollows and leaves long pale bands along the car.
  const washed = grain(vec2(along.mul(0.55), p.y.mul(23))).mul(0.6).add(grain(vec2(along.mul(1.3), p.y.mul(61))).mul(0.4)).sub(0.45).max(0);
  const share = marks.add(low.mul(clouds.mul(0.62).add(0.14).add(roofSnow.mul(0.16)).add(muddy.mul(0.4)))).add(thrown(p, clouds).mul(clouds.mul(0.6).add(0.2).add(muddy.mul(0.4)))).add(clouds.mul(0.035)).add(washed.mul(0.09)).mul(flat).clamp(0, 0.75)
    // Rain washes the thin film away and darkens the rest.
    .mul(carRain.mul(-0.35).add(1)).toVar();
  const light = max(paint.x, max(paint.y, paint.z));
  // In late autumn the grey film lies on a green side as light as on a white one, so it takes the light and not the paint.
  return { share, paint: mix(paint, film().mul(mix(light.mul(1.35).add(0.02), light.div(own.max(0.1)), muddy)).mul(carRain.mul(-0.4).add(1)), share) };
}

/** Round clods in loose rows of `size` metres, none in line with the next. `share` of the places have one, and `rough` dents their edges. */
const clodsAt = (at: Node<'vec2'>, size: number, share: F, rough: F) => {
  const cells = at.div(size).toVar(), cell = floor(cells).toVar(), luck = speckAt(vec3(cell, size * 900)).toVar(), other = speckAt(vec3(cell.yx, size * 500)).toVar();
  const middle = vec2(fract(luck.mul(37)), fract(other.mul(29))).mul(0.3).add(0.35), wide = fract(other.mul(13)).mul(0.17).add(0.15);
  return smoothstep(0.7, 1, length(fract(cells).sub(middle)).div(wide).add(rough.sub(0.5).mul(0.7))).oneMinus().mul(step(luck, share));
};

/** What a winter street leaves on a tram: snow on each ledge down there, a crust on the guard before the wheels, and grey slush behind them, where the rest
 * of the skirt stays nearly clean. As how much of a place it covers and its colour. `normal` is how the place faces. */
export function crusted(p: V3, along: F, flat: F, normal: V3) {
  const broad = grain(vec2(along.mul(1.9), 5.3)).toVar(), at = vec2(along.mul(0.8).add(p.y.mul(0.6)), p.y.mul(0.8).sub(along.mul(0.6))).toVar();
  // The squares of the noise stand askew, bent and in two sizes, or its edges would look like large pixels.
  const lump = grain(at.add(grain(at.mul(31)).mul(0.03)).mul(24)).toVar(), fine = grain(at.add(grain(at.yx.mul(57)).mul(0.012)).mul(97)).mul(0.65).add(grain(vec2(along, p.y).mul(211)).mul(0.35)).toVar();
  const ends = smoothstep(0.6, 0.85, abs(normal.z)).toVar(), near = smoothstep(0.1, 0.95, fromSpray(p)).oneMinus().mul(ends.oneMinus()).toVar();
  // Its upper edge is torn, and loose clods stick to the paint above it.
  const top = broad.mul(0.12).add(near.mul(0.32)).add(lump.sub(0.5).mul(0.2)).add(fine.sub(0.5).mul(0.08)).add(0.17).toVar();
  const crust = smoothstep(0.04, -0.04, p.y.sub(top)).mul(smoothstep(0.2, 0.46, lump.add(near.mul(0.2)).add(ends.mul(0.4)).add(fine.mul(0.2))));
  const high = smoothstep(top, top.add(0.3), p.y).oneMinus().toVar(), stuck = (size: number, share: F) => clodsAt(at, size, share, fine);
  const clods = max(stuck(0.041, high.mul(0.16)), stuck(0.019, high.mul(0.2)));
  // The snow that the nose of an old tram pushes up sticks to it over the bumper.
  const pushed = smoothstep(0, 0.42, length(vec2(p.x.mul(0.8), p.y.sub(0.84)))).oneMinus().mul(ends).mul(step(0.76, p.y)).toVar();
  const splash = max(stuck(0.037, pushed.mul(0.75)), max(stuck(0.021, pushed.mul(0.8)), stuck(0.011, pushed.mul(0.7))));
  const ledge = smoothstep(0.35, 0.7, normal.y).mul(smoothstep(0.12, 0.3, grain(p.xz.mul(vec2(9, 7))).add(fine.mul(0.25)))).toVar();
  // In a snowstorm it drives into the snow: a white beard under the lamps, thin at its upper rim.
  const storm = smoothstep(0, 0.12, blizzard.deep).toVar(), face = p.y.sub(0.95).mul(0.62).add(lump.sub(0.5).mul(0.2)).add(broad.sub(0.5).mul(0.3)).add(fine.sub(0.5).mul(0.05));
  const beard = smoothstep(0.16, -0.14, face.sub(storm.mul(0.3))).mul(ends).mul(storm).toVar();
  const cover = max(max(max(crust, clods.mul(0.8)).mul(flat), max(splash, ledge)), beard).mul(roofSnow).clamp(0, 0.96);
  // Thrown slush is brown behind a wheel and grey elsewhere. On a ledge and before the nose the snow stays nearly white.
  const slush = mix(vec3(0.42, 0.415, 0.405), vec3(0.22, 0.195, 0.17), near.mul(0.6).add(broad.mul(0.3))).mul(lump.mul(0.35).add(fine.mul(0.25)).add(0.7));
  // What the nose has ploughed up is packed, grey in its hollows and dirty at the foot.
  const packed = beard.mul(lump.mul(-0.2).add(broad.mul(-0.16)).add(smoothstep(1.1, 0.4, p.y).mul(0.12)).add(0.42)).oneMinus();
  return { cover, tone: mix(slush, vec3(0.86, 0.88, 0.91).mul(fine.mul(0.16).add(0.88)), max(ledge, ends.mul(0.8))).mul(packed) };
}

/** Drops of rain on the lacquer. A drop is clear, so it shows the paint under it: a little darker at its top, lighter at its foot,
 * and with one small point of light. They stand in loose groups with bare paint between them. */
export function beaded(paint: V3, sky: V3, p: V3, along: F, flat: F) {
  const close = smoothstep(0.0007, 0.0024, pixel).oneMinus().mul(carRain).mul(flat).toVar();
  // Where the water has run off, fewer are left.
  const group = smoothstep(0.34, 0.74, grain(vec2(along.mul(7.3), p.y.mul(4.1)))).mul(0.85).add(0.15).toVar();
  let out: V3 = paint;
  for (const [size, share] of [[0.0125, 0.2], [0.0061, 0.34]] as const) {
    const cells = vec2(along, p.y).div(size).toVar(), cell = floor(cells).toVar();
    const luck = speckAt(vec3(cell.x, cell.y, size * 1000)).toVar(), other = speckAt(vec3(cell.y, size * 700, cell.x)).toVar();
    const third = fract(other.mul(17)).toVar();
    // Most are small. A heavy one hangs lower than it is wide.
    const radius = third.mul(third).mul(0.2).add(0.12).toVar();
    const from = fract(cells).sub(vec2(fract(luck.mul(43)), fract(other.mul(31))).mul(0.36).add(0.32)).mul(vec2(1, third.mul(-0.22).add(1))).toVar();
    const at = from.div(radius).toVar(), away = length(at).toVar();
    const inside = smoothstep(0.78, 1.05, away).oneMinus().mul(step(luck, group.mul(share))).mul(close).toVar();
    const lens = smoothstep(-0.9, 0.8, at.y).mul(-0.42).add(1.2);
    const foot = smoothstep(0.35, 0.95, away).mul(smoothstep(-0.8, 0.1, at.y).oneMinus());
    const glint = smoothstep(0.12, 0.26, length(at.sub(vec2(0.26, 0.4)))).oneMinus();
    out = mix(out, paint.mul(lens).add(sky.mul(foot.mul(0.16).add(glint.mul(0.55)))), inside);
  }
  return out;
}

/** The row of drops that hang from the edge of a roof at the height `edge`. Each swells until it falls, and the wind of a ride shakes them off early. */
export function hanging(paint: V3, sky: V3, p: V3, along: F, edge: F, flat: F, ride: F, day: F) {
  const close = smoothstep(0.0036, 0.0085, pixel).oneMinus().mul(carRain).mul(flat).toVar();
  const cell = along.div(0.027).toVar(), column = floor(cell).toVar(), luck = speckAt(vec3(column, 3, 11)).toVar(), other = speckAt(vec3(column, 7, 5)).toVar(), third = fract(other.mul(41)).toVar();
  // Few are heavy. They stand in loose groups, as the edge is never quite level.
  const ripe = fract(rainClock.mul(luck.mul(0.16).add(0.07)).add(other)).toVar(), size = ripe.sqrt().mul(third.mul(third).mul(0.0042).add(0.0026)).add(0.0014).mul(abs(ride).mul(-0.55).add(1)).toVar();
  const there = step(fract(luck.mul(53)), smoothstep(0.25, 0.7, grain(vec2(along.mul(4.7), 9.1))).mul(0.65).add(0.12));
  // It is round below and drawn out to the edge above.
  const from = vec2(fract(cell).sub(0.5).sub(luck.sub(0.5).mul(0.6)).mul(0.027), edge.sub(p.y).sub(size.mul(0.45))).toVar();
  const at = from.div(vec2(size, size.mul(third.mul(0.5).add(1.05)))).toVar(), inside = smoothstep(0.65, 1.1, length(at)).oneMinus().mul(there).mul(close).toVar();
  // It is clear: the paint shows through, and the light of the sky, turned upside down, lies softly in its foot. The small bright point needs an eye close by.
  const foot = smoothstep(0, 1, at.y).mul(luck.mul(0.3).add(0.32)), glint = smoothstep(0.08, 0.26, length(at.sub(vec2(-0.3, -0.25)))).oneMinus().mul(smoothstep(0.0006, 0.0014, pixel).oneMinus());
  // A sky of rain can be far brighter than white. A drop never is, or the row would be a string of white dots. Before black glass at night it needs more.
  const light = sky.mul(foot.add(glint.mul(0.15))).toVar();
  return mix(paint, paint.mul(0.8).add(light.div(max(light.x, max(light.y, light.z)).mul(day.mul(4.5).add(2.5)).add(1))), inside);
}

/** Whether a place is on a wall that water runs down, from 0 to 1, and how far along it is. */
export function onWall(normal: V3, p: V3) {
  const across = abs(normal.x), forward = abs(normal.z);
  return { side: step(forward, across), flat: smoothstep(0.5, 0.85, sqrt(across.mul(across).add(forward.mul(forward)))), along: select(across.greaterThan(forward), p.z, p.x.add(40)) };
}
