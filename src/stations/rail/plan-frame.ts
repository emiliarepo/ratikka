import type {CoastStation,Spot} from './coast-plan.js'

type Flat=readonly [x:number,z:number]
type Pair=readonly [along:number,north:number]

/** Measure a station along its platforms from east to west, and to the north across them. */
export function planFrame(origin:Flat,[tx,tz]:Flat){
  const place=([along,north]:Pair):[x:number,z:number]=>[origin[0]+tx*along-tz*north,origin[1]+tz*along+tx*north]
  const spot=(at:Pair,y:number):[x:number,z:number,y:number]=>[...place(at),y]
  return {place,spot,
    /** A corner of a room. */
    corner:(along:number,north:number,y:number):[number,number,number]=>{const [x,z]=place([along,north]);return [x,y,z]},
    /** A wall, or a block as wide as it says. */
    block:(from:Pair,to:Pair,low:number,high:number,width:number,colour?:number)=>
      ({line:[place(from),place(to)] as const,low,high,width,...colour!==undefined&&{colour}}),
    /** The blue letters of the parts of a train. Those on posts of their own say how high the ground is. */
    letters:(rows:readonly (readonly [letter:string,at:Pair,y:number,ground?:number])[]):NonNullable<CoastStation['signs']>=>
      rows.map(([text,at,y,ground])=>({at:spot(at,y),towards:place([at[0]-10,at[1]]),width:.6,square:true,text,...ground!==undefined&&{ground}})),
    /** Along a line, in parts that each keep to the height of the platform beside them. */
    beside:(from:number,to:number,north:number,part=30):(readonly [Spot,Spot])[]=>{
      const n=Math.max(1,Math.ceil((to-from)/part)),at=(i:number)=>place([from+(to-from)*i/n,north])
      return Array.from({length:n},(_,i)=>[at(i),at(i+1)] as const)
    }}
}
