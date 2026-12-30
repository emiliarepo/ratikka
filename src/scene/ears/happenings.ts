import {lasts,type Thing} from '../../audio/engine/things.js'
import type {Spot} from './survey.js'

/** Something that was seen to happen. `at` may move on, and its sound goes with it. */
export interface Happening {id:number;type:Thing;at:Readonly<Spot>;strong:number;left:number;long:number;pace:number;
  /** In the car that the ears are in. */
  aboard:boolean
  /** Of the player's own car, under its floor or on its roof. */
  own:boolean}
/** How it went, apart from how strong it was. */
export interface Manner {long?:number;pace?:number;aboard?:boolean;own?:boolean}
/** The most that are remembered at once. The weakest gives way. */
const MOST=8

/** What was seen in this step and has a sound. Whoever draws it says so, and the ears take it from here in the same step. */
export class Happenings{
  readonly now:Happening[]=[]
  /** How many there have been of each kind. */
  readonly counts:Partial<Record<Thing,number>>={}
  private made=0
  readonly add=(type:Thing,at:Readonly<Spot>,strong:number,{long=0,pace=0,aboard=false,own=false}:Manner={})=>{
    this.counts[type]=(this.counts[type]??0)+1
    const {now}=this
    if(now.length>=MOST){
      const weakest=now.reduce((a,b)=>b.strong<a.strong?b:a)
      if(weakest.strong>=strong)return
      now.splice(now.indexOf(weakest),1)
    }
    now.push({id:++this.made,type,at,strong,left:lasts[type],long,pace,aboard,own})
  }
  pass(dt:number){
    const {now}=this
    for(let i=now.length-1;i>=0;i--)if((now[i].left-=dt)<=0)now.splice(i,1)
  }
  clear(){this.now.length=0}
}
export type Happen=Happenings['add']
