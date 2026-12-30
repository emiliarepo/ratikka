import type {Node} from 'three/webgpu'
import {Fn,If,Loop,abs,clamp,dot,exp,float,floor,fract,length,max,min,mix,mod,pow,screenCoordinate,select,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import type {Clouds} from '../clouds.js'
import {rime} from '../frost.js'
import type {FarLamps} from '../gpu/far-lamps.js'
import {Pass,place} from '../gpu/passes.js'
import {SEA,type SkyUniforms} from '../weather.js'
import type {Space} from './space.js'
import type {OpticsUniforms} from './steps.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Metres above the water at which the last wisp has dried up, and how far away they are drawn. */
const TALL=13,REACH=3600
/** Looks along one view. They lie closer together near the eye. */
const STEPS=26
/** Metres after which the grain repeats: whole banks, and the wisps in them. */
const BANKS=190,WISPS=43,SHREDS=13

/** Sea smoke. Open water is close to zero, and air at fifteen below that touches it takes up damp, rises and freezes it out again a few metres up.
 * So wisps stand on the water, gather into banks, lean with the wind and end in shreds. Near the eye the water shows between them, and far away
 * they close to a white band before the shore. The sun gilds them from behind, and after dark they glow over the lamps of the quay.
 * Drawn at half size. On Ultra it also settles over time with the rest. */
export function createSmoke({ray,rangeAt}:Pick<Space,'ray'|'rangeAt'>,sky:SkyUniforms,u:OpticsUniforms,clouds:Clouds,water:(at:V2)=>F,lamps?:FarLamps){
  const look=Fn(()=>{
    // Nine starts that fill every block of three by three points, so the mean of any such block has no pattern left. steps.ts takes it.
    const point=floor(screenCoordinate.xy).toVar(),ninth=mod(point.x.add(point.y),3).mul(3).add(mod(point.x.add(point.y.mul(2)),3)).add(.5).div(9)
    const z=rangeAt(place).toVar(),view=ray(place).toVar(),long=length(view).toVar(),way=u.world.mul(vec4(view.div(long),0)).xyz.toVar(),eye=u.world.mul(vec4(0,0,0,1)).xyz.toVar()
    const rise=select(abs(way.y).lessThan(1e-5),1e-5,way.y).toVar(),a=float(SEA+TALL).sub(eye.y).div(rise).toVar(),b=float(SEA).sub(eye.y).div(rise).toVar()
    const from=max(min(a,b),1.5).toVar(),to=min(min(max(a,b),z.mul(long)),REACH).toVar(),light=vec3(0).toVar(),left=float(1).toVar()
    If(to.greaterThan(from),()=>{
      const grow=pow(to.div(from),1/STEPS).toVar(),t=from.toVar(),seed=fract(ninth.add(u.turn)).toVar()
      // Drops of a hundredth of a millimetre throw most light on, so the smoke before the sun is the brightest.
      const facing=max(dot(way,sky.sunDir),0).toVar(),gilt=pow(facing,5).mul(1.1).add(pow(facing,42).mul(3.4)).add(.42).toVar()
      const sun=sky.sunlight.mul(u.beam.r.add(u.beam.g).add(u.beam.b).mul(.33)).mul(sky.night.oneMinus()).mul(gilt).mul(.3).toVar()
      const open=u.skyFill.mul(.3).add(sky.airTint.mul(.12)).toVar(),breeze=vec2(.8,.37).mul(sky.t.mul(.55)).toVar()
      Loop(STEPS,()=>{
        const next=t.mul(grow).toVar(),span=next.sub(t).toVar(),at=eye.add(way.mul(t.add(span.mul(seed)))).toVar(),off=t.toVar()
        t.assign(next)
        const sea=water(at.xz).toVar()
        If(sea.greaterThan(.01),()=>{
          const y=max(at.y.sub(SEA),0).toVar(),drift=at.xz.sub(breeze).toVar()
          const bank=smoothstep(.4,.62,clouds.grain(vec3(drift.x,sky.t.mul(.5),drift.y).div(BANKS))).toVar()
          // The top of a wisp is in faster air than its foot.
          const lean=vec3(drift.x.sub(y.mul(.55)),y.mul(.34).sub(sky.t.mul(.42)),drift.y.sub(y.mul(.25))).toVar()
          // Where a step is longer than a shred is wide, the shreds would only show the steps.
          const near=smoothstep(3,9,span).oneMinus().toVar(),wisp=clouds.grain(lean.div(WISPS)).toVar()
          If(near.greaterThan(0),()=>{wisp.addAssign(clouds.grain(lean.mul(vec3(1,.6,1)).add(vec3(0,sky.t.mul(-.3),0)).div(SHREDS)).sub(.5).mul(.62).mul(near))})
          const top=bank.mul(bank).mul(5).add(1.3).toVar(),high=y.div(top).toVar(),soft=smoothstep(8,60,span).mul(.12).toVar()
          const body=smoothstep(float(.47).sub(soft),float(.74).add(soft),wisp.add(high.oneMinus().mul(.06))).mul(exp(high.mul(-1.5))).mul(smoothstep(TALL*.6,TALL,y).oneMinus())
          const thick=body.mul(.062).add(exp(high.mul(-3)).mul(.003)).mul(bank.mul(.8).add(.2)).mul(sea).mul(rime)
          // Far banks are thinner than a step is long.
          const kept=exp(thick.mul(min(span,off.mul(.03).add(9))).negate()).toVar()
          const glow=sun.add(open.mul(clamp(high,0,1).mul(.5).add(.6))).toVar()
          if(lamps)If(lamps.level.greaterThan(.004),()=>{
            const near=lamps.near.place(at.xz).toVar(),inner=smoothstep(.98,.84,max(abs(near.x),abs(near.y))).toVar(),wide=lamps.wide.place(at.xz).toVar()
            const pool=lamps.near.read(near,3).rgb.mul(inner).add(lamps.wide.read(wide,1).rgb.mul(inner.oneMinus()).mul(smoothstep(.98,.8,max(abs(wide.x),abs(wide.y)))))
            glow.addAssign(pool.mul(lamps.level).mul(.7))
          })
          light.addAssign(glow.mul(left).mul(kept.oneMinus()))
          left.mulAssign(kept)
        })
      })
      // As far as the air lets the eye see at all.
      const far=exp(from.mul(sky.haze).mul(from).mul(sky.haze).negate())
      light.mulAssign(far)
      left.assign(mix(1,left,far))
    })
    return vec4(light,left)
  })
  return new Pass('Sea smoke',look())
}
