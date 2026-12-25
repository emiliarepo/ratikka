import {Color,MathUtils} from 'three'

/* The colours of the air by the height of the sun, for every hour, season and weather. Nothing else decides them. */

/** `away` is the edge of the sky opposite the sun, `near` the edge below it, and `belt` the rose band that stands over the shadow of the earth. */
const COLOURS=['top','mid','away','near','belt','cloudLight','cloudShade'] as const
/** How strong that band is, how narrow the warm side is and how fast it ends upwards. */
const NUMBERS=['band','reach','climb'] as const
export type Air=Record<typeof COLOURS[number],Color>&Record<typeof NUMBERS[number],number>
type Row=readonly [degrees:number,...colours:number[]]
const rows=(table:readonly Row[])=>table.map(([degrees,...rest])=>({degrees,
  colours:rest.slice(0,COLOURS.length).map(hex=>new Color(hex)),numbers:rest.slice(COLOURS.length)}))

//    sun   top      mid      away     near     belt     lit cloud shade    band reach climb
const CLEAR=rows([
  [-16,0x091426,0x182742,0x3c4d70,0x3c4d70,0x3c4d70,0x2d3953,0x131e37,0,4,7],
  [-9,0x081a3e,0x15336a,0x2c4c7e,0x71668a,0x46568c,0x3c4872,0x162444,.15,5,9],
  [-5.5,0x0c2658,0x1d4884,0x365f96,0xd8927e,0x66709c,0x726f94,0x223460,.2,5,9],
  [-2,0x173c74,0x356699,0x6080ab,0xf6a67c,0xa08ca6,0xd08e80,0x434e78,.35,4,7.5],
  [2,0x23466f,0x456990,0x8093ae,0xffb070,0xb8949f,0xffae76,0x505670,.4,3.4,6.5],
  [8,0x28568b,0x5682ae,0x9fb2c7,0xffc98e,0xc9adb0,0xffc692,0x626b84,.25,3,5.5],
  [20,0x2f68a8,0x6ba1d2,0xc6d8e6,0xf6e6cc,0xc6d8e6,0xfaf3e8,0x809ab8,0,3,5.5],
  [45,0x2965a6,0x649fd4,0xcadce9,0xeae8de,0xcadce9,0xf6f7f6,0x819bb9,0,3,5],
])
// Around midsummer the sun only dips below the edge and moves along it, so half of the sky stays lit and no eye gets used to the dark.
const WHITE=rows([
  [-9,0x315f9f,0x7099ca,0x98aecf,0xfaa87c,0xbca8c2,0xf4a894,0x667cb2,.35,2.7,5.8],
  [-2,0x4278b6,0x88b1da,0xb2c5db,0xffc094,0xdeb8c0,0xffc4a6,0x8094c0,.45,2.8,5.6],
  [2,0x23466f,0x456990,0x8093ae,0xffb070,0xb8949f,0xffae76,0x505670,.4,3.4,6.5],
])
const GREY=rows([
  [-16,0x131b2c,0x25314a,0x4c5570,0x4c5570,0x4c5570,0x504c56,0x2b2c3c,0,4,7],
  [-6,0x26385a,0x40567e,0x5f7296,0x6f7896,0x5f7296,0x6c7894,0x2f3f60,0,4,7],
  [0,0x4c607c,0x74879f,0x98a7b8,0xa8aeb8,0x98a7b8,0x9caab6,0x495b74,0,4,7],
  [10,0x647587,0x9caab3,0xb4c2ca,0xbec6ca,0xb4c2ca,0xc4cccf,0x5a6d82,0,4,7],
])

export const blankAir=():Air=>({top:new Color(),mid:new Color(),away:new Color(),near:new Color(),belt:new Color(),cloudLight:new Color(),cloudShade:new Color(),band:0,reach:3,climb:5})
function read(table:typeof CLEAR,degrees:number,out:Air){
  const i=MathUtils.clamp(table.findIndex(row=>row.degrees>degrees)<0?table.length-1:table.findIndex(row=>row.degrees>degrees),1,table.length-1)
  const a=table[i-1],b=table[i],t=MathUtils.clamp((degrees-a.degrees)/(b.degrees-a.degrees),0,1)
  COLOURS.forEach((name,k)=>out[name].lerpColors(a.colours[k],b.colours[k],t))
  NUMBERS.forEach((name,k)=>out[name]=a.numbers[k]+(b.numbers[k]-a.numbers[k])*t)
  return out
}
function toward(out:Air,to:Air,share:number){
  if(share<=0)return
  for(const name of COLOURS)out[name].lerp(to[name],share)
  for(const name of NUMBERS)out[name]+=(to[name]-out[name])*share
}
/** How much of a white night a date has, from the height of the sun at its midnight, in degrees. */
export const whiteNight=(midnight:number)=>MathUtils.smoothstep(midnight,-14,-8)

const other=blankAir()
/** The air with the sun at `degrees`. `grey` is how far cloud covers the sky. */
export function airAt(degrees:number,{midnight,grey}:{midnight:number;grey:number},out:Air){
  read(CLEAR,degrees,out)
  if(degrees<2)toward(out,read(WHITE,degrees,other),whiteNight(midnight))
  toward(out,read(GREY,degrees,other),grey*.94)
  return out
}
