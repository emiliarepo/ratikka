import type { MeshBasicMaterial } from 'three';
import type { Node } from 'three/webgpu';
import { abs, exp, materialColor, max, positionGeometry } from 'three/tsl';
import { initialLevel } from '../../render/levels.js';
import { dress, ink } from '../../render/dress.js';

/** Where the lenses are, from the middle of the nose and above the rail. */
const AT = [0.532, 0.99] as const;
/** Half the size of the light in the bowl. */
const HOT = [0.06, 0.03] as const;

/** The light of an old headlamp. Its lens is four times as large as the small lamps of a new tram and sends out as much in all, so only the
 * middle of the bowl dazzles and the rest of the glass gleams. */
export function bowls(head: MeshBasicMaterial) {
  if (initialLevel.passes < 2) return;
  const tint = (materialColor as unknown as Node<'vec4'>).rgb, lit = max(tint.r, 1);
  const x = abs(positionGeometry.x).sub(AT[0]).div(HOT[0]), y = positionGeometry.y.sub(AT[1]).div(HOT[1]);
  const hot = exp(x.mul(x).add(y.mul(y)).negate());
  // By day the glass is as bright as its paint. At dusk eyes are used to the dark, and the dim rim of the bowl would look white too.
  dress(head, { colorNode: ink.mul(tint).div(lit).mul(lit.sub(1).mul(hot.mul(1.8).sub(0.05)).add(1)) });
}
