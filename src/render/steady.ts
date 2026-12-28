import {validLevel,levels,lowestStep,startingReduction} from './levels.js'

const FIRST=20000,LONGEST=300000
export interface Settled {
  chosen:number
  steps:number
  wait:number
  poor:boolean
}
export function settled(value:unknown):value is Settled{
  if(typeof value!=='object'||!value)return false
  const {chosen,steps,wait,poor}=value as Partial<Settled>
  return validLevel(chosen)&&validLevel(steps)&&steps<=chosen&&typeof poor==='boolean'&&
    typeof wait==='number'&&wait>=FIRST&&wait<=LONGEST
}

/** Lower the picture one step at a time. Try the next step up after a steady
 * spell, waiting longer each time that step proves too much. */
export function createSteady(apply:(steps:number)=>void,report:(line:string)=>void,save:(state:Settled)=>void,lowest=lowestStep){
  let chosen=-1,steps=0,wait=FIRST,poor=false,rest=5000,slow=0,good=0,since=Infinity
  let elapsed=0
  const gaps:number[]=[]
  function clear(){elapsed=0;gaps.length=0}
  function change(next:number){
    steps=next
    good=slow=0
    poor=false
    apply(steps)
    report(`graphics ${chosen-steps+1}, ${levels[chosen-steps].description}`)
    save({chosen,steps,wait,poor})
  }
  function pause(){
    rest=5000
    slow=good=0
    clear()
  }
  return {
    choose(index:number,last?:unknown){
      if(index===chosen)return
      chosen=index
      const prior=settled(last)&&last.chosen===chosen?last:undefined
      // Earn the extra render targets after a steady ride, even on a cold start.
      steps=Math.min(prior?.steps??startingReduction(index),index-lowest(index))
      wait=prior?.wait??FIRST
      poor=false
      since=Infinity
      pause()
      apply(steps)
    },
    pause,
    frame(gap:number){
      if(!(gap>0)||chosen<0||!levels[chosen].compact)return
      if(gap>3000)return pause()
      if(rest>0){rest-=gap;return}
      since+=gap
      gaps.push(gap)
      elapsed+=gap
      if(elapsed<1000||gaps.length<4)return
      const usual=gaps.sort((a,b)=>a-b)[(gaps.length-1)>>1],passed=elapsed
      clear()
      // A steady 30 is how phones save power. A single hitch is harmless.
      if(usual<=1000/27){
        slow=0
        good+=passed
        if(since!==Infinity&&since>=60000){wait=FIRST;since=Infinity}
        // The extra passes need some headroom. A power cap at 30 is fine
        // once they are on, but leaves no evidence that we can afford them.
        if(steps===1&&levels[chosen].passes>0&&usual>1000/45)good=0
        if(steps&&good>=wait){
          since=0
          change(steps-1)
        }
        return
      }
      good=0
      if(++slow<2&&usual<=1000/15)return
      if(steps<chosen-lowest(chosen)){
        if(since<60000)wait=Math.min(LONGEST,wait*2)
        since=Infinity
        change(steps+1)
      }else if(!poor&&usual>1000/20){
        poor=true
        save({chosen,steps,wait,poor})
      }
    },
  }
}
