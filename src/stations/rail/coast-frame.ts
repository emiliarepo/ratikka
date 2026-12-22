import type {Point} from '../../render/mesh.js'

/** Places at a station in metres along one line of the map and to the right of it, seen on a map with north up.
 * Plans are easier to read and check this way than in city coordinates. */
export function placing([x,z]:readonly [number,number],[tx,tz]:readonly [number,number]){
  const l=Math.hypot(tx,tz),u=tx/l,v=tz/l,round=(n:number)=>Math.round(n*100)/100
  const at=(a:number,b:number):readonly [number,number]=>[round(x+a*u-b*v),round(z+a*v+b*u)]
  return {at,
    /** A corner of a room. */
    corner:(a:number,b:number,y:number):Point=>{const [e,s]=at(a,b);return [e,y,s]},
    spot:(a:number,b:number,y:number):readonly [number,number,number]=>[...at(a,b),y],
    block:(a:readonly [number,number],b:readonly [number,number],low:number,high:number,width:number,colour:number)=>
      ({line:[at(...a),at(...b)] as const,low,high,width,colour})}
}
