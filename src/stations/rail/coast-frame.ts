import type {Point} from '../../render/mesh.js'
import type {CoastStation,Spot} from './coast-plan.js'

/** Places at a station in metres along one line of the map and to the right of it, seen on a map with north up.
 * Plans are easier to read and check this way than in city coordinates. */
export function placing([x,z]:readonly [number,number],[tx,tz]:readonly [number,number]){
  const l=Math.hypot(tx,tz),u=tx/l,v=tz/l,round=(n:number)=>Math.round(n*100)/100
  const at=(a:number,b:number):readonly [number,number]=>[round(x+a*u-b*v),round(z+a*v+b*u)]
  return {at,
    /** A corner of a room. */
    corner:(a:number,b:number,y:number):Point=>{const [e,s]=at(a,b);return [e,y,s]},
    spot:(a:number,b:number,y:number):readonly [number,number,number]=>[...at(a,b),y],
    block:(a:readonly [number,number],b:readonly [number,number],low:number,high:number,width:number,colour?:number)=>
      ({line:[at(...a),at(...b)] as const,low,high,width,...colour!==undefined&&{colour}}),
    /** The blue letters of the parts of a train. Those on posts of their own say how high the ground is. */
    letters:(rows:readonly (readonly [letter:string,a:number,b:number,y:number,ground?:number])[]):NonNullable<CoastStation['signs']>=>
      rows.map(([text,a,b,y,ground])=>({at:[...at(a,b),y],towards:at(a-10,b),width:.6,square:true,text,...ground!==undefined&&{ground}})),
    /** Along a line, in parts that each keep to the height of the platform beside them. */
    beside:(from:number,to:number,b:number,part=30):(readonly [Spot,Spot])[]=>{
      const n=Math.max(1,Math.ceil((to-from)/part)),end=(i:number)=>at(from+(to-from)*i/n,b)
      return Array.from({length:n},(_,i)=>[end(i),end(i+1)] as const)
    }}
}
