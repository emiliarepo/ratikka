import type { Node } from 'three/webgpu';
import { abs, float, floor, fract, length, max, min, mix, select, smoothstep, sqrt, step, vec2, vec3 } from 'three/tsl';
import { grain, speckAt } from '../../render/gpu/grain.js';
import { pixel } from '../saloon/wear.js';
import { carRain, roofSnow } from '../cars/paintwork.js';

export { carRain };
type F = Node<'float'>;
type V3 = Node<'vec3'>;

/** Dust of the brakes and the street in dry weather, and salt in the winter. */
const film = () => mix(vec3(0.088, 0.072, 0.056), vec3(0.34, 0.35, 0.36), roofSnow.mul(0.7));

/** Edges that hold water back and let it go in drops: the gutter, the panels over the windows, their sills, and the edge of the skirt.
 * As the height of the edge, how far below it the marks reach, and how dark they are. */
const edges = [[2.905, 0.22, 0.4], [2.38, 0.16, 0.22], [1.143, 0.5, 0.62], [0.56, 0.3, 0.45]] as const;

/** What wind, water and wheels leave on the paint. `p` is a place on the body and `along` how far it is along the wall there. */
export function streaked(paint: V3, p: V3, along: F, flat: F) {
  // Water runs in the same few places again and again, so the marks are narrow and go straight down.
  const wander = grain(vec2(along.mul(3.1), p.y.mul(2.2))).sub(0.5).mul(0.05);
  const at = along.add(wander).toVar();
  const lines = smoothstep(0.52, 0.94, grain(vec2(at.mul(31), p.y.mul(0.55)))).mul(0.65)
    .add(smoothstep(0.6, 0.97, grain(vec2(at.mul(97), p.y.mul(0.9)))).mul(0.35)).toVar();
  const long = grain(vec2(at.mul(9.7), 4.3)).mul(0.9).add(0.35).toVar();
  let marks: F = float(0);
  for (const [height, reach, most] of edges) {
    const down = float(height).sub(p.y).toVar();
    marks = max(marks, step(0, down).mul(smoothstep(0, long.mul(reach), down).oneMinus()).mul(most));
  }
  // The wheels throw their water behind the bogies, and it dries in clouds.
  const clouds = grain(vec2(along.mul(1.7), p.y.mul(3.3))).mul(0.6).add(grain(vec2(along.mul(6.1), p.y.mul(11))).mul(0.4)).toVar();
  const low = smoothstep(0.2, 1.15, p.y.add(clouds.mul(0.4)).sub(0.2)).oneMinus();
  const share = marks.mul(lines).add(low.mul(clouds.mul(0.5).add(0.12))).add(clouds.mul(0.035)).mul(flat).clamp(0, 0.75)
    // Rain washes the thin film away and darkens the rest.
    .mul(carRain.mul(-0.35).add(1)).toVar();
  const light = max(paint.x, max(paint.y, paint.z));
  return { share, paint: mix(paint, film().mul(light.mul(1.35).add(0.02)).mul(carRain.mul(-0.4).add(1)), share) };
}

/** Beads of rain on the lacquer. Each one shows the street upside down: dark at its top and bright at its foot. */
export function beaded(paint: V3, sky: V3, p: V3, along: F, flat: F) {
  const close = smoothstep(0.0013, 0.0032, pixel).oneMinus().mul(carRain).mul(flat).toVar();
  let out: V3 = paint;
  for (const [size, share] of [[0.0125, 0.5], [0.0068, 0.62]] as const) {
    const cells = vec2(along, p.y).div(size).toVar(), cell = floor(cells).toVar();
    const luck = speckAt(vec3(cell.x, cell.y, size * 1000)).toVar(), other = speckAt(vec3(cell.y, size * 700, cell.x)).toVar();
    // A bead hangs a little lower than wide.
    const radius = other.mul(0.22).add(0.16).toVar();
    const from = fract(cells).sub(vec2(luck.mul(7).fract(), other.mul(5).fract()).mul(0.5).add(0.25)).mul(vec2(1, 0.86)).toVar();
    const away = length(from).div(radius).toVar(), up = from.y.div(radius).toVar();
    const inside = smoothstep(0.86, 1.04, away).oneMinus().mul(step(luck, share)).mul(close).toVar();
    const image = mix(sky.mul(0.62), paint.mul(0.42), smoothstep(-0.75, 0.35, up));
    // The lamp or the sky behind the eye as one point on the upper half.
    const glint = smoothstep(0.16, 0.3, length(from.div(radius).sub(vec2(0.22, 0.42)))).oneMinus();
    out = mix(out, image.add(sky.mul(glint).mul(0.85)), inside.mul(0.86));
  }
  return out;
}

/** Whether a place is on a wall that water runs down, from 0 to 1, and how far along it is. */
export function onWall(normal: V3, p: V3) {
  const across = abs(normal.x), forward = abs(normal.z);
  return { flat: smoothstep(0.5, 0.85, sqrt(across.mul(across).add(forward.mul(forward)))), along: select(across.greaterThan(forward), p.z, p.x.add(40)) };
}
