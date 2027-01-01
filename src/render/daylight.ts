import {initialLevel} from './levels.js'
import {Color,MathUtils,type DirectionalLight,type HemisphereLight} from 'three'
import type {DaySky} from './days.js'
import type {Look} from './passing.js'
import type {SkyUniforms} from './weather.js'

/* The colours of the air and the balance of sun and shade by the height of the sun, for every hour, season and weather. Nothing else decides them. */

/** `away` is the edge of the sky opposite the sun, `near` the edge below it, and `belt` the rose band that stands over the shadow of the earth.
 * `ice` is the light on the thin clouds nine kilometres up, which see the sun some three degrees longer than the heaps below them.
 * `heap` is the lit side of clouds with a body, and `cloudLight` that of flat ones.
 * `wide` and `close` are the light that the haze throws forward, far and near around the sun. */
const COLOURS=['top','mid','away','near','belt','cloudLight','cloudShade','heap','ice','wide','close'] as const
/** How strong that band is, how narrow the warm side is and how fast it ends upwards. */
const NUMBERS=['band','reach','climb'] as const
/** The tables below paint the first nine. Only a clear day has the light around the sun. */
const PAINTED=9
/** `town` is what the lamps of the city throw up at the clouds by night. */
/** `milk` is a veil of high cloud away from the sun. */
export type Air=Record<typeof COLOURS[number]|'town'|'milk',Color>&Record<typeof NUMBERS[number],number>
type Row=readonly [degrees:number,...colours:number[]]
const rows=(table:readonly Row[])=>table.map(([degrees,...rest])=>({degrees,
  colours:COLOURS.map((_,i)=>new Color(i<PAINTED?rest[i]:0)),numbers:rest.slice(PAINTED)}))

//    sun   top      mid      away     near     belt     lit cloud shade    heap     ice      band reach climb
const CLEAR=rows([
  [-16,0x091426,0x182742,0x3c4d70,0x3c4d70,0x3c4d70,0x2d3953,0x131e37,0x2d3953,0x1a2338,0,4,7],
  [-9,0x081a3e,0x15336a,0x2c4c7e,0x71668a,0x46568c,0x3c4872,0x162444,0x35416a,0x54507c,.15,5,9],
  [-5.5,0x0c2658,0x1d4884,0x365f96,0xd8927e,0x66709c,0x726f94,0x223460,0x545c86,0xc87c8c,.2,5,9],
  [-2,0x173c74,0x356699,0x6080ab,0xf6a67c,0xa08ca6,0xd08e80,0x434e78,0x94849a,0xff9e84,.35,4,7.5],
  [2,0x23466f,0x456990,0x8093ae,0xffb070,0xb8949f,0xffae76,0x505670,0xf2ac80,0xffc49a,.4,3.4,6.5],
  // Up to here clouds have the peach of an evening. Higher up they are white, as at noon in January.
  [6,0x265183,0x517aa5,0x96a8bf,0xffc185,0xc4a5ab,0xffbe89,0x5c657e,0xfbbe8c,0xffd4af,0.3,3.133,5.833],
  [8,0x28568b,0x5682ae,0x9fb2c7,0xffc98e,0xc9adb0,0xffe9cf,0x626b84,0xffe9cf,0xffeedd,.25,3,5.5],
])
// Around midsummer the sun only dips below the edge and moves along it, so half of the sky stays lit and no eye gets used to the dark.
const WHITE=rows([
  [-9,0x315f9f,0x7099ca,0x98aecf,0xfaa87c,0xbca8c2,0xf4a894,0x667cb2,0xa3a4c4,0xf2a8a6,.35,2.7,5.8],
  [-2,0x4278b6,0x88b1da,0xb2c5db,0xffc094,0xdeb8c0,0xffc4a6,0x8094c0,0xc2b2c4,0xffb9a2,.45,2.8,5.6],
  [2,0x23466f,0x456990,0x8093ae,0xffb070,0xb8949f,0xffae76,0x505670,0xf2ac80,0xffc49a,.4,3.4,6.5],
])
const GREY=rows([
  [-16,0x131b2c,0x25314a,0x4c5570,0x4c5570,0x4c5570,0x504c56,0x2b2c3c,0x504c56,0x504c56,0,4,7],
  [-6,0x26385a,0x40567e,0x5f7296,0x6f7896,0x5f7296,0x6c7894,0x2f3f60,0x6c7894,0x6c7894,0,4,7],
  [0,0x43566f,0x6b7f97,0x98a7b8,0xa8aeb8,0x98a7b8,0x9caab6,0x43546b,0x9caab6,0x9caab6,0,4,7],
  [10,0x52667b,0x8a9ba8,0xb8c5cc,0xc6cbcb,0xb8c5cc,0xc2cacd,0x50637a,0xc2cacd,0xc2cacd,0,4,7],
])

/** What the sun and the open sky give on High. The sun is three to four times as strong as the light of the shade, as outside.
 * `film` develops the picture, so that a wall in the sun is about as bright at every hour and the shade falls where it falls. */
interface Beam {sun:Color;sunPower:number;sky:Color;ground:Color;skyPower:number;film:number}
const beams=(table:readonly(readonly number[])[])=>table.map(([degrees,sun,sunPower,sky,ground,skyPower,film])=>
  ({degrees,sun:new Color(sun),sunPower,sky:new Color(sky),ground:new Color(ground),skyPower,film}))
//    height sun     power sky     ground  power film
const OPEN=beams([
  [-16,0x9abbee,0,0x89a6df,0xa68786,.93,1.12],
  [-9,0x9abbee,0,0x567ac7,0x685f86,1.08,1.16],
  [-5,0x9abbee,0,0x497be0,0x495d93,1.36,1.2],
  [0,0xffa568,2.8,0x93b2e0,0xa89488,1.2,1],
  [4,0xffab62,5.7,0x91baf1,0x968e92,1.48,1.01],
  [10,0xffbf80,6.1,0x98bff4,0xa39ca0,1.52,1.03],
])
const SUMMER=beams([
  [-9,0x9abbee,0,0x98b7f0,0xa59db6,1.78,1.08],
  [-2,0xffa568,2,0xa5bcf0,0xb6a9ab,1.62,1.06],
  [0,0xffa568,2.8,0x93b2e0,0xa89488,1.2,1],
])
const CLOSED=beams([
  [-16,0x9abbee,0,0x89a6df,0xa68786,1.025,1.12],
  [-6,0x9abbee,0,0x7393cc,0x827a91,1.23,1.14],
  [0,0xffcda3,2.6,0xb2c6da,0xa9aab2,1.8,1.16],
  [10,0xffe0c0,3.4,0xd3e4f2,0x827971,2.55,1.18],
  [30,0xfff2d8,3.6,0xd9e8f4,0x8c8176,2.72,1.2],
])
export const blankBeam=():Beam=>({sun:new Color(),sunPower:0,sky:new Color(),ground:new Color(),skyPower:0,film:1})
function beam(table:typeof OPEN,degrees:number,out:Beam){
  const above=table.findIndex(row=>row.degrees>degrees),i=above<0?table.length-1:Math.max(1,above)
  const a=table[i-1],b=table[i],t=MathUtils.clamp((degrees-a.degrees)/(b.degrees-a.degrees),0,1)
  for(const name of ['sun','sky','ground'] as const)out[name].lerpColors(a[name],b[name],t)
  for(const name of ['sunPower','skyPower','film'] as const)out[name]=MathUtils.lerp(a[name],b[name],t)
  return out
}
const tint=new Color()
/** The light below a snow cloud. Derive the fill from the same dome as the wet ground and the glazing. */
export function streetDome(air:Air,sun:DirectionalLight,fill:HemisphereLight,squall:number){
  if(squall<=0)return
  air.top.lerp(tint.setHex(0x748caa),.84*squall)
  air.mid.lerp(tint.setHex(0x88aace),1.25*squall)
  air.cloudShade.lerp(tint.setHex(0x8798aa),.69*squall)
  air.cloudLight.lerp(tint.setHex(0xfff3da),.76*squall)
  fill.color.lerp(air.mid,1.42*squall)
  fill.intensity*=1-.1*squall
  sun.intensity+=.41*squall
  sun.color.lerp(tint.setHex(0xffe6c6),.58*squall)
}
const otherBeam=blankBeam()
/** Sun and shade with the sun at `degrees`. `grey` is how far cloud covers the sky. */
export function beamAt(degrees:number,{midnight,grey}:{midnight:number;grey:number},out:Beam){
  beam(OPEN,degrees,out)
  if(degrees<0)blendBeam(out,beam(SUMMER,degrees,otherBeam),whiteNight(midnight))
  if(risen(degrees))blendBeam(out,clearDay(degrees).beam,risen(degrees))
  return blendBeam(out,beam(CLOSED,degrees,otherBeam),grey)
}
function blendBeam(out:Beam,to:Beam,share:number){
  for(const name of ['sun','sky','ground'] as const)out[name].lerp(to[name],share)
  for(const name of ['sunPower','skyPower','film'] as const)out[name]=MathUtils.lerp(out[name],to[name],share)
  return out
}

export const blankAir=():Air=>({top:new Color(),mid:new Color(),away:new Color(),near:new Color(),belt:new Color(),cloudLight:new Color(),cloudShade:new Color(),wide:new Color(),close:new Color(),heap:new Color(),ice:new Color(),town:new Color(),milk:new Color(),band:0,reach:3,climb:5})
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

/* A clear day, from the scattering of air, haze and ozone in twelve colours of light, white balanced for a high sun:
 * `scripts/clear_sky.py` prints the rows. The light of the sun and of the whole sky on a surface that faces them, then
 * the dome as `Air` names it. The proportions are the real ones: at noon open ground in the sun gets 6.4 times the light of
 * open ground in the shade, and shade is as blue as the sky. Only the level is ours. It follows the height of the sun, so
 * that one exposure fits the sunlit street all day. */
type Three=readonly [number,number,number]
type Clear=readonly [degrees:number,sun:Three,sky:Three,top:Three,mid:Three,away:Three,near:Three,wide:Three,close:Three,reach:number,climb:number]
const DAY:readonly Clear[]=[
  [14,[15.2,12.1,6.98],[1.26,1.77,2.68],[.124,.228,.486],[.445,.865,1.57],[.943,.953,.755],[3.08,2.44,1.11],[.243,.355,.502],[2.42,2.84,2.88],20.2,6.4],
  [20,[14.5,12.4,8.54],[1.23,1.75,2.76],[.116,.214,.469],[.393,.777,1.5],[.894,.956,.86],[2.78,2.45,1.5],[.203,.308,.481],[2.35,2.8,3.08],16.3,5.4],
  [30,[14.5,13.1,10.3],[1.28,1.86,3.05],[.12,.217,.48],[.368,.742,1.53],[.919,1.02,1.01],[2.64,2.64,2.14],[.187,.294,.513],[2.49,2.97,3.42],12.0,4.0],
  [40,[15.3,14.2,11.9],[1.41,2.05,3.46],[.136,.239,.516],[.366,.753,1.62],[1.02,1.14,1.17],[2.17,2.38,2.26],[.195,.315,.612],[2.81,3.28,3.7],8.7,3.0],
  [52,[17.4,16.4,14.4],[1.66,2.44,4.19],[.171,.292,.618],[.381,.8,1.8],[1.24,1.4,1.48],[1.47,1.77,1.98],[.239,.386,.77],[2.68,3.05,3.33],6.3,2.3],
]
/** What the film makes of that level. */
const DAY_FILM=1
const clearAir=blankAir(),clearBeam=blankBeam()
/** How far the sun is up for the light of a clear day. Below, the painted tables hold. */
export const risen=(degrees:number)=>MathUtils.smoothstep(degrees,7,18)
/** How far the pale air of a clear sky lies low over the roofs, by the height of the sun. The scattering of a clear noon gives an edge
 * 2.9 times as bright as the sky overhead, and photographs show it deep blue from some twenty degrees up. The evening keeps its high glow. */
export const sheer=(degrees:number)=>MathUtils.smoothstep(degrees,4,9)
/** Take the largest channel out of a light, as its power. */
function power(c:Color){
  const most=Math.max(c.r,c.g,c.b)
  c.multiplyScalar(1/most)
  return most
}
function clearDay(degrees:number){
  const above=DAY.findIndex(row=>row[0]>degrees),i=above<0?DAY.length-1:Math.max(1,above),a=DAY[i-1],b=DAY[i]
  const t=MathUtils.clamp((degrees-a[0])/(b[0]-a[0]),0,1),air=clearAir,beam=clearBeam
  for(const [out,k] of [[beam.sun,1],[beam.sky,2],[air.top,3],[air.mid,4],[air.away,5],[air.near,6],[air.wide,7],[air.close,8]] as const)
    out.setRGB(...a[k]).lerp(tint.setRGB(...b[k]),t)
  // The sky draws a glow of its own around the disc, and the lens another. Both are a part of this one.
  air.wide.multiplyScalar(.65)
  // What stands in the street sees sunlit paving and walls below the roofs.
  beam.ground.copy(beam.sun).multiplyScalar(Math.sin(degrees*MathUtils.DEG2RAD)).add(beam.sky).multiplyScalar(.18)
  // Lit cloud is a white wall in the sun. Its base is a grey one over the city.
  const white=tint.setRGB(1,1,1).multiplyScalar(beam.sun.g)
  air.cloudLight.copy(beam.sun).lerp(white,.6).multiplyScalar(.25)
  air.cloudShade.copy(beam.sky).lerp(white.setRGB(1,1,1).multiplyScalar(beam.sky.g),.4).multiplyScalar(.24)
  air.belt.copy(air.away)
  air.heap.copy(air.cloudLight)
  air.ice.copy(air.cloudLight)
  air.band=0
  air.reach=MathUtils.lerp(a[9],b[9],t)
  air.climb=MathUtils.lerp(a[10],b[10],t)
  beam.sunPower=power(beam.sun)
  beam.skyPower=power(beam.sky)
  beam.ground.multiplyScalar(1/beam.skyPower)
  beam.film=DAY_FILM
  return {air,beam}
}
/** What the light on open ground comes to when the film holds still, for a picture without an eye. */
const GROUND=1.3
/** How far to open the film where nothing measures the picture: for paving in the sun, as a hand-held meter would, and
 * wider where less of the ground is `sunlit`. */
export const metered=({ground,skyPower}:Beam,sunlit=1)=>Math.min(1,GROUND*(1.8-.8*sunlit)/Math.max(ground.g*skyPower,.01))
/** How much of a white night a date has, from the height of the sun at its midnight, in degrees. */
export const whiteNight=(midnight:number)=>MathUtils.smoothstep(midnight,-14,-8)

const other=blankAir(),TOWN=new Color().setRGB(.128,.093,.034)
/** The air with the sun at `degrees`. `grey` is how far cloud covers the sky. */
export function airAt(degrees:number,{midnight,grey,gone=0}:{midnight:number;grey:number;/** How far the lamps of the city are gone. */gone?:number},out:Air){
  // What the city throws up at its clouds. Any warmer or brighter, a rainy night has a mauve sky, and wet streets look into it.
  out.town.setRGB(.002,.006,.018).multiplyScalar((1-gone)*(1-MathUtils.smoothstep(degrees,-9,-1)))
  read(CLEAR,degrees,out)
  if(degrees<2)toward(out,read(WHITE,degrees,other),whiteNight(midnight))
  // The lamps of the city stand in the low air on a clear night.
  const lamps=(initialLevel.detail===2?.75:0)*(1-MathUtils.smoothstep(degrees,-13,-7))*(1-whiteNight(midnight))*(1-grey)*(1-gone)
  for(const low of [out.away,out.near,out.belt])low.lerp(TOWN,lamps)
  if(risen(degrees))toward(out,clearDay(degrees).air,risen(degrees))
  toward(out,read(GREY,degrees,other),grey*.94)
  out.milk.copy(out.away).lerp(out.near,.25).lerp(out.cloudLight,.12)
  return out
}

/** The numbers of a weather on one of its days: how blue the gaps are, and how far its cloud takes the sun away. `closed` is how far a shower hides the day. */
export function dayLook<L extends Look>(look:L,day:DaySky,closed:number):L{
  // Heaps alone leave most of the sun. As a sky opens beyond its own weather, this opens with it.
  const share=1-closed,cover=(day.from>.7?day.from:.3+.45*day.heaps)*Math.min(1,look.cloud/day.from)
  return {...look,open:look.open+(Math.max(look.open,day.open)*day.open-look.open)*share,cloud:look.cloud+(Math.min(look.cloud,cover)-look.cloud)*share}
}
/** The air of a day. Small clouds half way up see the sun as long as the ice does, and stale air is pale far up. */
export function dayAir(out:Air,{rows,pale}:DaySky,share:number){
  out.cloudLight.lerp(out.ice,rows*share)
  out.heap.lerp(out.ice,.8*rows*share)
  out.mid.lerp(tint.copy(out.away).lerp(out.mid,.35),.4*pale*share)
}
/** The sun behind a veil that is `milk` thick, with the sun at the height `y` of a unit vector: what it loses comes back from the whole sky, and white. */
export function veilBeam(out:Beam,milk:number,y:number){
  if(milk<=0)return out
  const kept=Math.exp(-1.15*milk*milk/Math.max(y,.3)),lost=out.sunPower*(1-kept)
  const {r,g,b}=out.sky,plain=.2126*r+.7152*g+.0722*b
  out.sky.lerp(tint.setRGB(plain*1.02,plain,plain*.99),.75*milk)
  out.sunPower*=kept
  out.skyPower+=.42*lost*Math.max(y,.1)
  return out
}

/** What the air leaves of the green and of the blue of the sun against its red, with the sun at `up`, the sine of its height. */
export function leftByAir(up:number):[green:number,blue:number]{
  const y=Math.max(up,0),through=1/(y+.50572*(MathUtils.radToDeg(Math.asin(Math.min(y,1)))+6.07995)**-1.6364)
  return [Math.exp(-.037*through),Math.exp(-.13*through)]
}
/** How much less of a gilded sun walls hand on, and how much more of the sky the shade gets in its place. The gold makes the sun stronger than it is against
 * the sky, so the shade knew little but sunny walls. Both together leave it as bright as it was. */
const LESS_SUN=.34,MORE_SKY=.4
/** Take the gold of a low sun out of the light that walls and streets hand on. On what the sun touches that gold is welcome. Handed on into the shade, where a
 * grey road has little else, it made a red road of it. `low` is how low the sun is, and `gold` how much of the gold it has, both from 0 to 1. */
export function handedOn(sun:Color,sky:Color,up:number,low:number,gold:number){
  const {r,g,b}=sun,[green,blue]=leftByAir(up),bright=(r:number,g:number,b:number)=>.2126*r+.7152*g+.0722*b
  if(!(low>0&&r>0))return
  const to:[r:number,g:number,b:number]=[1,Math.max(g/r,green),Math.max(b/r,blue)],by=bright(r,g,b)/bright(...to)
  sun.lerp(tint.setRGB(to[0]*by,to[1]*by,to[2]*by),low).multiplyScalar(1-LESS_SUN*gold)
  sky.multiplyScalar(1+MORE_SKY*gold)
}

/** How much of what a rough road mirrors beside a wall is the sky above it. */
const SKY_BESIDE=.35
/** The least green and blue beside its red that a pale wall in the sun, and the sky beside it, send to a rough road, with the sun at `up`. `low` is how low it
 * is, from 0 to 1. */
export function leastOfWalls(up:number,low:number):[green:number,blue:number]{
  const [green,blue]=leftByAir(up).map(left=>(left+(1-left)*SKY_BESIDE)*low)
  return [green,blue]
}

/** The light of the sky without that of the ground. `sky.fill` balances a blue sky with a brown ground, but here the ground
 * has its real colour. Under cloud and in mist the sky is therefore nearly white by day, or a cream wall would turn grey. */
export function whiteSky({color,intensity}:Pick<HemisphereLight,'color'|'intensity'>,{cloud,mist,night}:Pick<SkyUniforms,'cloud'|'mist'|'night'>,out:Color){
  const {r,g,b}=color,plain=.2126*r+.7152*g+.0722*b
  const veil=.85*Math.max(MathUtils.smoothstep(cloud.value,.44,1),Math.min(mist.value,1))*(1-night.value)
  return out.setRGB(r+(plain-r)*veil,g+(plain-g)*veil,b+(plain-b)*veil).multiplyScalar(intensity)
}
