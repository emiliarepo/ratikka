import * as T from 'three'
import {clamp,smooth} from '../../core/route.js'
import {flares} from '../../render/flares.js'
import type {Sky} from '../../render/weather.js'
import {SALTS,type Rocket} from './plan.js'

/** How bright a burst is at an age, from 0 to 1. It swells and fades, and never switches. */
export function shining({burst,burn,kind}:Pick<Rocket,'burst'|'burn'|'kind'>,t:number){
  const age=t-burst
  if(age<=0||age>=burn)return 0
  return smooth(age/.14)*(1-age/burn)**(kind==='willow'?1.6:1.1)
}
/** How much of its light arrives. */
const strengthOf=(r:Rocket,away:number)=>(r.size/22)**1.75*(75/Math.max(45,away))**2*(r.kind==='comet'?.12:r.kind==='salute'?1.2:1)
/** Seconds in which the light of the whole town follows. Slow enough for eyes that suffer from flicker. */
const TOWN=.45,CALM=1.6

/** What the rockets light. The strongest one takes the place of the moon, which has its shadows already, and all others together light the
 * sky, the haze and the open shade. */
export function createGlow(sky:Sky){
  const {sun,fill,u}=sky,held=[sun.color,fill.color,fill.groundColor,u.horizon.value,u.hazeTint.value,u.skyMid.value,u.townLight.value,u.sunside.value].map(value=>({value,own:new T.Color()}))
  let lit=false,strength=0,filled=0,chosen:Rocket|undefined,level=0
  const town=new T.Color(),sum=new T.Color(),way=new T.Vector3(),tint=new T.Color(),powder=new T.Color(1,.9,.76)
  const mirrored:{r:Rocket;got:number}[]=[]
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
  function light(flying:readonly (Rocket|undefined)[],t:number,dt:number,eye:T.Vector3,height:(x:number,z:number)=>number,open:number,calm:boolean){
    restore()
    lit=true
    for(const {value,own} of held)own.copy(value)
    strength=sun.intensity
    filled=fill.intensity
    let best:Rocket|undefined,most=0
    mirrored.length=0
    sum.setRGB(0,0,0)
    for(const r of flying){
      if(!r)continue
      const now=shining(r,t)
      if(!now)continue
      const away=Math.hypot(r.x+r.dx-eye.x,r.up,r.z+r.dz-eye.z),got=strengthOf(r,away)
      if(got>most&&t-r.burst<r.burn*.5){most=got;best=r}
      if(now>.02&&r.size>20&&away<4000)mirrored.push({r,got:now*r.size/(away+200)})
      const [a,b,c]=SALTS[r.salt],share=now*Math.min(1,got)*.5+now*r.size*r.size/(away+500)**2*.6
      sum.r+=a*share;sum.g+=b*share;sum.b+=c*share
    }
    // The strongest ones lie in the water as well.
    mirrored.sort((a,b)=>b.got-a.got)
    flares.live.value=mirrored.length?1:0
    flares.places.forEach((place,i)=>{
      const one=mirrored[i],tint=flares.tints[i]
      if(!one){tint.set(0,0,0,0);place.set(0,1e5,0,1);return}
      // White in the first instant, like the burst itself.
      const {r}=one,age=t-r.burst,white=.6*Math.max(0,1-age/.4),[a,b,c]=SALTS[r.salt].map(v=>v+(1-v)*white),now=shining(r,t)*open*4.5
      place.set(r.x+r.dx,height(r.x,r.z)+r.up-Math.min(40,age*age*2),r.z+r.dz,r.size*Math.min(1,age))
      tint.set(a*now,b*now,c*now,0)
    })
    // One burst at a time throws the shadows. Another takes over when this one is nearly out.
    const own=chosen?shining(chosen,t):0,mine=chosen?Math.min(1.6,strengthOf(chosen,Math.hypot(chosen.x+chosen.dx-eye.x,chosen.up,chosen.z+chosen.dz-eye.z))):0
    const next=best&&best!==chosen&&most>mine*(own<.3?.4:2.5),aim=next?0:mine*own
    level+=clamp(aim-level,-dt*(calm?1.5:5),dt*(calm?2:9))
    if(next&&level<.06){chosen=best;level=0}
    const ease=1-Math.exp(-dt/(calm?CALM:TOWN))
    town.lerp(sum,dt?ease:0)
    const {r,g,b}=town,all=Math.max(r,g,b),soft=open*Math.min(1,1/(1+all*.35))
    for(const [value,by] of [[fill.color,.2],[fill.groundColor,.1],[u.horizon.value,.07],[u.hazeTint.value,.06],[u.skyMid.value,.006],[u.sunside.value,.1],[u.townLight.value,.3]] as const){
      const k=by*soft
      value.setRGB(value.r+r*k,value.g+g*k,value.b+b*k)
    }
    if(chosen&&level>strength*.8){
      const y=height(chosen.x,chosen.z)+chosen.up
      way.set(chosen.x+chosen.dx-eye.x,Math.max(12,y-eye.y),chosen.z+chosen.dz-eye.z).normalize()
      way.y=Math.max(way.y,.12)
      sun.position.copy(sun.target.position).addScaledVector(way.normalize(),160)
      const [a,b,c]=SALTS[chosen.salt]
      sun.color.copy(tint.setRGB(a,b,c).lerp(powder,.1))
      sun.intensity=level*2.4*open
    }
  }
  return {restore,light}
}
