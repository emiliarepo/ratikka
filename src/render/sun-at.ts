import type {Node} from 'three/webgpu'
import {cameraWorldMatrix,int,max,min,mix,smoothstep,step,vec2,vec3,vec4} from 'three/tsl'
import {pick} from './gpu/passes.js'
import {initialLevel} from './levels.js'
import {streetSun,tones,windowSun} from './rainlight/shaders.js'
import type {Sky} from './weather.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Metres that something may stand nearer to the sun and still not count, as the map is coarse. */
const SLACK=.15

/** Whether the sun reaches a place in the air, for the corners of what flies: one look into the map of the sun, and the card blends between the
 * corners. 1 under a closed sky and at night, when there is no sun to lose. Only Ultra asks. */
export const sunAt=(world:V3):F=>{
  if(initialLevel.passes!==3)return vec3(1).x as unknown as F
  const {map,clip,known}=streetSun,{sunDir}=tones,at=clip.mul(vec4(world,1)).xyz.toVar(),edge=min(at,at.oneMinus()).toVar()
  const size=vec2(map.size(int(0) as unknown as Node) as unknown as Node<'vec2'>)
  // How much the depth changes for a metre towards the sun. It grows or falls with the kind of depth that the card uses.
  const metre=clip.mul(vec4(sunDir,0)).z,gap=pick(map,at.xy.clamp(0,1),size).r.sub(at.z).div(metre)
  // Beyond the map a low sun reaches no street.
  const open=mix(smoothstep(.08,.45,sunDir.y),step(gap,SLACK),step(0,min(edge.x,min(edge.y,edge.z))))
  return mix(1,open,known.mul(windowSun.clamp(0,1))) as unknown as F
}
/** The same for a corner of a puff by its place before the eye. What reaches below the ground asks just above `floor`, the height it started from. */
export const cornerSun=(view:Node<'vec4'>,floor:F)=>{
  const p=cameraWorldMatrix.mul(vec4(view.xyz,1)).xyz
  return sunAt(vec3(p.x,max(p.y,floor.add(.12)),p.z))
}
/** The light in the shade of a street: the blue of the sky, and a little that the houses and the snow in the sun give back. With the sky alone, powder far down a
 * street was as blue as a flame of gas. */
export const shadeOf=(u:Pick<Sky['u'],'shaded'|'sunlight'|'sunBright'>)=>u.shaded.add(u.sunlight.mul(u.sunBright).mul(.07)) as unknown as V3
