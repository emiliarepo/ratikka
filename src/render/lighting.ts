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
  /** On Ultra, how far a bridge hangs over the eye. Daylight still comes in from its sides, so it is no `cover` there. */
  decked?:number
  /** How far the eye is in a tunnel, from 0 to 1. Unlike `below` it leaves the street alone, which may still show in the mouth. */
  tunnel?:number
  adaptation:number
}

/** Whether a bridge for a street or a path hangs over a place, as 1 or 0. */
function bridgeAt(ground:Pick<Roofs,'levels'>,x:number,y:number,z:number){
  return (ground.levels.secondary(x,z)?.y??y)>y+.8||(ground.levels.at(x,z)?.y??y)>y+.8?1:0
}

// Ask about the upper surface independently of the player's level. The normal
// walking query deliberately selects the street below Junatie at a fresh spawn.
export function roofAt(ground:Roofs,x:number,y:number,z:number){
  const above=y+.8
  if(bridgeAt(ground,x,y,z))return 1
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
export function createLighting(ground:Roofs,current:()=>Level,supported:boolean,grid=supported,sunlit?:(eye:Vector3)=>number,
                               /** Whether a place is in a tunnel that the map knows, however thin the ground on it is. */roofed?:(at:Pick<Vector3,'x'|'y'|'z'>)=>boolean,
                               /** On Ultra, whether a railway deck hangs over a place, as 1 or 0. */decked?:(x:number,y:number,z:number)=>number){
  const last=new Vector3()
  const profile:Lighting&{tunnel:number}={post:false,cover:0,tunnel:0,adaptation:0}
  let active=false,deck=0,lined=0,bridge=0
  /** The share of the places around the eye that lie under something, so that the light changes softly at its edge. What falls into a cab
   * comes in through the windscreen: it returns as soon as the `glass` is out from under a roof, and all of it once the driver is. */
  const share=({x,y,z}:Vector3,under:(x:number,y:number,z:number)=>number,glass?:Vector3)=>{
    if(glass){
      let total=0
      for(let i=.5;i<8;i++)total+=under(x+(glass.x-x)*i/8,y+(glass.y-y)*i/8,z+(glass.z-z)*i/8)
      return total/8
    }
    let total=under(x,y,z)*4
    for(const d of [-3,-1.5,1.5,3])total+=under(x+d,y,z)+under(x,y,z+d)
    return total/12
  }
  /** `metro` is how far the Metro knows itself in a tunnel, from 0 to 1, and `glass` is where the windscreen stands before a driver. */
  return function lighting(eye:Vector3,dt:number,poster=false,metro=0,glass?:Vector3):Lighting|undefined{
    const level=current()
    if(poster){
      active=false
      return
    }
    const distance=last.distanceToSquared(eye)
    const cut=!active||distance>12**2
    if(cut||distance>.25**2){
      deck=share(eye,(x,y,z)=>decked&&bridgeAt(ground,x,y,z)?0:roofAt(ground,x,y,z),glass)
      lined=roofed?share(eye,(x,y,z)=>Number(roofed({x,y,z})),glass):0
      bridge=decked?share(eye,(x,y,z)=>bridgeAt(ground,x,y,z)||decked(x,y,z),glass):0
      last.copy(eye)
    }
    active=true
    const tunnel=Math.max(metro,lined),roof=Math.max(deck,tunnel)
    profile.balanced=level.lighting==='balanced'
    profile.post=supported&&level.passes>=2
    profile.eye=profile.post&&grid
    const elapsed=clamp(dt,0,.2)
    if(!profile.eye&&sunlit){
      const now=sunlit(eye)
      profile.sunlit=cut||profile.sunlit===undefined?now:profile.sunlit+(now-profile.sunlit)*(1-Math.exp(-.8*elapsed))
    }
    const near=cut?1:1-Math.exp(-18*elapsed)
    profile.cover+=(roof-profile.cover)*near
    if(decked)profile.decked=(profile.decked??0)+(bridge-(profile.decked??0))*near
    profile.tunnel+=(tunnel-profile.tunnel)*near
    const delta=roof-profile.adaptation
    const rate=delta>0?1.6:3.8
    profile.adaptation+=delta*(cut?1:1-Math.exp(-rate*elapsed))
    return profile
  }
}
