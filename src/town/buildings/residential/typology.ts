import {list,numbers} from '../../../core/rc.js'
import {BLOCKS,HOUSES,PRIOR_GRID} from './priors.js'
import {wings,type Frame,type Outline} from '../solid/outline.js'
import type {RoofShape} from '../solid/pitched.js'

// Building types for plain extrusions, chosen from the packed use, storeys and
// footprint. The register grid supplies the usual period and cladding nearby.
export type BuildingType='outbuilding'|'house'|'row'|'block'|'pavilion'|'shop'|'hall'
export interface Look {
  readonly type:BuildingType
  readonly kind:string
  readonly facade:string|null
  readonly postwar:boolean
  readonly floors:number|null
  readonly tint:Tint
  // Window spacing in metres, where the type differs from its finish.
  readonly bay?:number
  readonly shape?:RoofShape
  // Main body under the ridge, where the footprint has wings.
  readonly body?:Frame
}
export interface Tint {readonly wall:number;readonly roof:number;readonly fascia:number}
export type RegisterFacts=readonly [year:number|null,cladding:'brick'|'wood'|null]
export interface Plain {
  readonly kind:string
  readonly seed:number
  readonly floors?:number|null
  readonly facade?:string|null
  // Construction year and cladding from the HSY register, where known.
  readonly register?:RegisterFacts
  readonly base:number
  readonly top:number
}

// Periods begin in 1920, 1945, 1960, 1976, 1990 and 2005.
type Period=0|1|2|3|4|5|6
interface Palette {readonly timber:readonly number[];readonly brick:readonly number[];readonly roof:readonly number[]}
const OLD_TIMBER=[0xd5c49a,0xe6dfca,0xb9c0a8,0x794f45,0xbca883,0xc9cfc8,0xd7c9ae]
const houses:Readonly<Record<Period,Palette>>={
  0:{timber:OLD_TIMBER,brick:[0xb98a72,0xd2c4ae],roof:[0x603f3a,0x4c5254,0x5b4b44]},
  1:{timber:OLD_TIMBER,brick:[0xb98a72,0xd2c4ae],roof:[0x603f3a,0x4c5254,0x5b4b44]},
  2:{timber:[0xe4dfce,0xd7cbaa,0xc2c8b6,0xcbd0cf,0x82574b,0xd9c7a6,0xb5a58f],brick:[0xbb8d76,0xd8ccb8,0xc49f86],roof:[0x6a4842,0x54595a,0x5f4942,0x474c4e]},
  3:{timber:[0xe2dfd4,0x735e51,0xc9bfac,0x8c7965,0xd8d3c4],brick:[0xe0dace,0xb58570,0xa07a68,0xe5e0d6],roof:[0x4d5051,0x5c5f5e,0x62534c]},
  4:{timber:[0x8a7460,0xcbbb9b,0xdad3c1,0x77594d,0xb29e81],brick:[0xb58670,0xbd917a,0xddd2be,0xa67a68,0xe2dccf,0xc7a183],roof:[0x5b403a,0x503e38,0x4c4f50,0x674a43]},
  5:{timber:[0xd9cba3,0xe5dfcd,0xc6cdc6,0x966b5e,0xcdba96,0xe9e4d6],brick:[0xbd907a,0xdfd6c4,0xc69f88,0xe5e0d3],roof:[0x5f413b,0x4b4f51,0x514039]},
  6:{timber:[0xe8e6df,0xd4d5d1,0x8b9092,0xe1d7be,0x5b6063,0x7a544b,0xc4c7c4,0xefece4],brick:[0xe4e0d8,0xb4877a,0x94827a,0xd4cdc2],roof:[0x3f4446,0x4a4f51,0x35393b,0x52423c]},
}
const blocks:Readonly<Record<Period,Palette>>={
  0:{timber:[0xe0cfac,0xd6c1a5,0xe9e0cb],brick:[0xb78872,0xc49f86],roof:[0x5c403b,0x54595a]},
  1:{timber:[0xe3d6b7,0xd5c6a9,0xe6dfce],brick:[0xb78872,0xc49f86],roof:[0x5c403b,0x54595a]},
  2:{timber:[0xe3dcc8,0xd6cdb7,0xddcfaf,0xcfd0c5,0xd7c3a8],brick:[0xb98c76,0xccaf95,0xd9cebb],roof:[0x644841,0x5b5f5f,0x4f5455]},
  3:{timber:[0xdddcd6,0xcfcec8,0xe5e3dc,0xc6c5bd,0xd8d2c4,0xbfc3c3],brick:[0xb38470,0xc6a08a,0xdfd8ca,0xa17866],roof:[0x55595a,0x626564,0x4b4f51]},
  4:{timber:[0xd9d2c3,0xcfc5b2,0xe0dcd1,0xd2bfa6,0xc4c0b6],brick:[0xb98b74,0xc59a7e,0xa87f6e,0xd8c9b0,0xcba78c],roof:[0x55595a,0x5e4841,0x4b4f51]},
  5:{timber:[0xe4d6b6,0xe9e2d2,0xd7c6aa,0xd8b8a0,0xd3d6cf,0xebe6da],brick:[0xc29680,0xd2b095,0xddceb3,0xb48876],roof:[0x55595a,0x5d433d,0x4a5052]},
  6:{timber:[0xeceae4,0xdcdad3,0xb9bcbc,0xe3d7c0,0xc8b9a4,0x8d9294],brick:[0xb98a7a,0xdcd6ca,0x9c7f74,0xc9a48c,0xe5e2da,0x807772],roof:[0x474c4e,0x3d4143,0x5a5f60]},
}
// Bitumen felt on flat blocks and pavilions.
const felt=[0x55595a,0x626564,0x4b4f51,0x6b6c69]
// Coated sheet and concrete panels.
const sheeting:Readonly<Record<'shop'|'hall',readonly number[]>>={
  shop:[0xdedcd5,0xc9cbc9,0xb5a48e,0x8c9598,0xa9705a,0xe4dfd2,0x6f777a],
  hall:[0xd3d5d2,0xb7bdbe,0x8f9aa0,0xc8bfa9,0x7f8c94,0xa87661,0xe0ded7,0x69757b]}
const shed:Palette={timber:[0x7f6a58,0x7b5349,0xc0b495,0xa9a89f,0x75706a,0xd6d0bf],brick:[0x805b50],roof:[0x4c5051,0x5d605f,0x5e4841]}

function hash(v:number){
  v=Math.imul(v^v>>>16,0x7feb352d)
  v=Math.imul(v^v>>>15,0x846ca68b)
  return (v^v>>>16)>>>0
}
// Independent fractions for one building.
export const chance=(seed:number,salt:number)=>hash(Math.imul(seed^Math.imul(salt,0x9e3779b1),0x2c1b3c6d))/4294967296
const pick=(items:readonly number[],f:number)=>items[Math.floor(f*items.length)]

const STARTS=[1920,1945,1960,1976,1990,2005]
export function registerFacts(value:unknown):value is RegisterFacts{
  return Array.isArray(value)&&value.length===2&&(value[0]===null||Number.isFinite(value[0]))&&
    (value[1]===null||value[1]==='brick'||value[1]==='wood')
}

const CODES='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
export function localPrior(x:number,z:number,seed:number,tall:boolean):{period:Period;brick:number}{
  const {side,west,north,columns,rows}=PRIOR_GRID
  // Sample around the building so that neighbourhoods blend across cells.
  const cell=(at:number,salt:number,low:number,n:number)=>
    Math.max(0,Math.min(n-1,Math.floor(at/side+(chance(seed,salt)-.5)*.7)-low))
  const code=CODES.indexOf((tall?BLOCKS:HOUSES)[cell(z,2,north,rows)][cell(x,1,west,columns)])
  const period=code>>3
  return {period:(period>6?6:period) as Period,brick:((code&7)+.5)/8}
}

// Share of pitched roofs and their usual slope in degrees, from 1,429
// buildings of the Espoo city model in fourteen neighbourhoods.
const lowRoof:Readonly<Record<Period,readonly [share:number,slope:number]>>={
  0:[.94,30],1:[.94,29],2:[.9,27],3:[.42,13],4:[.87,18.5],5:[.85,19.5],6:[.74,18]}
const blockRoof:Readonly<Record<Period,readonly [share:number,slope:number]>>={
  0:[.9,26],1:[.8,24],2:[.7,20],3:[.13,8],4:[.24,11],5:[.4,14],6:[.13,9]}

const extruded:ReadonlySet<string>=new Set(['small','timber','apartment','modern','works','campus','office'])

/** Many houses have no year on the map. Then it is that of the houses around. */
function ofItsTime({rings,seed}:{rings?:unknown;seed?:unknown}){
  const ring:unknown=list(rings)&&list(rings[0])?rings[0][0]:undefined,corner:unknown=list(ring)?ring[0]:undefined
  if(!numbers(corner)||corner.length<2||typeof seed!=='number')return false
  const {period}=localPrior(corner[0],corner[1],seed,true)
  return period===3||period===4
}
/** A block of flats of the sixties to the eighties, by its known year or by that of its neighbours. */
export function slabHouse(b:{kind?:unknown;year?:unknown;register?:unknown;base:number;top:number;floors?:unknown;landmark?:unknown;sompa?:unknown;seed?:unknown;rings?:unknown}){
  const year=typeof b.year==='number'&&b.year||(registerFacts(b.register)?b.register[0]:0)||0
  return (b.kind==='apartment'||b.kind==='modern')&&(year?year>=1960&&year<1990:ofItsTime(b))&&b.top-b.base>11&&!(typeof b.floors==='number'&&b.floors>0&&b.floors<4)&&!b.landmark&&!b.sompa
}
/** What the second tone of a slab house is made of: how its light divides over red, green and blue, how light it is beside the first tone,
 * and whether it is tile. In a photograph of Pasila sunlit brown tile gives back 1.6 to 2.1 times as much red as blue. The film of the
 * camera makes that stronger, so the paint stays well below it. */
const pairs:readonly (readonly [r:number,g:number,b:number,light:number,tile:boolean])[]=[
  [1.17,.97,.76,.56,true],[1.12,.99,.8,.55,true],[1.1,1,.77,.68,true],[1.06,1,.87,.62,false],
  [1.05,1,.89,.72,false],[1.03,1,.94,.58,false],[.98,1,1.03,.66,false],[.99,1,1.01,1.14,false]]
const pairOf=(seed:number)=>pairs[Math.floor(chance(seed,40)*pairs.length)]
/** A pale second tone is for parapets. Beside it the gables and the stairs are of washed concrete. */
const WASHED=pairs[5]
export const tiled=(seed:number)=>pairOf(seed)[4]
/** The second tone of a slab house, for its parapets or, `built`, for its gables and stairs: a sister of the first, which is `wall`. Both and the result are linear. */
export function secondTone(seed:number,wall:{r:number;g:number;b:number},built=false):[number,number,number]{
  const own=pairOf(seed),[r,g,b,light]=built&&own[3]>1?WASHED:own,value=Math.min(.62,(.2126*wall.r+.7152*wall.g+.0722*wall.b)*light)/(.2126*r+.7152*g+.0722*b)
  return [r*value,g*value,b*value]
}
/** Whether the short end of a slab house has no windows. */
export const blindEnd=(b:Parameters<typeof slabHouse>[0]&{seed:number},width:number,longest:number)=>
  width>5&&width<16&&longest>width*1.5&&slabHouse(b)&&chance(b.seed,39)<.72

// Slab blocks often close their short ends without windows.
export const blankGable=(b:{type?:BuildingType;postwar?:boolean;seed:number},width:number,longest:number)=>
  b.type==='block'&&!!b.postwar&&width<15&&longest>width*1.7&&chance(b.seed,11)<.55

// Lift machine rooms on flat blocks and one chimney on a pitched house.
export function roofStands(type:BuildingType,b:Plain,cap:Frame,top:number,pitched:boolean){
  const roll=chance(b.seed,12)
  if(pitched)return type==='house'&&roll<.8?
    [{u:(roll-.4)*.6*cap.length,v:35,length:roll<.4?95:65,width:65,low:top-90,high:top+75}]:[]
  // Ventilation units stand in a loose row on the roofs of large halls.
  if(type==='shop'||type==='hall'||type==='pavilion'){
    if(cap.width<1000||cap.length<1400)return []
    const units=Math.min(5,Math.max(1,Math.round(cap.length*cap.width/9e6)))
    return Array.from({length:units},(_,i)=>({
      u:((i+.3+.4*chance(b.seed,20+i))/units-.5)*cap.length*.9,v:(chance(b.seed,30+i)-.5)*cap.width*.5,
      length:180+chance(b.seed,40+i)*300,width:170+chance(b.seed,50+i)*110,low:top,high:top+110+chance(b.seed,60+i)*110}))
  }
  const floors=b.floors||3
  if(type!=='block'||floors<4||cap.square<.7||cap.width<800)return []
  const n=Math.min(4,Math.max(1,Math.round(cap.length/2400))),height=190+roll*80
  return Array.from({length:n},(_,i)=>({u:((i+.5)/n-.5)*cap.length,v:(chance(b.seed,13)-.5)*cap.width*.3,
    length:330+chance(b.seed,14)*230,width:300,low:top,high:top+height}))
}

// The skyline base includes the foundation, so heights cannot decide anything.
export function classify(b:Plain,cap:Outline):BuildingType|undefined{
  if(!extruded.has(b.kind))return
  const area=cap.area/1e4,floors=b.floors||0,slender=cap.length/cap.width
  if(b.kind==='works')return area<120?'outbuilding':'hall'
  if(b.kind==='campus')return floors>3?undefined:'pavilion'
  // Mapped retail is packed as office. Taller buildings are real offices.
  if(b.kind==='office')return floors>2?undefined:'shop'
  if(b.kind==='small'&&(area<60||!floors&&area<75))return 'outbuilding'
  if(floors>2||b.kind==='modern'&&!floors&&area>500)return 'block'
  if(area<330)return 'house'
  if(slender>2.1&&cap.width<1700&&area<2200)return 'row'
  if(b.kind==='small'||b.kind==='timber')return 'pavilion'
  // In the register most of these up to 1,100 m2 are stepped terraces. Larger
  // ones are retail, public and industrial buildings, without a mapped use.
  if(area<1100)return 'row'
  const roll=chance(b.seed,15)
  return roll<.35?'shop':roll<(area<3500?.8:.65)?'pavilion':'hall'
}

// Large sheds and shops have storeys near 5 m whatever the packed count says.
export function hallStorey(height:number){
  const levels=Math.max(1,Math.round(height/5))
  return {levels,step:Math.max(2.64,Math.min(5.25,height/levels))}
}
// A shop turns one long side to its customers. The highest score wins.
export function frontScore(seed:number,dx:number,dz:number){
  const a=chance(seed,16)*Math.PI*2
  return dx*Math.sin(a)-dz*Math.cos(a)
}

export function resolveLook(b:Plain,cap:Outline,x:number,z:number):Look|undefined{
  const type=classify(b,cap)
  if(!type)return
  // Attached units share one draw, so a terrace keeps one roof and palette.
  const seed=cap.edges.some(e=>e.party)?hash(Math.floor(x/90)*7919+Math.floor(z/90)):b.seed
  const tall=type==='block'
  const prior=localPrior(x,z,seed,tall),[year,cladding]=b.register??[null,null]
  const period=year?STARTS.filter(start=>year>=start).length as Period:prior.period
  const palette=type==='outbuilding'?shed:(tall?blocks:houses)[period]
  const masonry=type!=='outbuilding'&&(b.facade?b.facade==='brick':cladding?cladding==='brick':chance(seed,3)<prior.brick)
  const {shape,body}=roofShape(type,b,seed,cap,period)??{}
  const large=type==='shop'||type==='hall'
  const tint:Tint={wall:pick(large?sheeting[type]:masonry?palette.brick:palette.timber,chance(seed,4)),
    roof:pick(!large&&(shape||!tall&&type!=='pavilion')?palette.roof:felt,chance(seed,5)),fascia:chance(seed,6)<(period===6?.35:.72)?0xe4e1d8:0x4a4540}
  const facade=masonry?'brick':b.facade==='brick'?null:b.facade??null
  const common={type,facade,tint,shape,body}
  if(type==='outbuilding')return {...common,kind:'small',postwar:false,floors:b.floors??null}
  if(large)return {...common,kind:'hall',facade:null,postwar:false,floors:null,bay:5}
  if(type==='pavilion')return {...common,kind:'campus',postwar:false,floors:b.floors??null}
  if(tall)return {...common,kind:period>4?'modern':'apartment',postwar:period>1&&period<5,floors:b.floors??null}
  const floors=b.floors||(b.kind==='small'||shape&&shape.rise>150?1:2)
  return {...common,kind:'timber',postwar:false,floors,bay:type==='row'?3.3:3.7}
}

function roofShape(type:BuildingType,b:Plain,seed:number,cap:Outline,period:Period):{shape:RoofShape;body?:Frame}|undefined{
  if(cap.parts||cap.square<.7||type==='shop')return
  // Party walls leave little of a unit to see, so a terrace keeps one ridge.
  const attached=cap.edges.some(e=>e.party),fill=cap.area/(cap.length*cap.width)
  const plan=fill<.84?wings(cap):undefined
  if(!plan&&fill<(attached?.62:.72))return
  const body=plan?.frame??cap,width=body.width/100
  if(width<2.2||width>(type==='block'?15.5:17))return
  const [share,slope]=type==='outbuilding'?[.72,16]:type==='hall'?[.5,9]:(type==='block'?blockRoof:lowRoof)[period]
  // Schools and day care centres are flat more often than homes of their time.
  if(chance(seed,7)>=(type==='pavilion'?share*.6:share))return
  const angle=(slope+(chance(seed,8)-.5)*5)*Math.PI/180
  // Leave a full storey below the eaves.
  const floors=b.floors||0,space=type==='outbuilding'?1.15:type==='block'?2.4:floors===1?1.85:floors===2?2.25:2.7
  const rise=Math.min(Math.tan(angle)*width/2,space)*100
  if(rise<30)return
  const hip=!plan&&type!=='outbuilding'&&type!=='hall'&&cap.length-cap.width>200&&chance(seed,9)<(period<3?.22:.08)
  const overhang=type==='outbuilding'?25:type==='block'?40:period===6?40:55
  return {shape:{rise,hip,overhang,wings:plan?.wings},body:plan?.frame}
}
