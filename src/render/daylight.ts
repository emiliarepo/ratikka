import {Color,MathUtils,type DirectionalLight,type HemisphereLight} from 'three'

/* The colours of the air and the balance of sun and shade by the height of the sun, for every hour, season and weather. Nothing else decides them. */

/** `away` is the edge of the sky opposite the sun, `near` the edge below it, and `belt` the rose band that stands over the shadow of the earth.
 * `wide` and `close` are the light that the haze throws forward, far and near around the sun. */
const COLOURS=['top','mid','away','near','belt','cloudLight','cloudShade','wide','close'] as const
/** How strong that band is, how narrow the warm side is and how fast it ends upwards. */
const NUMBERS=['band','reach','climb'] as const
/** The tables below paint the first seven. Only a clear day has the light around the sun. */
const PAINTED=7
export type Air=Record<typeof COLOURS[number],Color>&Record<typeof NUMBERS[number],number>
type Row=readonly [degrees:number,...colours:number[]]
const rows=(table:readonly Row[])=>table.map(([degrees,...rest])=>({degrees,
  colours:COLOURS.map((_,i)=>new Color(i<PAINTED?rest[i]:0)),numbers:rest.slice(PAINTED)}))

//    sun   top      mid      away     near     belt     lit cloud shade    band reach climb
const CLEAR=rows([
  [-16,0x091426,0x182742,0x3c4d70,0x3c4d70,0x3c4d70,0x2d3953,0x131e37,0,4,7],
  [-9,0x081a3e,0x15336a,0x2c4c7e,0x71668a,0x46568c,0x3c4872,0x162444,.15,5,9],
  [-5.5,0x0c2658,0x1d4884,0x365f96,0xd8927e,0x66709c,0x726f94,0x223460,.2,5,9],
  [-2,0x173c74,0x356699,0x6080ab,0xf6a67c,0xa08ca6,0xd08e80,0x434e78,.35,4,7.5],
  [2,0x23466f,0x456990,0x8093ae,0xffb070,0xb8949f,0xffae76,0x505670,.4,3.4,6.5],
  [8,0x28568b,0x5682ae,0x9fb2c7,0xffc98e,0xc9adb0,0xffc692,0x626b84,.25,3,5.5],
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
  [0,0x43566f,0x6b7f97,0x98a7b8,0xa8aeb8,0x98a7b8,0x9caab6,0x43546b,0,4,7],
  [10,0x52667b,0x8a9ba8,0xb8c5cc,0xc6cbcb,0xb8c5cc,0xc2cacd,0x50637a,0,4,7],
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

export const blankAir=():Air=>({top:new Color(),mid:new Color(),away:new Color(),near:new Color(),belt:new Color(),cloudLight:new Color(),cloudShade:new Color(),wide:new Color(),close:new Color(),band:0,reach:3,climb:5})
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
 * the dome as `Air` names it. The proportions are the real ones: at noon open ground in the sun gets 4.4 times the light of
 * open ground in the shade, and shade is as blue as the sky. Only the level is ours. It follows the height of the sun, so
 * that one exposure fits the sunlit street all day. */
type Three=readonly [number,number,number]
type Clear=readonly [degrees:number,sun:Three,sky:Three,top:Three,mid:Three,away:Three,near:Three,wide:Three,close:Three,reach:number,climb:number]
const DAY:readonly Clear[]=[
  [14,[15.1,11.3,5.93],[2.26,2.81,3.71],[.199,.336,.664],[.746,1.23,1.85],[.866,.796,.616],[5.59,3.74,1.17],[.43,.629,.859],[4.33,4.49,3.55],15.4,5.3],
  [20,[14.3,11.7,7.58],[2.13,2.72,3.73],[.174,.295,.604],[.625,1.05,1.7],[.818,.801,.696],[4.8,3.72,1.84],[.373,.544,.779],[3.93,4.35,4.1],13.9,4.6],
  [30,[14.1,12.4,9.38],[2.17,2.84,4.09],[.168,.282,.589],[.571,.978,1.69],[.846,.864,.825],[4.43,3.99,2.81],[.367,.531,.806],[3.92,4.55,4.92],11.7,3.4],
  [40,[14.7,13.4,10.9],[2.35,3.12,4.61],[.179,.294,.604],[.57,.987,1.77],[.937,.971,.964],[2.58,2.54,2.12],[.408,.602,.998],[4.29,4.99,5.55],9.3,2.3],
  [52,[16.5,15.4,13.2],[2.73,3.66,5.54],[.223,.352,.692],[.592,1.04,1.94],[1.15,1.2,1.22],[1.61,1.75,1.75],[.443,.683,1.25],[5.07,5.85,6.51],6.7,1.1],
]
/** What the film makes of that level. */
const DAY_FILM=1
const clearAir=blankAir(),clearBeam=blankBeam()
/** How far the sun is up for the light of a clear day. Below, the painted tables hold. */
export const risen=(degrees:number)=>MathUtils.smoothstep(degrees,7,18)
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
/** How far to open the film where nothing measures the picture: for paving in the sun, as a hand-held meter would. A low
 * sun leaves most of a street in the shade, and gives less light where it does arrive. */
export const metered=({ground,skyPower}:Beam)=>Math.min(1,GROUND/Math.max(ground.g*skyPower,.01))
/** How much of a white night a date has, from the height of the sun at its midnight, in degrees. */
export const whiteNight=(midnight:number)=>MathUtils.smoothstep(midnight,-14,-8)

const other=blankAir()
/** The air with the sun at `degrees`. `grey` is how far cloud covers the sky. */
export function airAt(degrees:number,{midnight,grey}:{midnight:number;grey:number},out:Air){
  read(CLEAR,degrees,out)
  if(degrees<2)toward(out,read(WHITE,degrees,other),whiteNight(midnight))
  if(risen(degrees))toward(out,clearDay(degrees).air,risen(degrees))
  toward(out,read(GREY,degrees,other),grey*.94)
  return out
}
