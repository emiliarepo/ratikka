import * as T from 'three'
import {flares} from '../../render/flares.js'
import type {Sky} from '../../render/weather.js'
import {SALTS,golden} from './plan.js'
import {smooth} from '../../core/route.js'
import type {Firelight} from './swell.js'

/** What a willow throws on the snow. */
const GOLDEN=[1,.58,.17] as const
/** From this share of the moon's strength on a burst stands in for it, and over so much more it reaches its own. */
const TAKES=.8,GROWS=.25

/** Keeps the light that the sky has worked out, so that something brighter can stand in for a while. */
export function createHold({sun,fill,u}:Sky){
  const held=[sun.color,fill.color,fill.groundColor,u.horizon.value,u.hazeTint.value,u.skyMid.value,u.skyTop.value,u.townLight.value,u.sunside.value,u.cloudShade.value,u.vault.value,u.shaded.value,u.open.value].map(value=>({value,own:new T.Color()}))
  const place=new T.Vector3(),kept={
    lit:false,strength:0,filled:0,
    /** Before the sky works out its own light. */
    restore(){
      if(!kept.lit)return
      kept.lit=false
      for(const {value,own} of held)value.copy(own)
      sun.intensity=kept.strength
      fill.intensity=kept.filled
      sun.position.copy(place)
    },
    /** After it. */
    hold(){
      kept.restore()
      kept.lit=true
      for(const {value,own} of held)own.copy(value)
      kept.strength=sun.intensity
      kept.filled=fill.intensity
      place.copy(sun.position)
    },
  }
  return kept
}

/** What the rockets light. The strongest one takes the place of the moon, which has its shadows already, the strongest few lie in the water,
 * and all together light the sky, the haze and the open shade. */
export function createGlow(sky:Sky){
  const {sun,fill,u}=sky,held=createHold(sky)
  const way=new T.Vector3(),tint=new T.Color(),powder=new T.Color(1,.9,.76)
  /** Before the sky works out its own light. */
  function restore(){
    flares.live.value=0
    held.restore()
  }
  /** The sea and its ice, and what stands far away, take their light as two numbers that the sky has worked out before. Without this the floes
   * lay blue below a sky full of gold. Nothing of it counts as sun, which would draw a path on the water to where the sun is. */
  function wide(down:number){
    u.shaded.value.copy(fill.color).multiplyScalar(fill.intensity/Math.PI).add(tint.copy(sun.color).multiplyScalar(sun.intensity*down/Math.PI))
    u.open.value.copy(u.shaded.value)
  }
  /** After it. */
  function light({chosen,level,gold,strongest,town:[r,g,b]}:Firelight,t:number,eye:T.Vector3,height:(x:number,z:number)=>number,open:number,/** From 0 to 1, how much of the plain night the eye gives up for the fire. */black:number){
    held.hold()
    flares.live.value=strongest.length?1:0
    flares.places.forEach((place,i)=>{
      const one=strongest[i],into=flares.tints[i]
      if(!one){into.set(0,0,0,0);place.set(0,1e5,0,1);return}
      // White in the first instant, like the burst itself.
      // A small one far away leaves no pillar of light in the water.
      const {r,y,now,near}=one,age=t-r.burst,white=.6*Math.max(0,1-age/.4),[a,b,c]=SALTS[r.salt].map(v=>v+(1-v)*white),k=now*open*4.5*Math.min(1,near*13)
      place.set(r.x+r.dx,y-Math.min(40,age*age*2),r.z+r.dz,r.size*Math.min(1,age))
      into.set(a*k,b*k,c*k,0)
    })
    // Beside fire the sky is black. The light goes to all that can catch it: smoke, snow, water and walls.
    for(const colour of [u.horizon.value,u.skyMid.value,u.skyTop.value])colour.multiplyScalar(1-.62*black)
    u.hazeTint.value.multiplyScalar(1-.45*black)
    const soft=open/(1+Math.max(r,g,b)*.35)
    for(const [value,by] of [[fill.color,.2],[fill.groundColor,.04],[u.horizon.value,.012],[u.hazeTint.value,.025],[u.sunside.value,.02],[u.townLight.value,.12]] as const){
      const k=by*soft
      value.setRGB(value.r+r*k,value.g+g*k,value.b+b*k)
    }
    // The gold belongs to the whole sky and not to the one burst that throws the shadows. All that lies under it turns gold, and what is left of the blue
    // night goes. Tied to that burst, the ice was blue for a moment each time another took its place.
    if(gold)for(const colour of [fill.color,fill.groundColor])colour.setRGB(colour.r,colour.g*(1-.18*gold),colour.b*(1-.6*gold))
    // Snow lies open to all of the sky and throws back more of it than a wall.
    const own=chosen?level:0,[cr,cg,cb]=chosen&&!golden(chosen)?SALTS[chosen.salt]:GOLDEN,snow=open*.42*(1+gold*.5),under=Math.max(0,gold-(chosen&&golden(chosen)?own:0))
    fill.color.setRGB(fill.color.r+(cr*own+GOLDEN[0]*under)*snow,fill.color.g+(cg*own+GOLDEN[1]*under)*snow,fill.color.b+(cb*own+GOLDEN[2]*under)*snow)
    // One light cannot stand in two places, so the moon goes out before a burst takes over, and comes back from nothing.
    const moon=held.strength*TAKES
    if(!chosen||own<=moon){
      if(own>0)sun.intensity*=1-smooth(own/moon)
      wide(0)
      return
    }
    way.set(chosen.x+chosen.dx-eye.x,Math.max(12,height(chosen.x,chosen.z)+chosen.up-eye.y),chosen.z+chosen.dz-eye.z).normalize()
    way.y=Math.max(way.y,.12)
    sun.position.copy(sun.target.position).addScaledVector(way.normalize(),160)
    sun.color.copy(tint.setRGB(cr,cg,cb).lerp(powder,.14))
    sun.intensity=level*open*smooth((level-moon)/GROWS)
    wide(way.y)
  }
  return {restore,light}
}
