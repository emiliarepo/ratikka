import type {Node} from 'three/webgpu'
import {cos,dot,floor,float,fract,length,max,min,mix,select,sin,smoothstep,vec2} from 'three/tsl'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Three numbers from 0 to 1 that belong to a cell. */
type Dice=(cell:V2)=>Node<'vec3'>

/** Metres to the rim of a sole of 30 × 11 cm, less than 0 inside. The toe points along v, and `foot` is -1 or 1. */
export function sole(u:F,v:F,foot:F){
  const toe=length(vec2(u,v.sub(.05).mul(.55))).sub(.055)
  const heel=length(vec2(u,v.add(.1).mul(.82))).sub(.041)
  const waist=length(vec2(u.sub(foot.mul(.008)),v.mul(.42))).sub(.029)
  return min(waist,min(toe,heel))
}

/** People who crossed untouched snow one after the other. 1 in a print. `blur` is half the width of its edge in metres. */
export function trails(p:V2,dice:Dice,blur:F){
  const print=float(0).toVar()
  for(const [way,pitch] of [[vec2(.8,.6),2.9],[vec2(.28,-.96),4.3]] as const){
    const along=dot(p,way).toVar(),side=dot(p,vec2(way.y,way.x.negate())).add(sin(along.mul(.27)).mul(.12)).toVar()
    const lane=floor(side.div(pitch)).toVar(),walk=along.div(.7).add(lane.mul(.61)).toVar(),stride=floor(walk).toVar()
    const own=dice(vec2(lane,stride)).toVar(),foot=fract(stride.mul(.5)).mul(4).sub(1).toVar()
    const v=fract(walk).sub(.5).mul(.7).add(own.x.sub(.5).mul(.05)).toVar()
    const u=side.sub(lane.add(.5).mul(pitch)).sub(foot.mul(v.mul(.07).add(.085))).sub(own.y.sub(.5).mul(.05))
    print.assign(max(print,smoothstep(blur.negate(),blur,sole(u,v,foot)).oneMinus().mul(own.z.mul(.35).add(.65))))
  }
  return print
}

/** Soles over soles, as a crowd leaves them on a path. */
export function trampled(p:V2,dice:Dice,blur:F){
  const print=float(0).toVar()
  for(const [size,c,s] of [[.36,.95,.31],[.41,.6,.8],[.47,.17,-.985]] as const){
    const at=vec2(p.x.mul(c).sub(p.y.mul(s)),p.x.mul(s).add(p.y.mul(c))).div(size).toVar(),own=dice(floor(at).add(size*100)).toVar()
    const turn=own.x.sub(.5).mul(.9).add(select(own.y.greaterThan(.5),Math.PI,0)).toVar(),place=fract(at).sub(.5).mul(size).add(own.yz.sub(.5).mul(.07)).toVar()
    const u=place.x.mul(cos(turn)).sub(place.y.mul(sin(turn))),v=place.x.mul(sin(turn)).add(place.y.mul(cos(turn)))
    print.assign(max(print,smoothstep(blur.negate(),blur,sole(u,v,select(own.z.greaterThan(.5),1,-1))).oneMinus().mul(mix(.3,1,own.z))))
  }
  return print
}
