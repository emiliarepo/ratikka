import type {Node} from 'three/webgpu'
import {abs,max,min,smoothstep,vec3} from 'three/tsl'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Half the width of a lantern, in metres, which makes shadows soft, and the widest edge. */
export const HEAD=.4,SOFTEST=1.8
/** How much of a lamp a box hides: `o` is the place and `to` the way to the lamp, both as the box sees them from its middle, and `r` half its size. It goes by
 * how deep the light would pass through the box at most, or how far beside it, against how wide the lamp looks there. So an edge is sharp at the foot
 * of a thing and soft far behind it, and somebody thin and far away hides only a part of the lamp. `head` is half the width of the lamp. */
export function boxShade(o:V3,to:V3,r:V3,head:F|number=HEAD,softest=SOFTEST){
  const turn=vec3(1).div(to.add(1e-5)),middle=o.mul(turn).negate(),deep=abs(turn).mul(r)
  const from=middle.sub(deep),until=middle.add(deep)
  const first=max(max(from.x,from.y),max(from.z,0)),last=min(min(until.x,until.y),min(until.z,1))
  const at=first.add(last).mul(.5).clamp(0,1).toVar(),inside=r.sub(abs(o.add(to.mul(at))))
  const near=min(first,last).clamp(0,1),edge=near.div(max(near.oneMinus(),.05)).mul(head).add(.02).min(softest)
  // What stands in its own box is lit as before, or a coat and a door would flicker.
  const out=max(max(abs(o.x).sub(r.x),abs(o.y).sub(r.y)),abs(o.z).sub(r.z))
  return smoothstep(edge.negate(),edge,min(inside.x,min(inside.y,inside.z))).mul(smoothstep(.02,.12,out))
}
