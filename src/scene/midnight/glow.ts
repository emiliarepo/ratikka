import * as T from 'three'
import {flares} from '../../render/flares.js'
import type {Sky} from '../../render/weather.js'
import {SALTS} from './plan.js'
import type {Firelight} from './swell.js'

/** What the rockets light. The strongest one takes the place of the moon, which has its shadows already, the strongest few lie in the water,
 * and all together light the sky, the haze and the open shade. */
export function createGlow(sky:Sky){
  const {sun,fill,u}=sky,held=[sun.color,fill.color,fill.groundColor,u.horizon.value,u.hazeTint.value,u.skyMid.value,u.townLight.value,u.sunside.value].map(value=>({value,own:new T.Color()}))
  let lit=false,strength=0,filled=0
  const way=new T.Vector3(),tint=new T.Color(),powder=new T.Color(1,.9,.76)
  /** Before the sky works out its own light. */
  function restore(){
    flares.live.value=0
    if(!lit)return
    lit=false
    for(const {value,own} of held)value.copy(own)
    sun.intensity=strength
    fill.intensity=filled
  }
  /** After it. */
  function light({chosen,level,strongest,share,town:[r,g,b]}:Firelight,t:number,eye:T.Vector3,height:(x:number,z:number)=>number,open:number){
    restore()
    lit=true
    for(const {value,own} of held)own.copy(value)
    strength=sun.intensity
    filled=fill.intensity
    flares.live.value=strongest.length?1:0
    flares.places.forEach((place,i)=>{
      const one=strongest[i],into=flares.tints[i]
      if(!one){into.set(0,0,0,0);place.set(0,1e5,0,1);return}
      // White in the first instant, like the burst itself.
      const {r,y,now}=one,age=t-r.burst,white=.6*Math.max(0,1-age/.4),[a,b,c]=SALTS[r.salt].map(v=>v+(1-v)*white),k=now*share*open*4.5
      place.set(r.x+r.dx,y-Math.min(40,age*age*2),r.z+r.dz,r.size*Math.min(1,age))
      into.set(a*k,b*k,c*k,0)
    })
    const soft=open/(1+Math.max(r,g,b)*.35)
    for(const [value,by] of [[fill.color,.2],[fill.groundColor,.1],[u.horizon.value,.07],[u.hazeTint.value,.06],[u.skyMid.value,.006],[u.sunside.value,.1],[u.townLight.value,.3]] as const){
      const k=by*soft
      value.setRGB(value.r+r*k,value.g+g*k,value.b+b*k)
    }
    if(!chosen||level<=strength*.8)return
    way.set(chosen.x+chosen.dx-eye.x,Math.max(12,height(chosen.x,chosen.z)+chosen.up-eye.y),chosen.z+chosen.dz-eye.z).normalize()
    way.y=Math.max(way.y,.12)
    sun.position.copy(sun.target.position).addScaledVector(way.normalize(),160)
    const [cr,cg,cb]=SALTS[chosen.salt]
    sun.color.copy(tint.setRGB(cr,cg,cb).lerp(powder,.1))
    sun.intensity=level*2.4*open
  }
  return {restore,light}
}
