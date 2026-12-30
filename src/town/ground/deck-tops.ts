import {bridgeStreets} from '../bridges/street.js'
import type {Street} from '../streets/roads/record.js'
import {bridgeLevel,project,type Bridge,type Crossing,type Levels} from './spatial.js'

/** A deck seen from straight above. */
export interface DeckTop {
  outline:readonly (readonly [x:number,z:number])[]
  level(x:number,z:number):number
  /** The carriageways that no tile holds, in the coordinates of the city. */
  streets:readonly Street[]
}

const tops=new WeakMap<object,DeckTop>()
function topOf(d:Crossing|Bridge):DeckTop{
  if('axis' in d)return {outline:d.outline,level:(x,z)=>bridgeLevel(d.axis,x,z),streets:[]}
  const {points,left,right}=d,side=(r:number)=>points.map(([x,,z,u,v]):[number,number]=>[x-v*r,z+u*r])
  return {outline:[...side(right),...side(-left).reverse()],streets:bridgeStreets(d),level(x,z){
    let best=points[0][1],miss=Infinity
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],t=Math.min(1,Math.max(0,project(x,z,a,b).t))
      const off=(a[0]+t*(b[0]-a[0])-x)**2+(a[2]+t*(b[2]-a[2])-z)**2
      if(off<miss){miss=off;best=a[1]+t*(b[1]-a[1])}
    }
    return best
  }}
}
/** The decks within `reach` metres to each side of a place. */
export function deckTops(levels:Pick<Levels,'spans'>,x:number,z:number,reach:number){
  return [...levels.spans(x,z,reach)].map(d=>{
    let top=tops.get(d)
    if(!top)tops.set(d,top=topOf(d))
    return top
  })
}
