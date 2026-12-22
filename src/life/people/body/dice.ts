import {seed} from '../kit.js'

/** Even numbers from 0 to 1, always the same for one id and purpose. */
export function dice(id:number,purpose:number){
  let x=seed(id*7+purpose)
  return ()=>{
    x=(x+0x6d2b79f5)>>>0
    let t=Math.imul(x^x>>>15,1|x)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
type Dice=()=>number
export const pick=<T>(d:Dice,list:readonly T[])=>list[Math.min(list.length-1,Math.floor(d()*list.length))]
/** Pairs of a weight and a value. */
export function draw<T>(d:Dice,list:readonly (readonly [number,T])[]):T{
  let at=d()*list.reduce((n,[w])=>n+w,0)
  for(const [w,v] of list)if((at-=w)<0)return v
  return list[list.length-1][1]
}
