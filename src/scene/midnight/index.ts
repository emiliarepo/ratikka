import type {Lapse,Midnight,Party} from '../../core/midnight.js'
import {clamp,mix,smooth} from '../../core/route.js'
import {BARE} from '../../render/clouds.js'
import type {Turning} from '../../render/passing.js'
import {Lots,Plan,fullness,nightOf,sinceMidnight,EARLY,GONE,OVER,type Ground,type Rocket,type When} from './plan.js'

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

/** How far a town is up that would be asleep on other nights, from 0 to 1. Lamps come on over the last hour of the year, and people go to bed until three. */
export const vigil=(t:number)=>smooth((t+2400)/1800)*(1-smooth((t-2400)/7200))
/** Of all homes, those with a lamp behind a window on such a night: about twice as many as on others. `usual` is what the hour has. */
const UP=.76
export const homesUp=(usual:number,share:number)=>mix(usual,Math.max(usual,UP),share)
/** How many of those who live there stand outside, from 0 to 1: from ten to midnight until half past. */
export const outside=(t:number)=>smooth((t+600)/480)*(1-smooth((t-900)/900))
/** Metres along a square in which all look at the same burst. */
const CROWD=96

/** The night when the whole town sends up rockets: whether it is on, its plan, and what everybody looks at. */
export function createMidnight(town:Town,history:unknown,save:(memory:unknown)=>void,/** Metres to the farthest show. */sea=0){
  const lots=new Lots(history,save)
  let plan=new Plan(town),looked:Rocket|undefined,since=0,seen=0,t=NaN,clear=0,up=0
  let burst:Midnight['burst'],now:Midnight|undefined
  // Everybody of a corner looks at the same one, and it is looked up once for all of them.
  const views=new Map<number,{since:number;place:Midnight['burst']}>()
  const party:Party={
    crowd:(x,z)=>outside(t)*(town.water(x,z)?0:town.homes(x,z)??0),
    brightest(x,z){
      const i=Math.floor(x/CROWD),k=Math.floor(z/CROWD),key=(i+65536)*131072+k+65536,known=views.get(key)
      if(known&&t>=known.since&&t-known.since<HOLD)return known.place
      const r=plan.brightest(t,(i+.5)*CROWD,(k+.5)*CROWD),place=r&&{x:r.x+r.dx,y:(town.height(r.x,r.z)??0)+r.up,z:r.z+r.dz}
      if(views.size>200)views.clear()
      views.set(key,{since:t,place})
      return place
    },
  }
  return {
    lots,
    /** The plan of this night, for all who draw or sound it. */
    get plan(){return plan},
    /** Seconds after midnight, or undefined while no rocket flies in any part of this night. */
    get t(){return now?t:undefined},
    /** How far the clouds are gone tonight. */
    get clear(){return clear},
    /** How far the homes are up that sleep on other nights. */
    get up(){return up},
    /** What life in the street and aboard gets to know, or nothing. */
    get now(){return now},
    reset(){
      lots.reset()
      looked=burst=now=undefined
      seen=up=0
      views.clear()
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
      up=on?vigil(sinceMidnight(when.clock)):0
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
      const full=fullness(t)
      now={busy:full,burst,party}
      // It counts as seen after some seconds under a full sky.
      if(outdoors&&full>.3&&(seen+=dt)>4)lots.saw()
    },
  }
}
export type MidnightNight=ReturnType<typeof createMidnight>
