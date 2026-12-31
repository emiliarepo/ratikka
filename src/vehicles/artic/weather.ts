import type { Node } from 'three/webgpu';
import { abs, float, floor, fract, length, max, min, mix, select, smoothstep, sqrt, step, vec2, vec3 } from 'three/tsl';
import { grain, speckAt } from '../../render/gpu/grain.js';
import { pixel } from '../saloon/wear.js';
import { carRain, roofSnow } from '../cars/paintwork.js';
import { rainClock } from '../../render/rain/air.js';
import { axle } from './polish.js';

export { carRain };
type F = Node<'float'>;
type V3 = Node<'vec3'>;

/** Dust of the brakes and the street in dry weather, and salt in the winter. */
const film = () => mix(vec3(0.088, 0.072, 0.056), vec3(0.34, 0.35, 0.36), roofSnow.mul(0.7));

/** Edges that hold water back and let it go in drops: the gutter, the panels over the windows, their sills, and the edge of the skirt.
 * As the height of the edge, how far below it the marks reach, and how dark they are. */
const edges = [[2.905, 0.22, 0.4], [2.38, 0.16, 0.22], [1.143, 0.5, 0.46], [0.56, 0.3, 0.4]] as const;

/** Where the wheels throw what lies on the rails: up behind each of them, both ways, as the car runs both ways. */
const thrown = (p: V3, clouds: F) => {
  const far = abs(abs(p.z.sub(axle)).sub(1.35)).toVar();
  return smoothstep(0.1, 1.15, far.add(clouds.mul(0.35))).oneMinus().mul(smoothstep(0.25, 1.05, p.y.add(clouds.mul(0.5)).sub(0.2)).oneMinus());
};

/** What wind, water and wheels leave on the paint. `p` is a place on the body and `along` how far it is along the wall there. */
export function streaked(paint: V3, p: V3, along: F, flat: F) {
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
  const share = marks.add(low.mul(clouds.mul(0.62).add(0.14).add(roofSnow.mul(0.16)))).add(thrown(p, clouds).mul(clouds.mul(0.6).add(0.2))).add(clouds.mul(0.035)).add(washed.mul(0.09)).mul(flat).clamp(0, 0.75)
    // Rain washes the thin film away and darkens the rest.
    .mul(carRain.mul(-0.35).add(1)).toVar();
  const light = max(paint.x, max(paint.y, paint.z));
  return { share, paint: mix(paint, film().mul(light.mul(1.35).add(0.02)).mul(carRain.mul(-0.4).add(1)), share) };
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
export function hanging(paint: V3, sky: V3, p: V3, along: F, edge: F, flat: F, ride: F) {
  const close = smoothstep(0.0012, 0.0034, pixel).oneMinus().mul(carRain).mul(flat).toVar();
  const cell = along.div(0.027).toVar(), column = floor(cell).toVar(), luck = speckAt(vec3(column, 3, 11)).toVar(), other = speckAt(vec3(column, 7, 5)).toVar();
  const ripe = fract(rainClock.mul(luck.mul(0.16).add(0.07)).add(other)).toVar(), size = ripe.sqrt().mul(0.0062).add(0.0022).mul(abs(ride).mul(-0.55).add(1)).toVar();
  // It is round below and drawn out to the edge above.
  const from = vec2(fract(cell).sub(0.5).sub(luck.sub(0.5).mul(0.5)).mul(0.027), edge.sub(p.y).sub(size.mul(0.5))).toVar();
  const at = from.div(vec2(size, size.mul(1.35))).toVar(), inside = smoothstep(0.75, 1.05, length(at)).oneMinus().mul(step(other, 0.72)).mul(close).toVar();
  // A drop turns the street upside down: the light of the sky lies in its foot, and its top is dark.
  const foot = smoothstep(-0.1, 0.85, at.y), glint = smoothstep(0.1, 0.32, length(at.sub(vec2(-0.3, -0.25)))).oneMinus();
  return mix(paint, paint.mul(0.5).add(sky.mul(foot.mul(1.1).add(glint.mul(1.6)))), inside);
}

/** Whether a place is on a wall that water runs down, from 0 to 1, and how far along it is. */
export function onWall(normal: V3, p: V3) {
  const across = abs(normal.x), forward = abs(normal.z);
  return { side: step(forward, across), flat: smoothstep(0.5, 0.85, sqrt(across.mul(across).add(forward.mul(forward)))), along: select(across.greaterThan(forward), p.z, p.x.add(40)) };
}
