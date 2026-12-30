import type {Lapse,Midnight} from '../../core/midnight.js'
import {clamp,mix,smooth} from '../../core/route.js'
import {BARE} from '../../render/clouds.js'
import type {Turning} from '../../render/passing.js'
import {Lots,Plan,busy,nightOf,sinceMidnight,EARLY,GONE,OVER,type Ground,type Rocket,type When} from './plan.js'

/** The other tools of the night need a height for the place that a rocket leaves. */
export interface Town extends Ground {height(x:number,z:number):number|undefined}
/** Seconds for which people look at one burst, and until they give up on a sky without a new one. */
const HOLD=1.6,PATIENCE=2.5

/** Reads the number of lamps of every block, as `lamps.rc` has them: where people live there is light. The lamps show where the streets are, too. */
export function homesOf(raw:unknown):Pick<Ground,'homes'>&Required<Pick<Ground,'street'>>{
  const {tile,step,tiles}=raw as {tile:number;step:number;tiles:Readonly<Record<string,readonly number[]>>}
  const at=(x:number,z:number)=>tiles[Math.floor(x/tile)+'_'+Math.floor(z/tile)]
  return {
    homes:(x,z)=>clamp((at(x,z)?.length??0)/5/28,0,1),
    street(x,z,roll){
      const lamps=at(x,z)
      if(!lamps?.length)return
      // Beside a lamp. The places along x are written as steps from one to the next.
      const n=Math.floor(roll*lamps.length/5)*5
      let along=0
      for(let i=1;i<=n+1;i+=5)along+=lamps[i]
      return [Math.floor(x/tile)*tile+along*step+2,Math.floor(z/tile)*tile+lamps[n+3]*step+2]
    },
  }
}

/** How far the clouds of a fair night have gone, from 0 to 1. A salute needs a clear sky, and its own smoke is all that hangs in it. */
export const clearing=(t:number)=>smooth((t-EARLY+600)/600)*(1-smooth((t-OVER)/3000))
/** The sky of such a night. Rain, snow and a closed deck stay as they are. */
export function clearSky(look:Turning,share:number):Turning{return share>0&&look.fair&&look.cloud>BARE?{...look,cloud:mix(look.cloud,BARE,share)}:look}

/** The night when the whole town sends up rockets: whether it is on, its plan, and what everybody looks at. */
export function createMidnight(town:Town,history:unknown,save:(memory:unknown)=>void,/** Metres to the farthest show. */sea=0){
  const lots=new Lots(history,save)
  let plan=new Plan(town),looked:Rocket|undefined,since=0,seen=0,t=NaN,clear=0
  let burst:Midnight['burst'],now:Midnight|undefined
  return {
    lots,
    /** The plan of this night, for all who draw or sound it. */
    get plan(){return plan},
    /** Seconds after midnight, or undefined while no rocket flies in any part of this night. */
    get t(){return now?t:undefined},
    /** How far the clouds are gone tonight. */
    get clear(){return clear},
    /** What life in the street and aboard gets to know, or nothing. */
    get now(){return now},
    reset(){
      lots.reset()
      looked=burst=now=undefined
      seen=0
    },
    /** Call once a frame, before life in the street. `outdoors` is whether anybody could see the sky. The night in fifteen seconds
     * has a pace of its own for the rockets, `lapse`. */
    update(when:When,eye:{x:number;z:number},dt:number,outdoors:boolean,lapse?:Lapse){
      const before=t
      t=lapse?lapse.t:sinceMidnight(when.clock)
      // While the clock rushes past, nobody can follow a rocket.
      const rushes=Math.abs(t-before)>Math.max(.5,dt*20)
      const night=nightOf(lapse?.clock??when.clock)
      if(lapse){
        if(plan.night!==night)plan=new Plan(town,night)
        plan.prepare(eye.x,eye.z,sea)
      }
      const on=!!lapse||lots.on(when)
      clear=on?clearing(t):0
      if(rushes||t<EARLY||t>GONE||!on){now=burst=looked=undefined;return}
      if(plan.night!==night)plan=new Plan(town,night)
      if(t<900)plan.prepare(eye.x,eye.z,sea)
      if(t<before)looked=burst=undefined
      if(!looked||t-since>HOLD){
        const next=plan.brightest(t,eye.x,eye.z)
        if(next&&next.id!==looked?.id){
          looked=next
          since=t
          burst={x:next.x+next.dx,y:(town.height(next.x,next.z)??0)+next.up,z:next.z+next.dz}
        }else if(t-since>PATIENCE&&!next)looked=burst=undefined
      }
      const full=busy(t)
      now={busy:full,burst}
      // It counts as seen after some seconds under a full sky.
      if(outdoors&&full>.3&&(seen+=dt)>4)lots.saw()
    },
  }
}
export type MidnightNight=ReturnType<typeof createMidnight>
