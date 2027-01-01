import {ultraShare} from './levels.js'

/** The shares of the points of the screen, along each side, that Ultra can draw. The pictures before make up for the rest, see optics/rebuild.ts. */
export const SHARES=[ultraShare,2/3,.6,.5] as const
/** Milliseconds from picture to picture. Above the first, Ultra draws fewer points. Below the second there is room for more. */
const SLOW=25,ROOM=17.6
/** What fewer points must win back, or the card is not what the picture waits for. */
const HELPS=.95
/** Milliseconds without a look at the pace: after a change, and between two attempts that came to nothing. */
const AFTER=600,FIRST=20000,LONGEST=600000

/** Draws fewer points while the pictures take too long, as in the rain at night, and all of them again once there is room. */
export function createPoints(apply:(share:number)=>void){
  let on=true,step=0,rest=AFTER,slow=0,good=0,wait=FIRST,elapsed=0,whole=0,since=Infinity
  const gaps:number[]=[]
  const clear=()=>{elapsed=gaps.length=0}
  function go(next:number,then=AFTER){
    step=next
    rest=then
    slow=good=0
    clear()
    apply(SHARES[step])
  }
  function pause(){
    rest=Math.max(rest,AFTER)
    slow=good=0
    clear()
  }
  return {
    pause,
    /** For films and measurements: all points, whatever they take. */
    hold(){
      on=false
      if(step)go(0)
    },
    frame(gap:number){
      if(!on||!(gap>0))return
      // A street that loads or a page that slept says nothing about the card.
      if(gap>1000)return pause()
      if(rest>0){rest-=gap;return}
      since+=gap
      gaps.push(gap)
      elapsed+=gap
      if(elapsed<1000||gaps.length<8)return
      gaps.sort((a,b)=>a-b)
      // A single hitch does not count.
      const most=gaps.slice(0,Math.ceil(gaps.length*.9)),usual=most.reduce((sum,g)=>sum+g,0)/most.length
      clear()
      if(usual>SLOW){
        good=0
        if(++slow<(step?1:2))return
        if(!step)whole=usual
        if(step<SHARES.length-1){
          // All points were too many again, so ask later the next time.
          if(!step&&since<60000)wait=Math.min(LONGEST,wait*2)
          since=Infinity
          go(step+1)
        }else if(usual>whole*HELPS){
          go(0,wait)
          wait=Math.min(LONGEST,wait*2)
        }
        return
      }
      slow=0
      if(since!==Infinity&&since>=60000){wait=FIRST;since=Infinity}
      if(!step)return
      good=usual<ROOM?good+1000:0
      if(good<wait)return
      if(step===1)since=0
      go(step-1)
    },
  }
}
