import type {Level} from './levels.js'
import {Vector3} from 'three'
import {clamp} from '../core/route.js'
import type {Ground} from '../town/ground/spatial.js'
import {surface as junatieSurface} from '../town/places/junatie/surface.js'

type Roofs = Pick<Ground,'junatie'> & {
  levels: {at(x:number,z:number):{y:number}|null;secondary(x:number,z:number):{y:number}|null}
}

export interface Lighting {
  balanced?:boolean
  post:boolean
  /** The light pass has the grid of bounced light, and with it an eye that opens and closes. */
  eye?:boolean
  /** Without that eye: how much of the ground ahead lies in the sun, followed as slowly as an eye would. */
  sunlit?:number
  cover:number
  adaptation:number
}

// Ask about the upper surface independently of the player's level. The normal
// walking query deliberately selects the street below Junatie at a fresh spawn.
export function roofAt(ground:Roofs,x:number,y:number,z:number){
  const above=y+.8
  if((ground.levels.secondary(x,z)?.y??y)>above)return 1
  if((ground.levels.at(x,z)?.y??y)>above)return 1
  if(ground.junatie){
    // Junatie returns a surface only within 1.25 m of a supplied height.
    for(let h=y+2;h<y+12;h+=2.4){
      if((junatieSurface(ground.junatie,x,z,h)?.y??y)>above)return 1
    }
  }
  return 0
}

// A broad entrance transition keeps the scene stable at the edge of a slab.
// The eye adapts more slowly than the rain drops out. No pixel readback or
// screen-average metering that would turn a sunlit exit into a white flash.
export function createLighting(ground:Roofs,current:()=>Level,supported:boolean,grid=supported,sunlit?:(eye:Vector3)=>number){
  const last=new Vector3()
  const profile:Lighting={post:false,cover:0,adaptation:0}
  let active=false,roof=0
  return function lighting(eye:Vector3,dt:number,poster=false):Lighting|undefined{
    const level=current()
    if(poster){
      active=false
      return
    }
    const distance=last.distanceToSquared(eye)
    const cut=!active||distance>12**2
    if(cut||distance>.25**2){
      const {x,y,z}=eye
      let total=roofAt(ground,x,y,z)*4
      for(const d of [-3,-1.5,1.5,3]){
        total+=roofAt(ground,x+d,y,z)+roofAt(ground,x,y,z+d)
      }
      roof=total/12
      last.copy(eye)
    }
    active=true
    profile.balanced=level.lighting==='balanced'
    profile.post=supported&&level.passes>=2
    profile.eye=profile.post&&grid
    const elapsed=clamp(dt,0,.2)
    if(!profile.eye&&sunlit){
      const now=sunlit(eye)
      profile.sunlit=cut||profile.sunlit===undefined?now:profile.sunlit+(now-profile.sunlit)*(1-Math.exp(-.8*elapsed))
    }
    profile.cover+=(roof-profile.cover)*(cut?1:1-Math.exp(-18*elapsed))
    const delta=roof-profile.adaptation
    const rate=delta>0?1.6:3.8
    profile.adaptation+=delta*(cut?1:1-Math.exp(-rate*elapsed))
    return profile
  }
}
