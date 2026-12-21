import {FAST,LINK,LIT,ONEWAY,UNMARKED,type Section,type Street} from './record.js'

export interface Lanes {
  // Distances right of the drawn line. The first and last bound the running lanes.
  lines:number[]
  // Index in lines of the line between opposing directions.
  centre?:number
}
const TERTIARY=4,SECONDARY=5,TRUNK=7,MOTORWAY=8

export const motorway=(s:Street)=>s.rank===MOTORWAY||s.rank===TRUNK&&!!(s.flags&FAST)
export const edgeLines=(s:Street)=>s.rank===MOTORWAY||s.rank===TRUNK||
  s.rank>=TERTIARY&&s.rank<TRUNK&&s.speed>=60
export const kerbed=(s:Street)=>!(s.flags&FAST)&&s.rank<TRUNK&&s.speed<=50&&!!(s.flags&LIT)
export const marked=(s:Street)=>!(s.flags&UNMARKED)&&s.rank!==9&&
  (s.rank>=TERTIARY||s.rank===3&&s.speed>=50&&s.lanes>=2)

// A Finnish motorway keeps its wide hard shoulder on the right.
export function lanes(s:Street,at:Section):Lanes{
  const width=at.left+at.right,n=Math.max(1,Math.round(s.lanes))
  const fast=motorway(s)&&!(s.flags&LINK)
  let pitch:number,first:number
  if(fast&&s.flags&ONEWAY){
    pitch=Math.min(3.5,(width-1.1)/n)
    first=Math.min(.8,(width-pitch*n)*.35)
  }else{
    const spare=s.rank>=SECONDARY||n>2?.5:0
    pitch=Math.min(n>2||s.flags&ONEWAY?3.6:9,(width-spare)/n)
    first=(width-pitch*n)/2
  }
  const lines=Array.from({length:n+1},(_,i)=>first+i*pitch-at.left)
  const back=n-Math.round(s.forward)
  // Traffic keeps right, so the lanes against this line's direction come first.
  return s.flags&ONEWAY||back<1||back>=n?{lines}:{lines,centre:back}
}

// Metres painted and skipped. Traffic signs change the pattern above 60 km/h.
export const dashes=(s:Street):[number,number]=>s.speed>60?[3,9]:[1,3]
