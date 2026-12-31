import {exposedBase,groundLine,pavement,uphillSill,wallCoverage,openingMap,type Triangle} from './solid/openings.js'
import {shopsInFrontOf,BOARD,frontRows,occupiedBays,type BayPlane,type FrontRow} from './solid/fronts.js'
import {shopsOf} from './shopfronts/model.js'
import {SIZE,type Tile} from '../ground/spatial.js'
import {ages,plotNumber,slotOf} from '../../render/standing.js'
import {sashFlag} from './stone/survey.js'
import {AGES,ageOf} from './residential/sashes.js'
import {coursed} from './residential/districts.js'
import {modelled} from '../../render/models.js'
import * as T from 'three'
import {shareShaders} from '../../render/gpu/forget.js'
import {clamp} from '../../core/route.js'
import {distantCity,type BuildingColour,type BuildingFinish} from '../ground/distant.js'
import {roofFinish,sheet,setback,soffit,vault,deck,type WallExtent} from './roof.js'
import {gateways,type Gateway} from './solid/gateways.js'
import {hall,unglazed} from './halls.js'
import {finite,list,record} from '../../core/rc.js'
import {complete,type Work} from '../../core/works.js'
import {skyline} from './heights.js'
import {dress,neighbours,outlines,skylineRows,type Row,type Finish} from './residential/dress.js'
import {blankGable,blindEnd,frontScore,registerFacts,secondTone,slabHouse,tiled} from './residential/typology.js'
import {stationShells} from './residential/stations.js'
import type {Ring} from './solid/outline.js'
import type {PitchedRoof} from './solid/pitched.js'
import {createFacade,FacadeMaterial} from './facade.js'
import {COPING} from './masonry.js'
import type {Sky,SkyUniforms} from '../../render/weather.js'
import {window,type ShopLight} from '../../render/optics/lamps.js'
import {WINDOW as FACES} from '../../render/gpu/lamplight.js'
import {NIGHTLONG} from '../../render/shop-hours.js'
import {initialLevel} from '../../render/levels.js'
import {elevation} from '../ground/spatial.js'

interface Building extends BuildingFinish,Finish {
  rings?:unknown
  tri:Int16Array|Int32Array
  renderTri?:Float64Array
  renderSource?:Uint32Array
  mesh?:boolean
  landmark?:string|null
  ratu?:number|null
  year?:number|null
  sompa?:{fronts?:unknown}|null
}
interface BuildingTile {
  h?:Int16Array
  x:number
  z:number
  key?:string
  buildings:readonly unknown[]
}
// Without weather the kit only builds shapes.
type WeatherUniforms={u?:SkyUniforms&Pick<Sky['u'],'grains'>}
interface Plane extends WallExtent,BayPlane {
  finish:number;occupied:number;offset:number
  // Ground heights follow the window cells of this wall.
  /** 1 for a house that stands on its own ground line, 2 for one whose ground line is only drawn. */
  grounded:0|1|2
  drain?:number
  /** At which floor the course above the street floor runs, counted from the base. The walls of one front share it. */
  coping?:number
  triangles:Triangle[]
  nx:number;ny:number;nz:number;distance:number
  /** A short end without windows, in the second tone of the house. */
  gable?:boolean
  /** The passage that this wall lines. It has no windows. */
  lane?:Gateway
  /** The triangles of a warped front that do not lie on its broadest plane. */
  bends?:Bend[]
}
interface Bend {tri:Triangle;nx:number;ny:number;nz:number;distance:number}
interface Face {q:number;nx:number;ny:number;nz:number;plane:Plane|undefined}
interface Attributes {
  pos:Float32Array;rgb:Float32Array;norm:Float32Array
  field:Float32Array;type:Float32Array
}
type Mesh=T.Mesh<T.BufferGeometry,FacadeMaterial>
interface BuildingKit {
  /** `deep` walls show their depth. They cost more to make and to draw. */
  build(tile:BuildingTile,suppressed:ReadonlySet<number|string|null|undefined>,deep?:boolean):Mesh|null
  /** The same, a house at a time. Finish one tile before the next. */
  steps(tile:BuildingTile,suppressed:ReadonlySet<number|string|null|undefined>,deep?:boolean):Work<Mesh|null>
  entrances:WeakMap<BuildingTile,Entry[]>
  plaster:FacadeMaterial
  fronts?:unknown
}
const unrestricted:ReadonlySet<string>=new Set()

function colourTuple(value:unknown):value is BuildingColour {
  if(!list(value)||value.length!==4)return false
  const [wall,w,roof,r]=value
  const color=(item:unknown)=>item===null||finite(item)||typeof item==='string'
  return color(wall)&&color(roof)&&finite(w)&&finite(r)
}

// The shared hydrator owns triangle decoding. This pass consumes only the
// renderer hints it actually understands, without changing the stored tile.
function building(value:unknown):value is Building {
  if(!record(value))return false
  const {id,kind,base,top,seed,tri,mesh,facade,floors,ratu,year,landmark,colour,sompa}=value
  return typeof id==='string'&&typeof kind==='string'&&finite(base)&&finite(top)&&finite(seed)
    &&(tri instanceof Int16Array||tri instanceof Int32Array)&&tri.length%9===0
    &&((value.renderTri===undefined&&value.renderSource===undefined)||
      (value.renderTri instanceof Float64Array&&value.renderSource instanceof Uint32Array&&
       value.renderTri.length===value.renderSource.length*9))
    &&(value.postwar===undefined||typeof value.postwar==='boolean')
    &&(mesh===undefined||typeof mesh==='boolean')
    &&(facade==null||typeof facade==='string')&&(floors==null||finite(floors))
    &&(ratu==null||finite(ratu))&&(year==null||finite(year))
    &&(landmark==null||typeof landmark==='string')
    &&(value.register===undefined||registerFacts(value.register))
    &&(colour==null||colourTuple(colour))&&(sompa==null||record(sompa))
}


const palette:Readonly<Partial<Record<string,readonly number[]>> & {apartment:readonly number[]}>={
  small:      [0x9e9783,0xafaba0,0x897462,0x777d78],
  works:      [0x938982,0xb6b8ae,0x995640,0x919a9f],
  campus:     [0xa25239,0xb36a4c,0x854633,0xb98265],
  civic:      [0xe8ddbf,0xe6c78a,0xc0ad9a,0xcfa77a],
  timber:     [0x985139,0xd3c08e,0x7d978f,0xebe4ce,0xc3ac6f],
  classic:    [0xeac690,0xf1dfbd,0xd8b098,0xebe5ce,0xabbbb0,0xd5a275,0xe9ce90],
  jugend:     [0xe0ab70,0xd6956e,0xdcb77d,0xcaae89,0xb7b680,0xf2dfa8,0xbe8160],
  functional: [0xdad7c8,0xf0e3c2,0xdfc79e,0xd3d1ba,0xca9e7a],
  apartment:  [0xd5d0ba,0xb29980,0xe2daca,0xc5c7bf,0xe4c69e,0xbdaa96],
  waterfront: [0xe5e2d9,0xc2bdb2,0xc78558,0xdfdfdf,0x965840,0x414c4b],
  modern:     [0xd8d6cb,0xe6ded4,0xc8bcac,0xe1e0d5,0xa08273,0x9da2a0],
  office:     [0x9a9287,0x737f86,0xc7b99b,0x727677,0xaaa79c,0xddd4c3],
  garage:     [0x919a9c,0xb8b8b2,0x737e83,0xc0bcb1],
  station:    [0x8d9294,0xa9aaa6,0x6f777b],
  mall:       [0xa79b8c,0x9a9287,0xb3aca0],
  hall:       [0xb7bdbe],
}
const roof=[0x595b5e,0x797676,0x697373,0x525b60,0x6d7476,0x815b4b,0x535e5c,0x455258]
const kind=Object.keys(palette)
const hash=(v:number)=>{
  v=(Math.imul(v^v>>>16,0x7feb352d))
  v=(Math.imul(v^v>>>15,0x846ca68b))
  return (v^v>>>16)>>>0
}
const color=new T.Color()
// A masonry frame does not imply a bare red facade. Plaster and pale
// brick are common in the inner city and the contemporary harbour blocks.
function bareBrick(b:BuildingFinish){
  if(b.facade!=='brick')return false
  if(['classic','jugend','functional','civic'].includes(b.kind))return b.seed%6===0
  return true
}
// Glazed walkways, lift towers and greenhouses are mapped as sheds. They get the wide panes of an office between dark frames.
const glazed=(b:BuildingFinish)=>b.facade==='glass'&&(b.kind==='small'||b.kind==='timber')
const frames=[0x5a6874,0x6c7985,0x4d5964,0x7d8892]
// Mappers write pure red or yellow for a painted wall. Real paint is never
// that strong in daylight, so hold the hue and limit how far it leaves grey.
function painted(hex:number){
  const v=[hex>>16,hex>>8&255,hex&255],top=Math.max(...v),span=top-Math.min(...v),limit=top*.62
  if(span<=limit)return hex
  const [r,g,b]=v.map(c=>Math.round((top-(top-c)*limit/span)*.92))
  return r<<16|g<<8|b
}
function gradeSwatch(b:BuildingFinish,fallback:number,offset:0|2=0){
  const c=b.colour
  if(!c)return fallback
  const sample=c[offset]
  if(sample==null)return fallback
  // Wall samples are already sRGB. Even a weak one beats an invented hue.
  if(offset===0)return painted(color.set(sample).getHex())
  const support=c[3]
  const weight=support>=.65?.87:support>=.45?.59:.22
  return color.setHex(fallback).lerp(new T.Color(sample),weight).getHex()
}
// Geometry 20 predates the OSM use finishes. Keep the same swatches on rebuilt tiles.
type TapiolaFinish='office'|'modern'|'apartment'|'works'
const tapiola:ReadonlyMap<string,TapiolaFinish>=new Map<string,TapiolaFinish>([
  ['bw45768233','office'],['bw45768241','office'],['bw542372266','office'],
  ['bw713901958','office'],['bw791123148','office'],['bw1175012008','office'],
  ['bw83631650','modern'],['bw129693726','modern'],['bw147105346','modern'],
  ['bw496361774','modern'],['bw496361775','modern'],['bw496361776','modern'],
  ['bw713901959','modern'],['bw713901960','modern'],['bw713901961','modern'],
  ['bw931664030','modern'],['bw1012764543','modern'],['bw1012764544','modern'],
  ['bw1012764545','modern'],['bw1012764546','modern'],['bw1177599780','modern'],
  ['bw45768278','apartment'],['bw408585872','apartment'],['br384628','apartment'],
  ['bw537343831','works'],
])
function tapiolaFinish(b:BuildingFinish & Pick<Building,'year'|'ratu'|'landmark'>){
  if(b.year||b.ratu||b.landmark||b.facade||b.postwar)return
  const finish=tapiola.get(b.id)
  if(b.kind==='classic'||b.kind===finish)return finish
}

// The two wings facing Tapuliaukio share a brick arcade and commercial glazing.
const tapuli:ReadonlySet<string>=new Set(['br1326897','bw37791445'])
// Plain extrusions take their type from the packed use, size and neighbourhood.
// Surveyed shells and buildings with their own finish keep it.
export const ordinary=(b:{id:string})=>!hall(b.id)&&!stationShells.has(b.id)&&!tapiola.has(b.id)&&!tapuli.has(b.id)

// Broad fields of mineral paint between the granite base and roof.
// With no wall sample, choose one finish for the house across tiles.
// Measured render in the city is mostly cream and pale grey, and measured
// brick is more often buff than red, so strong colours stay the exception.
// A third yellow and ochre, a third warm cream and sand. Reserve
// the last third for sage, rose, warm grey and occasional iron red.
const limewash=[
  [0xf3d4a9,0xefd39f,0xecc19e,0xf5dba5,0xecca9e,0xdfab67],
  [0xedd8b6,0xe9ceab,0xf1dfc2,0xdfc49e,0xf2deb3,0xe7d2ad],
  [0xbcc4a5,0xcac9ab],[0xe3b19c,0xd3a38e],[0xcebfac],[0xb87c66],
]
const paints=limewash.flat()
const paint=(seed:number)=>paints[Math.floor(hash(seed)*paints.length/2**32)]
type Front=Row&Pick<BuildingFinish,'seed'|'colour'|'kind'>

// Survey outlines are rounded to decimetres. Require a metre of shared
// frontage so a corner contact alone cannot change a house's paint.
function adjoining(a:Row['ring'],b:Row['ring']){
  for(let i=0;i<a.length;i++){
    const [x,z]=a[i],[u,v]=a[(i+1)%a.length],dx=u-x,dz=v-z,len=Math.hypot(dx,dz)
    if(len<1)continue
    for(let j=0;j<b.length;j++){
      const [p,q]=b[j],[r,t]=b[(j+1)%b.length]
      if(Math.abs((p-x)*dz-(q-z)*dx)>.25*len||Math.abs((r-x)*dz-(t-z)*dx)>.25*len)continue
      const start=((p-x)*dx+(q-z)*dz)/len,end=((r-x)*dx+(t-z)*dz)/len
      if(Math.min(len,Math.max(start,end))-Math.max(0,Math.min(start,end))>=1)return true
    }
  }
  return false
}

// Both levels use the same simplified footprints in building ID order.
export function plasterPaint(rows:readonly Front[]){
  const fronts=rows.filter(b=>b.kind==='classic'||b.kind==='jugend'||b.kind==='functional')
  if(!fronts.length)return new Map<string,number>()
  const limits=new Map<Front,number[]>()
  for(const b of fronts){
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
    for(const [x,z] of b.ring){x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1)}
    limits.set(b,[x0-.25,x1+.25,z0-.25,z1+.25])
  }
  fronts.sort((a,b)=>Number(b.colour?.[0]!=null)-Number(a.colour?.[0]!=null)||(a.id<b.id?-1:a.id>b.id?1:0))
  const chosen=new Map<string,number>(),families=new Map<string,number>()
  for(const b of fronts){
    if(families.has(b.id))continue
    const mapped=b.colour?.[0]
    if(mapped!=null){
      const sample=new T.Color(mapped)
      let best=Infinity
      limewash.forEach((family,i)=>{
        for(const hex of family){
          const c=color.setHex(hex),d=(sample.r-c.r)**2+(sample.g-c.g)**2+(sample.b-c.b)**2
          if(d<best){best=d;families.set(b.id,i)}
        }
      })
      continue
    }
    const blocked=new Set<number>()
    const [west,east,north,south]=limits.get(b)!
    for(const a of fronts){
      const family=families.get(a.id)
      if(family===undefined||blocked.has(family))continue
      const [x0,x1,z0,z1]=limits.get(a)!
      if(x0<=east&&x1>=west&&z0<=south&&z1>=north&&adjoining(b.ring,a.ring))blocked.add(family)
    }
    const first=paint(b.seed),start=limewash.findIndex(f=>f.includes(first))
    let family=start
    for(let i=1;i<limewash.length&&blocked.has(family);i++)family=(start+i)%limewash.length
    families.set(b.id,family)
    const tones=limewash[family]
    chosen.set(b.id,family===start?first:tones[hash(b.seed)%tones.length])
  }
  return chosen
}
const clay=[0x966353,0xbca38d,0xd1bca2,0xb08468,0x8f6557,0xd9c4a0]
// The tones above were chosen for a photograph of red clay that is laid over them. Ultra draws each brick itself and needs the colour of the
// brick: half of the houses red to brown, as in the streets of the city, and half buff.
const burnt=[0x8c5340,0xbf9f7f,0xd1bca2,0x96604a,0x774b3d,0xd9c4a0]
/** Fired clay as it looks from the pavement. From the air even red brick is a pale pink beige, and a grey one is greenish. The redder the
 * sample, the nearer it comes to a real red-brown brick. The rest stays buff or the warm grey of sand-lime brick. */
export function firedClay(c:T.Color,own:number){
  c.setRGB(c.r+1e-3,c.g+1e-3,c.b+1e-3)
  const grey=.2126*c.r+.7152*c.g+.0722*c.b,red=T.MathUtils.smoothstep(c.r/c.g,1.12,1.5)
  const g=1/Math.max(c.r/c.g,1.03+.03*own,Math.min((c.r/c.g)**(1+2*red),2.3+.5*own)),b=g/Math.max(c.g/c.b,1.12+.48*Math.sqrt(red))
  return c.setRGB(1,g,b).multiplyScalar(T.MathUtils.lerp(grey,Math.min(grey,.105+.05*own),red)/(.2126+.7152*g+.0722*b))
}
const cutStone=[0xbab9af,0xe3d7c6,0x9ca5a6,0xb49588]
/** The coat of a wall as it looks after years in the street. A picture from the air is pale and greenish, and beside a photograph from the
 * pavement every house would be the same grey. So Ultra gives a wall back the warmth of its lime, a bit more or less of it from house to house.
 * Soot shows on a pale wall and hardly on a dark one. */
function lived(b:BuildingFinish,hex:number){
  const own=(n:number)=>hash(b.seed*31+n)/2**32,c=color.setHex(hex),sampled=b.colour?.[0]!=null,measured=sampled&&!bareBrick(b)
  if(sampled&&!measured)firedClay(c,own(1))
  if(measured)c.setRGB(c.r*(1.06+.05*own(1)),c.g*(.97-.04*own(2)),c.b*(.93-.07*own(3)))
  const grey=.2126*c.r+.7152*c.g+.0722*c.b,more=measured?1+.5*own(4):1,value=(.84+.17*own(5))*(1-Math.min(.2,.6*grey)),part=(v:number)=>Math.max(0,grey+(v-grey)*more)*value
  return c.setRGB(part(c.r),part(c.g),part(c.b)).getHex()
}
const swatch=(b:BuildingFinish & Finish & {landmark?:string|null},plaster?:number)=>
  modelled()&&!hall(b.id)&&!glazed(b)?lived(b,mapped(b,plaster)):mapped(b,plaster)
function mapped(b:BuildingFinish & Finish & {landmark?:string|null},plaster?:number){
  const own=hall(b.id)
  if(own)return own.wall
  // A mapped colour is that of the glass, so it only tints the frames.
  if(glazed(b)){
    const tone=frames[hash(b.seed)%frames.length],tint=b.colour?.[0]
    return tint?color.setHex(tone).lerp(new T.Color(tint),.18).getHex():tone
  }
  if(b.tint)return gradeSwatch(b,b.tint.wall)
  const finish=tapiolaFinish(b)
  if(finish==='office')return gradeSwatch(b,0xe3e2da)
  if(finish==='modern')return gradeSwatch(b,0xeeede7)
  const k=finish??b.kind
  if(!finish&&!b.landmark&&ordinary(b)&&b.colour?.[0]==null){
    const tones=bareBrick(b)?modelled()?burnt:clay:b.facade==='stone'?cutStone:
      k==='jugend'||k==='classic'||k==='functional'?paints:null
    if(tones===paints)return plaster??paint(b.seed)
    if(tones)return tones[hash(b.seed)%tones.length]
  }
  const brick=k==='campus'||k==='works'?
    [0x9a6050,0x9e5945,0xa26b58,0xb78064,0xa57462,0x934c40]:
    [0xd6c6b1,0xa86c57,0xb6977a,0xe1d8ce,0x98675b,0x856659,0xb78665,0xcbac8f,0xaa8268,0x977263,0xd3c6b5]
  const a=bareBrick(b)?brick:palette[k]||palette.apartment
  return gradeSwatch(b,a[hash(b.seed)%a.length])
}
/** The colour of the sheet on a roof. */
export const roofTone=(b:unknown)=>building(b)?metal(b):roof[0]
function metal(b:BuildingFinish & Finish){
  const own=hall(b.id)
  if(own)return own.roof
  if(glazed(b))return roof[hash(b.seed+17)%roof.length]
  if(b.tint)return gradeSwatch(b,b.tint.roof,2)
  if(b.kind==='jugend'&&b.seed%5===1)return 0x507d70
  if(b.kind==='timber'&&b.seed%3===0)return 0x98452c
  return gradeSwatch(b,roof[hash(b.seed+17)%roof.length],2)
}

// An underside above the datum can be a through passage or a split floor.
// Require a horizontal floor just inside the existing door as well.
function supportedFloor(b:Building,x:number,z:number){
  if(b.renderTri)return false
  const a=b.tri,base=Math.round(b.base*100)
  let supported=false
  for(let i=0;i<a.length;i+=9){
    const u=a[i+3]-a[i],v=a[i+5]-a[i+2],w=a[i+6]-a[i],t=a[i+8]-a[i+2]
    const area=u*t-v*w
    if(area<=0)continue
    if(a[i+1]!==base||a[i+4]!==base||a[i+7]!==base)return false
    const dx=x*100-a[i],dz=z*100-a[i+2]
    const r=dx*t-dz*w,s=u*dz-v*dx
    if(r>=0&&s>=0&&r+s<=area)supported=true
  }
  return supported
}

interface Entry {
  x:number;z:number;nx:number;nz:number
  floor:number;before:number;after:number;low:number;high:number
}

// Bound every triangle under the door and the first half metre outside.
// Using all enclosing grid vertices overestimates relief on a diagonal,
// which is preferable to treating a bank or a ramp as a level landing.
function threshold(building:Building,h:Int16Array,p:Plane,center:number,radius:number,floor:number,step:number,
                   head:number,cx:number,cz:number,inspect?:(entry:Entry)=>void){
  const det=p.dx*p.nz-p.dz*p.nx
  if(!(Math.abs(det)>.99&&radius>0&&radius<4&&h.length===193**2))return 3
  const d=p.distance*.01
  const x=(center*p.nz-d*p.dz)/det,z=(d*p.dx-center*p.nx)/det
  const a=Math.abs(radius*p.nz/det),b=Math.abs(radius*p.nx/det)
  const left=Math.floor(96+x-a+Math.min(0,.5*p.nx)),right=Math.ceil(96+x+a+Math.max(0,.5*p.nx))
  const start=Math.floor(96+z-b+Math.min(0,.5*p.nz)),end=Math.ceil(96+z+b+Math.max(0,.5*p.nz))
  let low=NaN,high=NaN
  if(left>=0&&right<=192&&start>=0&&end<=192){
    low=Infinity;high=-Infinity
    for(let k=start;k<=end;k++)for(let i=left;i<=right;i++){
      const cm=h[k*193+i]
      low=Math.min(low,cm);high=Math.max(high,cm)
    }
  }
  // Keep the original sill byte (3) unless the whole width is
  // slightly buried. Round up to leave the glass clear of the landing.
  let byte=3
  if(low>=Math.round(floor*100)+10&&high<=Math.round(floor*100)+22&&high-low<=8&&
     supportedFloor(building,x-.1*p.nx,z-.1*p.nz)){
    const raised=Math.ceil(((high+2)*.01-floor)*255/step)
    if((head-raised/255)*step>=2.05)byte=raised
  }
  inspect?.({x:cx+x,z:cz+z,nx:p.nx,nz:p.nz,floor,before:floor+3*step/255,
    after:floor+byte*step/255,low:low*.01,high:high*.01})
  return byte
}

export function inspectEntries(tile:BuildingTile,fronts:unknown,visit:(id:string,entry:Entry)=>void){
  const front=(b:Building)=>record(fronts)?fronts[b.id]:undefined
  for(const {b} of complete(dressTile(tile.buildings.filter(building),tile.x+96,tile.z+96,front))){
    const rows=frontRows(front(b))
    layout(b,tile.x+96,tile.z+96,[0,0,0,0],rows,tile.h,e=>visit(b.id,e))
  }
}

type Ground=ReturnType<typeof groundLine>
type Doors=ReadonlyMap<Plane,ReadonlySet<number>>

// Put front doors in bays where the floor is close to the ground outside. A
// house gets one or two, a terrace one per home, and a block one per wall.
function doorways(b:Building,planes:readonly Plane[],soil:ReadonlyMap<Plane,Ground>,longest:number,storey:number):Doors{
  const rows:{p:Plane;bays:{i:number;miss:number}[]}[]=[]
  for(const p of planes){
    const line=soil.get(p)
    if(!line||p.spans<1||p.bottom>b.base+.2||p.top<b.base+2.2)continue
    const pitch=(p.hi-p.lo)/p.spans,bays:{i:number;miss:number}[]=[]
    for(let i=0;i<p.spans;i++){
      const u=p.lo+(i+.5)*pitch,heights=[line(u-.28*pitch),line(u),line(u+.28*pitch)].map(y=>y-b.base)
      const low=Math.min(...heights),high=Math.max(...heights)
      if(low<-.6||high>Math.min(.5,storey-2.35))continue
      bays.push({i,miss:Math.max(-low,high*1.5)+Math.abs((i+.5)/p.spans-.5)*.3+hash(b.seed+i*13+Math.round(p.lo*5))%16*.01})
    }
    if(bays.length)rows.push({p,bays:bays.sort((a,c)=>a.miss-c.miss)})
  }
  const doors=new Map<Plane,Set<number>>()
  if(b.type==='block'||b.type==='pavilion'){
    for(const {p,bays} of rows)if(p.hi-p.lo>longest*.45)doors.set(p,new Set([bays[0].i]))
    return doors
  }
  rows.sort((a,c)=>a.bays[0].miss-(a.p.hi-a.p.lo)/longest-(c.bays[0].miss-(c.p.hi-c.p.lo)/longest))
  if(b.type==='row'&&rows.length){
    const [{p,bays}]=rows
    doors.set(p,new Set(bays.filter(({i})=>i%2===b.seed%2||p.spans===1).map(({i})=>i)))
    return doors
  }
  for(const {p,bays} of rows.slice(0,b.type==='hall'?4:2))doors.set(p,new Set([bays[0].i]))
  return doors
}

// Cells of a sheet-clad wall. The last byte says what fills the opening:
// 170 is shop glazing, 255 a loading door and 85 a high window.
function hallBays(b:Building,p:Plane,levels:number,storey:number,shopfront:boolean,doors:Doors|undefined,line:Ground,atlas:number[]){
  // Without a strip, tall narrow lights break up the sheet, on some short walls too.
  const pitch=(p.hi-p.lo)/p.spans,fits=wallCoverage(p.triangles),strip=hash(b.seed+3)%5<3
  for(let i=0;i<p.spans;i++)for(let j=0;j<levels;j++){
    const center=p.lo+(i+.5)*pitch,y=b.base+j*storey,top=j===levels-1
    const place=(half:number,low:number,high:number,code:number)=>{
      const reach=Math.min(half,.495)*pitch
      let sill=low
      if(line)sill=Math.max(low,(Math.max(line(center-reach),line(center),line(center+reach))+(code===85?.6:.06)-y)/storey)
      if((high-sill)*storey<(code===85?.5:1.9)||!fits(center-reach,center+reach,y+sill*storey,y+high*storey))return false
      atlas.push(Math.round(half*255),Math.round(sill*255),Math.round(high*255),code)
      return true
    }
    if(j===0&&shopfront&&place(.5,.02,.6,170))continue
    // Loading doors need the ground, so the skyline leaves them out.
    if(j===0&&line&&(b.type==='hall'&&hash(b.seed+i*11+Math.round(p.lo))%3===0||doors?.get(p)?.has(i))&&
       Math.abs(line(center)-b.base)<.5&&place(Math.min(.4,1.9/pitch),0,Math.min(.8,3.7/storey),255))continue
    // Shops keep a tall window here and there on their other sides.
    if(j===0&&b.type==='shop'&&line&&!shopfront&&hash(b.seed+i*7+Math.round(p.lo*3))%4===0&&place(.3,.12,.6,170))continue
    if(top&&strip&&place(.5,.66,.84,85))continue
    if(top&&!strip&&(p.spans>2?i%3===hash(b.seed+5)%3:i===0&&hash(b.seed+Math.round(p.lo*7))%2===0)&&place(.16,.3,.84,85))continue
    atlas.push(0,0,0,0)
  }
}

// Surveyed shells without a mapped use are all filed as small, sports halls
// too. Read the size off the roof, which the skyline shares.
function unmapped(b:Building):number{
  if(!b.mesh||b.type||b.landmark||!ordinary(b))return 0
  const a=b.tri
  let area=0
  for(let i=0;i<a.length;i+=9)area+=Math.max(0,(a[i+5]-a[i+2])*(a[i+6]-a[i])-(a[i+3]-a[i])*(a[i+8]-a[i+2]))/2e4
  return area>300?15:area>75?4:0
}

/** The top of the visible wall at a distance along it. */
function crown(p:Plane,u:number){
  let top=-Infinity
  for(const tri of p.triangles)for(let i=0;i<3;i++){
    const [a,y]=tri[i],[b,v]=tri[(i+1)%3]
    if(u<Math.min(a,b)-.01||u>Math.max(a,b)+.01)continue
    top=Math.max(top,Math.abs(a-b)<.02?Math.max(y,v):y+(v-y)*clamp((u-a)/(b-a),0,1))
  }
  return top
}

/** Where the eaves run over one bay. The survey cuts a front into pieces, so a piece with more wall above it has none. */
function eaves(p:Plane,planes:readonly Plane[],lo:number,hi:number):[number,number]|undefined{
  const inset=Math.min(.05,(hi-lo)*.1),a=crown(p,lo+inset),b=crown(p,hi-inset),mid=(lo+hi)/2
  if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>(hi-lo)*.12)return
  for(const o of planes)if(o!==p&&o.finish===0&&o.dx===p.dx&&o.dz===p.dz&&o.lo<mid&&o.hi>mid&&o.top>a+.4&&
    Math.abs((o.x-p.x)*p.nx+(o.z-p.z)*p.nz)<.8&&crown(o,mid)>Math.max(a,b)+.4)return
  return [a,b]
}

/** The survey bends or twists a wall along the diagonal of a triangle. Both sides are one front with one row of windows,
 * so every plane that meets a broader one along such a seam joins it. A front that turns does so at an upright edge. */
function wholeFronts(a:ArrayLike<number>,walls:readonly Face[],planes:readonly Plane[]){
  const joined=new Map<Plane,Plane>()
  const alike=(p:Plane,o:Plane,least=TWIST)=>p.nx*o.nx+p.ny*o.ny+p.nz*o.nz>=least
  const bent=new Set(planes.filter(p=>planes.some(o=>o!==p&&alike(p,o))))
  if(!bent.size)return joined
  const edges=new Map<number,Plane>(),beside=new Map<Plane,Set<Plane>>()
  for(const {q,plane} of walls){
    if(!plane||!bent.has(plane))continue
    for(let e=0;e<9;e+=3){
      const i=q+e,j=q+(e+3)%9
      if(Math.hypot(a[i]-a[j],a[i+2]-a[j+2])<100)continue
      // Along a level seam a wall may also lean back above, so there both sides have to be nearly one plane.
      const slanted=Math.abs(a[i+1]-a[j+1])>100
      // Both sides see the same middle of the seam, in whole centimetres.
      const key=((a[i+1]+a[j+1])*2**18+a[i]+a[j])*2**18+a[i+2]+a[j+2]
      const other=edges.get(key)
      if(!other)edges.set(key,plane)
      else if(other!==plane&&alike(plane,other,slanted?TWIST:WARP))for(const [p,o] of [[plane,other],[other,plane]])beside.set(p,(beside.get(p)??new Set()).add(o))
    }
  }
  // The planes come in the order of their broadest triangles.
  const main=new Set<Plane>()
  for(const p of planes){
    if(joined.has(p)||!beside.has(p))continue
    main.add(p)
    const front=[p]
    for(const at of front)for(const o of beside.get(at)??[])if(!main.has(o)&&!joined.has(o)&&alike(p,o)){joined.set(o,p);front.push(o)}
  }
  return joined
}
/** The cosines of 12 and of 3 degrees. A front whose eaves do not run along its foot is twisted by this much over its length. */
const TWIST=.978,WARP=.9986

function layout(b:Building,cx:number,cz:number,atlas:number[],rows?:readonly FrontRow[],h?:Int16Array,inspect?:(entry:Entry)=>void,deep=false,shops=rows){
  const a=b.tri
  const boards=Math.max(-Infinity,...(shops??[]).flatMap(row=>row.shops.map(({y})=>finite(y)?y+BOARD:-Infinity)))
  const fitted=sashFlag(b)===2
  const street=!b.landmark&&!b.sompa&&!fitted?h:undefined
  const grade=rows?.length?undefined:street
  const base=b.base
  const use=hall(b.id)?.kind??tapiolaFinish(b)??(glazed(b)?'office':b.kind)
  const id=kind.indexOf(use),surface=id===-1?8:id
  // The glazed podium of a mall keeps the office bays.
  const mall=use==='mall',typ=mall?11:surface||unmapped(b)
  const height=b.top-base
  const floorH=(typ===3||typ===5?4.05:typ===6||typ===11?3.7:typ===1?4.6:typ===15?5:3.18)
  const estimated=b.mesh&&height>7?height*.865:height
  const num=clamp(Number(b.floors)||Math.round(estimated/floorH),1,55)
  const stories=clamp(estimated/num,floorH*.90,floorH*1.14)
  const bay=(b.bay??[3.65,4.4,2.93,3.54,2.33,2.97,2.79,3.1,3.35,3.15,3.42,2.72,3.2,3.2,3.2,5][typ])*(.964+hash(b.seed+4)%12*.007)

  // Collect triangles on the same facade plane before setting out window bays.
  // This keeps mullions aligned across triangulation diagonals.
  const source:Face[]=[],planes:Plane[]=[]
  for(let q=0;q<a.length;q+=9){
    const ux=a[q+3]-a[q],uy=a[q+4]-a[q+1],uz=a[q+5]-a[q+2]
    const vx=a[q+6]-a[q],vy=a[q+7]-a[q+1],vz=a[q+8]-a[q+2]
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
    const l=Math.sqrt(nx*nx+ny*ny+nz*nz)
    if(l<1)continue
    nx/=l;ny/=l;nz/=l
    source.push({q,nx,ny,nz,plane:undefined})
  }
  // Start with the broad faces. All vertices must fit the candidate plane.
  // A rounded bearing and a single vertex can split a long diagonal or
  // merge a recessed wall with the street front.
  const walls=source.filter(f=>Math.abs(f.ny)<=.29)
  const span=(q:number)=>Math.max(a[q],a[q+3],a[q+6])-Math.min(a[q],a[q+3],a[q+6])
    +Math.max(a[q+2],a[q+5],a[q+8])-Math.min(a[q+2],a[q+5],a[q+8])
  walls.sort((a,b)=>span(b.q)-span(a.q)||a.nx-b.nx||a.nz-b.nz)
  for(const f of walls){
    const {q,nx,ny,nz}=f
    let p=planes.find(p=>{
      const dot=nx*p.nx+ny*p.ny+nz*p.nz
      if(dot<.9995)return false
      const tolerance=dot>1-1e-12?.001:1.6
      for(let j=q;j<q+9;j+=3)
        if(Math.abs(a[j]*p.nx+a[j+1]*p.ny+a[j+2]*p.nz-p.distance)>tolerance)return false
      return true
    })
    if(!p){
      const theta=Math.round(Math.atan2(nx||0,nz)*38)/38
      p={x:a[q]*.01,z:a[q+2]*.01,dx:Math.cos(theta),dz:-Math.sin(theta),lo:Infinity,hi:-Infinity,
        bottom:Infinity,top:-Infinity,area:0,finish:0,spans:0,occupied:0,offset:0,grounded:0,triangles:[],
        nx,ny,nz,distance:a[q]*nx+a[q+1]*ny+a[q+2]*nz}
      planes.push(p)
    }
    f.plane=p
  }
  const joined=wholeFronts(a,walls,planes)
  for(const {q,plane:own} of walls){
    if(!own)continue
    const p=joined.get(own)??own
    const point=(j:number):[number,number]=>[(a[j]*p.dx+a[j+2]*p.dz)*.01,a[j+1]*.01]
    const tri:Triangle=[point(q),point(q+3),point(q+6)]
    if(p!==own)(p.bends??=[]).push({tri,nx:own.nx,ny:own.ny,nz:own.nz,distance:own.distance})
    if(!b.renderTri)p.triangles.push(tri)
    const [u,v,w]=tri
    p.area+=.5*Math.abs((v[0]-u[0])*(w[1]-u[1])-(w[0]-u[0])*(v[1]-u[1]))
    for(const [x,y] of tri){
      p.lo=Math.min(p.lo,x);p.hi=Math.max(p.hi,x)
      p.bottom=Math.min(p.bottom,y);p.top=Math.max(p.top,y)
    }
  }
  if(joined.size){
    for(const f of walls)f.plane=f.plane&&(joined.get(f.plane)??f.plane)
    planes.splice(0,planes.length,...planes.filter(p=>!joined.has(p)))
  }
  // Keep the original survey for floor heights and bay numbers. Only the
  // visible part of each wall can hold a window after a party-wall cut.
  let faces=source
  if(b.renderSource&&b.renderTri){
    faces=[]
    const positions=b.renderTri
    let cursor=0
    for(let i=0;i<b.renderSource.length;i++){
      const original=b.renderSource[i]*9,q=i*9
      while(cursor<source.length&&source[cursor].q<original)cursor++
      const face=source[cursor]
      if(!face||face.q!==original)continue
      faces.push({...face,q})
      const p=face.plane
      if(!p)continue
      const point=(j:number):[number,number]=>[(positions[j]*p.dx+positions[j+2]*p.dz)*.01,positions[j+1]*.01]
      p.triangles.push([point(q),point(q+3),point(q+6)])
    }
  }
  // Only houses close by have the ground of their tile, and nobody sees into a passage from afar.
  const lanes=h?gateways(b.renderTri??a,base):[]
  // Estimate the occupied envelope from the dominant lengths of vertical faces.
  let highest=base+estimated,longest=0,main:Plane|undefined
  for(const p of planes){
    const width=p.hi-p.lo
    p.finish=b.mesh?roofFinish(p,base,height,stories):0
    if(p.finish<0)continue
    if(p.finish!==setback&&(width>longest||width===longest&&p.top>highest)&&p.top>base+estimated*.63){longest=width;highest=p.top;main=p}
    p.spans=width<1.36?0:Math.max(1,Math.round(width/bay))
    p.lane=p.finish===0?lanes.find(l=>Math.abs(p.top-l.ceiling)<.02&&p.bottom<l.ceiling-1.5):undefined
    if(p.lane)p.spans=0
    p.occupied=occupiedBays(p,rows,cx,cz)
  }
  const storeys=clamp((highest-base)/num,stories*.9,stories*1.11)
  const levels=clamp(Math.round((highest-base)/storeys),1,60)
  const storey=clamp((highest-base)/levels,2.64,5.25)
  // Dressed buildings stand on their own ground line. Pick doors where the
  // floor meets it.
  const soil=b.type&&grade?new Map(planes.map(p=>[p,p.finish===0&&Math.abs(p.ny)<1e-6?groundLine(grade,p):undefined])):undefined
  // Surveyed frames can begin several storeys below the street. Their
  // blank bays need the real ground line on every graphics level.
  const lines=()=>h&&new Map(planes.map(p=>[p,p.finish===0&&Math.abs(p.ny)<.05?groundLine(h,p):undefined])),foot=soil??(deep||fitted?lines():undefined)
  const doors=soil?doorways(b,planes,soil,longest,storey):undefined
  let front=-Infinity
  if(b.type==='shop')for(const p of planes)if(p.hi-p.lo>longest*.55)front=Math.max(front,frontScore(b.seed,p.dx,p.dz))
  const describe=(p:Plane)=>{
    const line=foot?.get(p)
    if(!line)return
    p.grounded=soil?1:2
    if(!soil){
      // The street may lie storeys above the floor that the survey counts from, so both ends of a bay take 16 bits.
      const high=(u:number)=>{const v=Math.round(clamp((line(u)-base)/storey/16+.5,0,1)*65535);return [v>>8,v&255]}
      for(let i=0;i<p.spans;i++)atlas.push(...high(p.lo+i*(p.hi-p.lo)/p.spans),...high(p.lo+(i+1)*(p.hi-p.lo)/p.spans))
      if(!deep)return
      // The eaves carry a cornice, so the same bays hold the top of the wall. Nothing is a gable or a cut.
      const tall=(y:number)=>{const v=Math.round(clamp((y-base)/storey/64,0,1)*65535);return [v>>8,v&255]}
      for(let i=0;i<p.spans;i++){
        const width=(p.hi-p.lo)/p.spans,edge=eaves(p,planes,p.lo+i*width,p.lo+(i+1)*width)
        if(edge)atlas.push(...tall(edge[0]),...tall(edge[1]))
        else atlas.push(0,0,0,0)
      }
      return
    }
    // Four heights across each bay, within 1.25 storeys of the floor.
    for(let i=0;i<p.spans;i++)for(let k=0;k<4;k++)
      atlas.push(Math.round(clamp((line(p.lo+(i+k/3)*(p.hi-p.lo)/p.spans)-base)/storey/2.5+.5,0,1)*255))
  }
  const under=foot??(modelled()?lines():undefined)
  if(under)copings(planes,under,base,storey)
  const spare=doors||fitted||b.landmark||b.sompa||b.type==='row'?undefined:spareDoors(planes,base,storey)
  for(const p of planes){
    if(!p.spans||!typ||unglazed(use))continue
    const line=soil?.get(p)
    const wide=p.hi-p.lo>Math.max(6,longest*.4)
    const streetFront=wide&&typ>=3&&typ<=10
    let moveDoor=false
    const outside=grade&&!line&&p.finish===0&&Math.abs(p.ny)<.02?groundLine(grade,p,false):undefined
    if(typ===15){
      p.offset=atlas.length/4
      const shopfront=b.type==='shop'&&p.hi-p.lo>longest*.55&&frontScore(b.seed,p.dx,p.dz)>front-.03
      hallBays(b,p,levels,storey,shopfront,doors,line,atlas)
      describe(p)
      continue
    }
    const pitch=(p.hi-p.lo)/p.spans
    const step=p.finish===setback?p.top-p.bottom:storey
    const datum=p.finish===setback?p.bottom-step*(levels-1):base
    const fits=wallCoverage(p.triangles)
    // Deep walls and shop rooms need the size of a bay and a storey, and the slope of the position across a pixel is too rough for it.
    const size=(metres:number)=>{const v=Math.round(clamp(metres/16,0,1)*65535);return [v>>8,v&255]}
    atlas.push(...size(pitch),...size(step))
    p.offset=atlas.length/4
    // A front that steps back and forth is in pieces as short as an end. Only a real end stands across the longest wall.
    const across=!main||Math.abs(p.dx*main.dx+p.dz*main.dz)<.5
    const closed=across&&blankGable(b,p.hi-p.lo,longest)
    if(p.finish===0&&across&&modelled()&&ordinary(b)&&(b.mesh?blindEnd(b,p.hi-p.lo,longest):closed&&slabHouse(b)))p.gable=true
    if(closed||p.gable){
      for(let i=0;i<p.spans*levels;i++)atlas.push(0,0,0,p.gable&&tiled(b.seed)?CLAD:0)
      describe(p)
      continue
    }
    for(let i=0;i<p.spans;i++)for(let j=0;j<levels;j++){
      if(mall&&j>1){
        atlas.push(0,0,0,0)
        continue
      }
      const ground=j===0,top=j===levels-1
      const historic=typ===5||typ===6,office=typ===11
      const shop=ground&&p.spans>1&&(historic||typ===7||office||typ===9)
      const entranceBay=i===Math.floor(p.spans*.51)
      const spared=ground&&entranceBay&&!!spare?.has(p),entry=ground&&(doors?!!doors.get(p)?.has(i):entranceBay&&!spared)
      // Homes leave part of each wall blank instead of repeating every bay.
      if(b.bay&&!entry&&p.spans>1&&hash(b.seed+i*37+j*101+Math.round(p.lo*7))%4===0){
        atlas.push(0,0,0,0)
        continue
      }
      const balcony=typ>=8&&typ<=10&&!ground&&(i+b.seed%251)%3===0
      let width=shop?.417:b.type==='pavilion'?.43:office?.441:typ===1?.348:historic?.244:typ===7?.301:typ>=9?.319:typ===4?.242:typ===3?.258:.284
      let sill=shop?.103:balcony?.13:typ===1?.40:office?.205:.225
      let head=shop?.85:b.type==='pavilion'?.8:typ===3?.812:typ===6?.824:historic?.777:office?.871:.766
      let rhythm=spared?WINDOW:0
      if(pitch<2.06){width*=.8;sill+=.057}
      if(entry){sill=.012;width=shop?.32:.284}
      // Near fitted frames retain their measured dimensions. The skyline
      // lacks address metadata, so test the same envelope for both variants.
      const plainWidth=width,plainSill=sill,plainHead=head
      if(!ground&&pitch>=2.4){
        const phase=(i+b.seed%251)%5
        if(b.postwar){
          if(entranceBay){width=.173;sill=.16;head=.868;rhythm=170}
          else{width=balcony?.354:.384;rhythm=42}
        }else if(typ>=7&&typ<=10&&!balcony){
          if(phase===0){width=.172;sill=.16;head=.868;rhythm=170}
          else if(phase===2||phase===3){width=.372;rhythm=255}
          else if(top){sill=.306;head=.738}
        }else if(office){
          if(phase===0){width=.268;sill=.144;rhythm=170}
          else if(top){sill=.316;head=.802}
        }else if(historic||typ===3){
          if(top&&levels>2){width*=.91;sill=.294;head=.71}
          else if(phase===2){width=.328;rhythm=255}
        }
      }
      if(!line&&!fitted&&!rows?.length&&pitch>=2.4&&p.finish===0&&Math.abs(p.ny)<.02&&balconied(b,typ,p,longest,levels,i,j)){
        // The door of a balcony. Without room for one the bay gets a small window below.
        width=.2;sill=.03;head+=.045;rhythm=BALCONY
      }
      const center=p.lo+(i+.5)*pitch,y=datum+j*step
      if(line){
        // Leave wall between the soil and the sill, or drop the window.
        const reach=width*pitch,high=Math.max(line(center-reach),line(center),line(center+reach))
        const least=(high+(entry?.03:.45)-y)/step
        if(least>sill){
          sill=least
          if(!entry&&(head-sill)*step<.6||entry&&(head-sill)*step<1.9){
            atlas.push(0,0,0,0)
            continue
          }
        }
      }
      const trim=historic||typ===3||typ===4
      const jamb=Math.max(shop?.493:balcony?.46:0,Math.max(width,plainWidth)+(trim?.075:.04))*pitch
      const left=center-jamb,right=center+jamb
      const bottom=y+(entry?0:(line?sill:Math.min(sill,plainSill))-(trim?.085:.03))*step
      const above=trim?.1:.045
      let lintel=y+Math.max(shop?.97:0,Math.max(head,plainHead)+above)*step
      // Low eaves over a wing leave less wall than a storey. Homes have lower windows there.
      if(line&&!entry&&(b.type==='house'||b.type==='row')&&!fits(left,right,bottom,lintel))
        for(let lower=head-.06;(lower-sill)*step>.6;lower-=.06)if(fits(left,right,bottom,y+(lower+above)*step)){
          head=lower;lintel=y+(lower+above)*step
          break
        }
      if(!fits(left,right,bottom,lintel)){
        // Keep the grid and try a single smaller sash under a rake or beside a cut.
        const radius=(.225+(trim?.075:.04))*pitch
        // A low screen can fit the glass without enclosing a storey.
        const low=y+(.28-(trim?.085:.03))*step
        if(entry||fitted||b.landmark||b.sompa||
           !fits(center-radius,center+radius,low,y+(ground?1:.64+(trim?.1:.045))*step)||
           ground&&(!!line||!grade||p.finish!==0||Math.abs(p.ny)>=1e-6||
                    !exposedBase(grade,p,center,radius,y,low))){
          atlas.push(0,0,0,0)
          continue
        }
        width=.225;sill=.28;head=.64;rhythm=85
      }else if(fitted){
        width=plainWidth;sill=plainSill;head=plainHead;rhythm=0
      }
      if(grade&&!line&&p.finish===0&&Math.abs(p.ny)<1e-6){
        if(entry&&b.mesh){
          const clearance=Math.round(head*255)/255-(historic||typ===3?.175:0)
          sill=threshold(b,grade,p,center,jamb,y,step,clearance,cx,cz,inspect)/255
        }else if(!entry)sill=uphillSill(grade,p,center,width*pitch,y,step,sill,head,trim)
      }
      // Where the street climbs past the ground floor, a shop front would
      // show little more than its sign at pavement height. Leave a cellar
      // window there, or plain wall. Surveyed walls lean a little.
      if(shop&&street&&rhythm!==85&&p.finish===0&&Math.abs(p.ny)<.02){
        const soil=(pavement(street,p,center,width*pitch)-y)/step
        if((head-soil)*step<1.95){
          if((.8-soil)*step<.75){
            atlas.push(0,0,0,0)
            continue
          }
          width=.225;sill=Math.max(sill,soil+.3/step);head=.8;rhythm=85
        }
      }
      // The street may be several floors above the courtyard. Keep the
      // complete frame above the pavement and leave room for 60 cm of glass.
      if(outside){
        const edge=width*pitch,a=outside(center-edge),m=outside(center),beyond=outside(center+edge)
        const high=Math.max(a,m,beyond)
        if(entry&&rhythm!==85&&Math.abs(m-y-sill*step)>.41){
          // Keep the doorway in its own bay if the landing is level and
          // there is room above it. Otherwise try the nearest usable bay.
          const raised=(high+.03-y)/step
          const assigned=streetFront&&Math.abs(m-y-sill*step)>=.6
          if(!assigned&&high-Math.min(a,m,beyond)<=.35&&raised>=0&&(head-raised)*step>=2.05){
            sill=raised
            rhythm=DOOR
          }else{
            moveDoor=true
            atlas.push(0,0,0,0)
            continue
          }
        }
        if(!entry&&high>y+sill*step){
          sill=Math.ceil(((high+.05-y)/step+(trim?.085:.03))*255)/255
          if((head-sill)*step<.6){
            atlas.push(0,0,0,0)
            continue
          }
          if(balcony||rhythm===BALCONY)rhythm=85
        }
      }
      // The recess extends above and below the glass. Byte 85 keeps a
      // plain pane in this bay without changing the balcony phase next door.
      if(balcony&&sill<=plainSill+.005&&
         !fits(center-.425*pitch,center+.425*pitch,y+.046*step,y+.942*step))rhythm=85
      // Under a window of the street floor most old and postwar houses have one of the cellar, where the pavement leaves room.
      if(ground&&!shop&&!entry&&!rhythm&&grade&&p.finish===0&&Math.abs(p.ny)<.02&&[3,7,8].includes(typ)&&b.seed%6&&sill>.2&&sill<.3&&hash(b.seed+i*53)%7&&
         fits(center-.16*pitch,center+.16*pitch,y+.03*step,y+.17*step)&&pavement(grade,p,center,.3*pitch)<y+.035*step)rhythm=CELLAR
      if(shops&&y+sill*step<boards&&!entry&&rhythm!==DOOR&&p.finish===0){
        // The frame of a window in plaster reaches 16 cm beyond the glass.
        const seen=paneOf(typ,b.seed,i,j,width,sill,head,rhythm)
        const edge=seen.width*pitch+(trim||typ===7?.16:.04),[l,r]=[center-edge,center+edge].map(u=>spot(p,cx,cz,u,y+seen.sill*step))
        const reach=shopsInFrontOf(shops,[l.x,l.z],[r.x,r.z],y+seen.sill*step,y+seen.head*step)
        if(reach!==undefined){
          // Most of a window upstairs may lie above the shop. Then it only starts higher.
          sill=Math.ceil(((reach+.05-y)/step+(trim?.085:.03))*255)/255
          if((head-sill)*step<.9){
            atlas.push(0,0,0,0)
            continue
          }
          if(balcony||rhythm===BALCONY)rhythm=85
        }
      }
      atlas.push(Math.round(width*255),Math.round(sill*255),Math.round(head*255),rhythm)
    }
    const uphillOffice=typ===11&&wide&&p.bottom<=datum+.1&&outside&&outside((p.lo+p.hi)/2)>datum+.41
    if(h&&!doors&&!spare?.has(p)&&outside&&(moveDoor||uphillOffice||streetFront))
      streetDoor(h,p,levels,step,datum,fits,atlas,moveDoor)
    // Surveyed trim excludes the usual freestanding pipes. Pick one
    // uninterrupted run for a flush zinc drain on a broad return wall.
    if(fitted&&p.spans>=2&&pitch>=1.8&&p.finish===0&&!p.occupied&&Math.abs(p.ny)<.05){
      for(let i=0;i<p.spans;i++){
        let j=0
        while(j<levels&&!atlas[(p.offset+i*levels+j)*4])j++
        if(j===levels){p.drain=i+1;break}
      }
    }
    describe(p)
  }
  return {faces,levels,storey,typ:surface||typ,lanes}
}

/** The last byte of a cell with a street door above the lowest floor, and of a window in the bay that would have the door of its wall. */
const DOOR=12,WINDOW=5
/** The last byte of a cell without a window in a gable of tile. */
const CLAD=1
/** The last byte of a window on the street floor with a window of the cellar below it. */
const CELLAR=8
/** The last byte of the glazed door to a balcony that hangs outside the wall. */
const BALCONY=20
/** Whether an old house has a balcony in this bay: one or two stacks on a long wall of a stone house, and more on one of the thirties.
 * The map does not say what a house is used for, so very long and low ones, which are mostly offices and halls, have none. */
function balconied(b:Building,typ:number,p:Plane,longest:number,levels:number,i:number,j:number){
  if(typ<5||typ>7||b.landmark||b.sompa||!((b.floors??0)>=4)||longest>45||j<2||j>levels-2||p.spans<5||p.hi-p.lo<Math.max(12,longest*.4))return false
  const lot=Math.floor(b.seed/7)%5,form=Math.floor(b.seed/35)%6,middle=Math.floor(p.spans*.51),last=p.spans-1
  // Not every stack starts on the same floor or reaches the one below the eaves.
  if(j<2+(form%3===1&&levels>5?1:0)||form>3&&levels>6&&j===levels-2)return false
  if(typ===7)return lot<3&&i>0&&i<last&&i!==middle&&i%(3+form%3)===1+b.seed%3
  if(lot>=(typ===5?2:3)||typ===5&&j>3)return false
  const side=1+Math.floor((p.spans-4)*(.1+.05*(b.seed%4)))
  if(p.spans<9||form===0)return i===middle
  return form<4?i===side||i===last-side:i===(form===4?side:last-side)
}
/** How far apart two walls of one front may lie, how much they may turn, and how far the street floor reaches into the ground. */
const MEET=.6,BENT=.85,SUNK=.64
/** How high the glass of a shop reaches above the pavement, with the frame. */
const GLASS=2.95
type Spot=readonly [number,number]
/** From a point to a wall between two ends. The walls of a survey overlap as often as they meet. */
function apart([x,z]:Spot,[[a,c],[u,v]]:readonly [Spot,Spot]){
  const dx=u-a,dz=v-c,t=clamp(((x-a)*dx+(z-c)*dz)/(dx*dx+dz*dz||1),0,1)
  return Math.hypot(x-a-dx*t,z-c-dz*t)
}
/** A course is level from corner to corner. The survey cuts one front into many walls, and each of them would find a floor of its own where the street
 * slopes. So walls that follow each other with little of a bend share one: that of the
 * lowest wall, or the next where the shops at the upper end would reach into it. */
function copings(planes:readonly Plane[],foot:ReadonlyMap<Plane,Ground>,base:number,storey:number){
  const list=planes.flatMap(p=>{
    const line=p.finish===0&&p.spans?foot.get(p):undefined
    if(!line)return []
    const end=(u:number)=>{const {x,z}=spot(p,0,0,u,base);return [x,z] as const},low=Math.min(line(p.lo),line(p.hi)),high=Math.max(line(p.lo),line(p.hi))
    return [{p,ends:[end(p.lo),end(p.hi)] as const,floor:Math.max(1,Math.floor((low-base)/storey+SUNK)+1),clear:Math.ceil((high-base+Math.min(GLASS,storey-.4))/storey)}]
  })
  const left=new Set(list)
  for(const first of list){
    if(!left.delete(first))continue
    const front=[first]
    for(const a of front)for(const c of left)
      if(a.p.nx*c.p.nx+a.p.nz*c.p.nz>BENT&&(a.ends.some(e=>apart(e,c.ends)<MEET)||c.ends.some(e=>apart(e,a.ends)<MEET))){left.delete(c);front.push(c)}
    const low=Math.min(...front.map(f=>f.floor)),floor=clamp(Math.max(...front.map(f=>f.clear)),low,low+1)
    for(const {p} of front)p.coping=floor
  }
}
/** The survey cuts a curved or stepped front into many short walls. Of those under 8 m only one within 14 m keeps its door, and the others get a window. */
function spareDoors(planes:readonly Plane[],base:number,storey:number){
  const kept:{x:number;z:number;p:Plane}[]=[],spare=new Set<Plane>()
  for(const p of planes.filter(p=>p.spans&&p.finish===0&&p.bottom<base+storey).sort((a,b)=>b.hi-b.lo-a.hi+a.lo)){
    const u=p.lo+(Math.floor(p.spans*.51)+.5)*(p.hi-p.lo)/p.spans,d=p.distance*.01-base*p.ny,det=p.dx*p.nz-p.dz*p.nx
    const x=(u*p.nz-d*p.dz)/det,z=(d*p.dx-u*p.nx)/det
    if(p.hi-p.lo<8&&kept.some(k=>k.p.nx*p.nx+k.p.nz*p.nz>.5&&Math.hypot(k.x-x,k.z-z)<14))spare.add(p)
    else kept.push({x,z,p})
  }
  return spare
}
/** A long wall without a door gets one in the bay closest to its middle where the pavement meets a floor.
 * On a slope that is often one storey above the floor that the survey counts from. */
function streetDoor(h:Int16Array,p:Plane,levels:number,step:number,datum:number,fits:ReturnType<typeof wallCoverage>,atlas:number[],relocate:boolean){
  const line=groundLine(h,p),pitch=(p.hi-p.lo)/p.spans,middle=Math.floor(p.spans*.51),cell=(i:number,j:number)=>(p.offset+i*levels+j)*4
  if(!line||pitch<(relocate?1.5:2))return
  const near=(sill:number,j:number,i:number)=>Math.abs(datum+(j+sill/255)*step-line(p.lo+(i+.5)*pitch))<.6
  if(atlas[cell(middle,0)+3]===DOOR)return
  if(atlas[cell(middle,0)]&&atlas[cell(middle,0)+1]<51&&near(atlas[cell(middle,0)+1],0,middle))return
  // Preserve the usual entrance first. On a bank a single leaf may fit
  // a level landing where the wider pair would cross the slope.
  for(let pass=pitch<2?1:0;pass<=(relocate?1:0);pass++){
    const half=pass?.48/pitch:clamp(.92/pitch,.2,.32)
    for(let k=0;k<p.spans*2;k++){
      const i=middle+(k%2?1:-1)*Math.ceil(k/2)
      if(i<0||i>=p.spans)continue
      const center=p.lo+(i+.5)*pitch,reach=half*pitch,soil=[center-reach,center,center+reach].map(line)
      if(Math.max(...soil)-Math.min(...soil)>.35)continue
      const j=Math.floor((Math.max(...soil)+.5-datum)/step),y=datum+j*step
      if(j<0||j>=levels)continue
      const sill=Math.max(.012,(Math.max(...soil)+.03-y)/step),head=Math.min(pass?.96:.94,sill+2.45/step)
      if((head-sill)*step<(pass?1.95:2.05)||!fits(center-reach-.12,center+reach+.12,y+sill*step+.02,y+(head+.03)*step))continue
      atlas.splice(cell(i,j),4,Math.round(half*255),Math.round(sill*255),Math.round(head*255),DOOR)
      return
    }
  }
}

export interface Opening {
  left:number;right:number;bottom:number;top:number
  /** A street door. It reaches down to the floor. */
  door?:boolean
  /** The door of a balcony outside the wall. */
  balcony?:boolean
  /** A low window of the cellar, under one of the street floor. */
  cellar?:boolean
  /** Bay and floor, and how the bay is divided, as the shader of the wall reads them. */
  bay?:readonly [column:number,row:number,rhythm:number]
}
export interface PaintedWall {
  lo:number;hi:number;bottom:number;pitch:number;spans:number
  // Outward direction of the frame that puts trim on this wall.
  dx:number;dz:number
  /** What the shader adds to the numbers of its bays, as a house may have many walls of a single one. */
  room:number
  upright:boolean
  openings:readonly Opening[]
  /** At which floor its course runs, if the ground is known. */
  coping?:number
  covers:(left:number,right:number,bottom:number,top:number)=>boolean
  at:(u:number,y:number)=>{x:number;z:number}
}

const wallKey=(p:{lo:number;dx:number;dz:number},cx:number,cz:number)=>hash(Math.round((p.lo+cx*p.dx+cz*p.dz)*10))&255
const within=([a,b,c]:Triangle,u:number,y:number)=>{
  const side=(p:readonly number[],q:readonly number[])=>(q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(u-p[0])
  const x=side(a,b),v=side(b,c),w=side(c,a)
  return x>=0&&v>=0&&w>=0||x<=0&&v<=0&&w<=0
}

// The shell of a tile is built just before its trim. Keep the layout of that one tile.
const recent=new Map<object,{shape:ReturnType<typeof layout>;atlas:readonly number[];facade:number}>()

/** The size of a window as the shader draws it. In blocks of flats every third bay is a balcony with glass from floor to ceiling. */
function paneOf(typ:number,seed:number,bay:number,floor:number,width:number,sill:number,head:number,rhythm:number){
  return typ>=8&&typ<=10&&floor>0&&(bay+seed%251)%3===0&&rhythm!==85&&rhythm!==DOOR
    ?{width:Math.max(width,.425),sill:Math.min(sill,.046),head:Math.max(head,.942)}:{width,sill,head}
}

/** Where a point of a wall stands in the city, at `u` metres along it and `y` metres up. */
function spot(p:Plane,cx:number,cz:number,u:number,y:number){
  const on=p.bends?.find(({tri})=>within(tri,u,y))??p
  const d=on.distance*.01-y*on.ny,turn=p.dx*on.nz-p.dz*on.nx
  return {x:cx+(u*on.nz-d*p.dz)/turn,z:cz+(d*p.dx-u*on.nx)/turn}
}

// The walls, floors and windows that the shell paints, for trim that has to
// miss the glass. Distances along a wall and heights are in metres.
export function paintedWalls(b:unknown,cx:number,cz:number,fronts?:unknown,h?:Int16Array){
  if(!building(b))return
  const known=recent.get(b),own=[0,0,0,0]
  const {faces,storey,levels,typ}=known?.shape??layout(b,cx,cz,own,frontRows(fronts??b.sompa?.fronts),h)
  const atlas=known?.atlas??own
  const walls:PaintedWall[]=[]
  for(const p of new Set(faces.map(f=>f.plane))){
    if(!p||p.finish!==0||!p.spans||!p.offset)continue
    const pitch=(p.hi-p.lo)/p.spans,openings:Opening[]=[]
    for(let i=0;i<p.spans;i++)for(let j=0;j<levels;j++){
      const cell=(p.offset+i*levels+j)*4,width=atlas[cell]/255,sill=atlas[cell+1]/255,head=atlas[cell+2]/255
      if(!width)continue
      const seen=paneOf(typ,b.seed,i,j,width,sill,head,atlas[cell+3]),middle=p.lo+(i+.5)*pitch,half=seen.width*pitch
      openings.push({left:middle-half,right:middle+half,bay:[i,j,atlas[cell+3]/255],
        balcony:atlas[cell+3]===BALCONY,
        door:atlas[cell+3]===DOOR||j===0&&sill<.2&&(atlas[cell]===72||atlas[cell]===82),
        bottom:b.base+(j+seen.sill)*storey,top:b.base+(j+seen.head)*storey})
      // The plinth of the house and the pipes keep off the window of the cellar too.
      if(atlas[cell+3]===CELLAR)openings.push({left:middle-.147*pitch+.05,right:middle+.147*pitch-.05,bottom:b.base+.046*storey,top:b.base+.15*storey,cellar:true})
    }
    const run=Math.hypot(p.nx,p.nz)
    walls.push({lo:p.lo,hi:p.hi,bottom:p.bottom,pitch,spans:p.spans,dx:p.nz/run,dz:-p.nx/run,room:p.spans===1?wallKey(p,cx,cz):0,
      upright:Math.abs(p.ny)<.005,openings,coping:p.coping,covers:wallCoverage(p.triangles),
      at:(u,y)=>spot(p,cx,cz,u,y)})
  }
  return {walls,storey,levels,office:typ===11,paint:known?.facade??swatch(b)}
}

/** The light of each shop on the pavement in front. A shop has three bays, as the
 * shader draws them, and shuts at the hour that `chance` gives it there. */
function shopLights(b:Building,cx:number,cz:number,{faces,storey,levels,typ}:ReturnType<typeof layout>,atlas:readonly number[],chance:(x:number,y:number)=>number,out:ShopLight[]){
  if(![5,6,7,9,11].includes(typ))return
  const seed=b.seed%251
  for(const p of new Set(faces.map(f=>f.plane))){
    if(!p||p.finish!==0||p.spans<2||!p.offset||Math.abs(p.ny)>.05)continue
    const run=Math.hypot(p.nx,p.nz),det=p.dx*p.nz-p.dz*p.nx,pitch=(p.hi-p.lo)/p.spans
    for(let shop=0;shop*3<p.spans;shop++){
      let panes=0,middle=0
      for(let i=shop*3;i<Math.min(p.spans,shop*3+3);i++){
        const cell=(p.offset+i*levels)*4
        if(!atlas[cell]||atlas[cell+3]===85)continue
        panes++
        middle+=p.lo+(i+.5)*pitch
      }
      if(!panes)continue
      const y=b.base+storey*.76,u=middle/panes,d=p.distance*.01-y*p.ny
      out.push([window(cx+(u*p.nz-d*p.dz)/det,y,cz+(d*p.dx-u*p.nx)/det,p.nx/run,p.nz/run,panes*pitch,chance(shop+seed,93)),chance(shop+seed,91)])
    }
  }
}

const ceilingPaint=new T.Color(0xc9c4b8)
function fillBuilding(b:Building,cx:number,cz:number,dst:Attributes,slot:number,atlas:number[],rows:readonly FrontRow[]|undefined,h?:Int16Array,roof?:PitchedRoof,plant?:Int32Array,deep=false,entries?:Entry[],paint?:number,shops=rows){
  if(tapuli.has(b.id)&&!b.facade&&!b.landmark)
    b={...b,kind:'office',facade:'brick',colour:[0x984933,1,0x514f50,1]}
  const sash=sashFlag(b)
  const shape=layout(b,cx,cz,atlas,rows,h,entries?e=>entries.push(e):undefined,deep,shops),{faces,levels,storey,typ,lanes}=shape
  const a=b.renderTri??b.tri,base=b.base
  const facade=swatch(b,paint),cap=metal(b)
  recent.set(b,{shape,atlas,facade})
  const random=b.seed%251
  const brick=bareBrick(b)
  // Test a whole surveyed lid together. A slope in the footway must
  // not put a different finish on the other half of a diagonal.
  let buried=false
  if(h&&b.mesh&&b.top-base>1.5){
    let area=0,level=0
    for(const {q,ny} of faces){
      if(ny<.999||Math.abs(a[q+1]*.01-b.top)>.05)continue
      const x=Math.round((a[q]+a[q+3]+a[q+6])/300)+96,z=Math.round((a[q+2]+a[q+5]+a[q+8])/300)+96
      if(x<0||x>192||z<0||z>192)continue
      const weight=Math.abs((a[q+3]-a[q])*(a[q+8]-a[q+2])-(a[q+6]-a[q])*(a[q+5]-a[q+2]))
      area+=weight
      if(Math.abs(h[z*193+x]*.01-b.top)<.55)level+=weight
    }
    buried=level>area*.5
  }
  const garage=b.kind==='garage'||b.ratu===66515
  // The shallow shader reuses the cornice flag for plastered street
  // fronts. A recorded year takes precedence over an inferred style.
  const plaster=(typ===3||typ===5||typ===6||typ===7)&&!brick&&
    (!b.facade||b.facade==='other'||b.facade==='plaster'||b.facade==='render'||b.facade==='brick')
  const old=deep?!!b.year&&b.year<1940:plaster&&(b.year?b.year<1960:!b.postwar)
  // Above the ground-line and cornice flags, reserve two bits for the
  // construction period. Zero keeps an undated elevation unclassified.
  const era=!b.year?0:b.year<1960?1:b.year<1990?2:3
  // Windows that have models close by are painted as those are. The part of the style after the point says how old they look.
  const age=deep&&modelled()?ageOf(b.kind,b.year):undefined,belt=deep&&modelled()&&!roof&&!b.landmark&&levels>1&&b.top-base>=6?coursed(b):undefined
  // The ledge above the street floor is a model on some houses. The half step after the age says so, and then the wall does not paint one too.
  // The quarter step says that every floor has a band, whose shade the wall paints, and an eighth that shops
  // leave no room for the lowest one. The last step is for walls of sheet metal.
  const look=typ+(age?AGES.indexOf(age)+1:0)/8+(belt?.course?1/16:0)+(belt?.bands?1/32+(shops?.some(r=>r.shops.length)?1/64:0):0)
    +(deep&&modelled()&&b.facade==='sheet metal'&&!brick&&b.kind!=='timber'?1/128:0)
  for(const f of faces){
    const {q,nx,ny,nz,plane}=f
    const lane=plane?plane.lane:ny<-.999?lanes.find(l=>Math.abs(a[q+1]*.01-l.ceiling)<.005):undefined
    const p=plane&&plane.finish>=0&&!lane?plane:undefined
    // A flat face that looks down is a ceiling, not the back of a roof.
    const under=!plane&&ny<-.95||!!lane
    if(under)color.setHex(facade).lerp(ceilingPaint,.6)
    else color.setHex(p?facade:cap)
    if(p?.gable)color.setRGB(...secondTone(b.seed,color,true))
    const finish=lane?vault:under?soffit:buried&&ny>.999&&Math.abs(a[q+1]*.01-b.top)<.05?deck:plane?.finish||sheet
    // Fold from eave to ridge. Quantise the run across the slope to keep
    // near-coplanar centimetre survey triangles on the same seam grid.
    const ribbed=!p&&Math.abs(ny)<.993
    const angle=ribbed?Math.round(Math.atan2(nx,nz)*32)/32:0
    const acrossX=ribbed?Math.cos(angle):0,acrossZ=ribbed?-Math.sin(angle):0
    // A clipped or triangular survey fragment has its own bay spacing.
    // Avoid a vertical joint that stops halfway across a storey.
    const rectangular=p&&p.spans>0&&p.area>=(p.hi-p.lo)*(p.top-p.bottom)*.98
    // A survey can split a whole frontage into single bays. Their cell
    // numbers all start at zero. Store a stable room key below the two
    // occupied/brick bits of these short faces, leaving the house paint alone.
    const room=deep&&p?.spans===1?wallKey(p,cx,cz)/256:0
    const ambient=under?.72:ny<-.32?.45:1
    for(let j=0;j<9;j+=3){
      const v=q+j,x=a[v]*.01,y=a[v+1]*.01,z=a[v+2]*.01
      const ip=slot*3,it=slot*4
      dst.pos[ip]=x+cx;dst.pos[ip+1]=y;dst.pos[ip+2]=z+cz
      dst.norm[ip]=nx;dst.norm[ip+1]=ny;dst.norm[ip+2]=nz
      dst.rgb[ip]=color.r*ambient;dst.rgb[ip+1]=color.g*ambient;dst.rgb[ip+2]=color.b*ambient
      if(p){
        const width=Math.max(.001,p.hi-p.lo)
        dst.field[it]=p.spans*((x*p.dx+z*p.dz)-p.lo)/width
        // Fit one full course to a rectangular recessed attic. Keep the
        // main elevation's shop and apartment rows on their original datum.
        dst.field[it+1]=p.finish===setback?levels-1+(y-p.bottom)/(p.top-p.bottom):(y-base)/storey
        dst.field[it+2]=levels
        dst.field[it+3]=p.spans
        // Preserve the signed narrow and fitted flags in the low two bits.
        dst.type[it+3]=(p.offset*4+sash)*(width/(p.spans||1)<2.06?-1:1)
      }else if(lane){
        // Metres from the first end and below the ceiling, how long the passage is, and metres from its middle.
        dst.field[it]=lane.along(x,z);dst.field[it+1]=lane.ceiling-y;dst.field[it+2]=lane.length;dst.field[it+3]=lane.across(x,z)
      }else{
        dst.field[it]=(x*acrossX+z*acrossZ)*1.83
        dst.field[it+1]=plane?y-plane.bottom:0
        dst.field[it+2]=plane?plane.top-y:0
        dst.field[it+3]=ribbed?1:0
      }
      dst.type[it]=p?look:finish
      dst.type[it+1]=random+(p?.grounded??0)*256+(p&&old?1024:0)+(p?era*2048:0)+(rectangular?8192:0)+(p?.drain??0)*16384+(deep&&modelled()?Math.min(7,p?.coping??0)*COPING:0)
      dst.type[it+2]=garage?b.facade==='metal'?-3:-2:(brick?1:0)+2*(p?.occupied||0)+room
      slot++
    }
  }
  if(roof){
    slot=sheets(roof.roof,cap,dst,slot,cx,cz,random,1)
    slot=sheets(roof.fascia,b.tint?.fascia??cap,dst,slot,cx,cz,random,0)
  }
  if(plant)slot=sheets(plant,cap,dst,slot,cx,cz,random,0)
  return slot
}

// Roof slopes carry seams from eave to ridge. Fascia boards stay plain.
function sheets(tri:Int32Array,tone:number,dst:Attributes,slot:number,cx:number,cz:number,random:number,rib:0|1){
  color.setHex(tone)
  for(let q=0;q<tri.length;q+=9){
    const ux=tri[q+3]-tri[q],uy=tri[q+4]-tri[q+1],uz=tri[q+5]-tri[q+2]
    const vx=tri[q+6]-tri[q],vy=tri[q+7]-tri[q+1],vz=tri[q+8]-tri[q+2]
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,l=Math.hypot(nx,ny,nz)
    const angle=Math.round(Math.atan2(nx,nz)*32)/32,ax=Math.cos(angle),az=-Math.sin(angle)
    for(let v=q;v<q+9;v+=3){
      const x=tri[v]*.01,z=tri[v+2]*.01,ip=slot*3,it=slot*4
      dst.pos[ip]=x+cx;dst.pos[ip+1]=tri[v+1]*.01;dst.pos[ip+2]=z+cz
      dst.norm[ip]=nx/l;dst.norm[ip+1]=ny/l;dst.norm[ip+2]=nz/l
      dst.rgb[ip]=color.r;dst.rgb[ip+1]=color.g;dst.rgb[ip+2]=color.b
      dst.field[it]=(x*ax+z*az)*1.83;dst.field[it+3]=rib
      dst.type[it]=sheet;dst.type[it+1]=random
      slot++
    }
  }
  return slot
}

const parts=(rings:unknown)=>list(rings)?rings as readonly (readonly Ring[])[]:[]
// Type every plain extrusion of a tile, with party walls found between them.
function* dressTile(blocks:readonly Building[],cx:number,cz:number,fronts:(b:Building)=>unknown,all=blocks):Work<{b:Building;roof?:PitchedRoof;plant?:Int32Array;paint?:number}[]>{
  const near=neighbours(blocks.map(b=>({id:b.id,ring:parts(b.rings)[0]?.[0]??[]})),cx,cz)
  const rows=skylineRows(all.map(b=>({...b,rings:parts(b.rings)})))
  const shape=outlines(rows,cx,cz),byId=new Map(all.map(b=>[b.id,b]))
  const paints=plasterPaint(rows.map(row=>{
    const {seed,kind,colour}=byId.get(row.id)!
    return {...row,seed,kind,colour}
  }))
  const out:{b:Building;roof?:PitchedRoof;plant?:Int32Array;paint?:number}[]=[]
  for(const b of blocks){
    const styled=b.mesh!==false||b.landmark||b.sompa||fronts(b)||!ordinary(b)?undefined:dress(b,cx,cz,shape(b.id),near(b.id))
    if(!styled){out.push({b,paint:paints.get(b.id)});continue}
    // The walls under a pitched roof are new, so a cut of the old ones no longer
    // fits. The skyline leaves such cuts out too.
    out.push({b:styled.roof?{...styled.finish,renderTri:undefined,renderSource:undefined}:styled.finish,roof:styled.roof,plant:styled.plant})
    yield
  }
  return out
}

/** The colours of the walls of a tile, in the squares of `skyline`, as square roots. The last of four is 0 without a wall. */
function wallColours(pos:Float32Array,norm:Float32Array,rgb:Float32Array,count:number,west:number,north:number){
  const sums=new Float32Array(48*48*4),out=new Uint8Array(48*48*4)
  // The largest wall in each square supplies a plane for the windows across
  // the street. Measure the offset from its cell centre to keep precision.
  const planes=new Uint8Array(out.length),area=new Float32Array(48*48)
  for(let i=0;i<count;i+=3){
    const o=i*3
    if(Math.abs(norm[o+1])>.3)continue
    // Walk along the wall from its western or northern end to the other.
    const xs=[pos[o],pos[o+3],pos[o+6]],zs=[pos[o+2],pos[o+5],pos[o+8]],lie=Math.max(...xs)-Math.min(...xs)>Math.max(...zs)-Math.min(...zs)?xs:zs
    const a=lie.indexOf(Math.min(...lie)),b=lie.indexOf(Math.max(...lie)),long=Math.hypot(xs[b]-xs[a],zs[b]-zs[a]),steps=Math.ceil(long/1.5)
    const tall=Math.max(pos[o+1],pos[o+4],pos[o+7])-Math.min(pos[o+1],pos[o+4],pos[o+7]),share=tall*long/Math.max(steps,1)
    for(let k=0;k<steps;k++){
      const t=(k+.5)/steps,x=Math.floor((xs[a]+(xs[b]-xs[a])*t-west)/4),z=Math.floor((zs[a]+(zs[b]-zs[a])*t-north)/4)
      if(x<0||z<0||x>47||z>47)continue
      const to=(z*48+x)*4
      if(area[to/4]<tall*long){
        area[to/4]=tall*long
        const nx=norm[o],nz=norm[o+2],dx=xs[a]-west-4*x-2,dz=zs[a]-north-4*z-2
        planes[to]=Math.round(127*nx)+128
        planes[to+1]=Math.round(127*nz)+128
        planes[to+2]=Math.round(128+40*(dx*nx+dz*nz))
        planes[to+3]=Math.min(250,Math.max(1,Math.round(32+2*Math.max(pos[o+1],pos[o+4],pos[o+7]))))
      }
      for(let c=0;c<3;c++)sums[to+c]+=rgb[o+c]*share
      sums[to+3]+=share
    }
  }
  for(let i=0;i<sums.length;i+=4)if(sums[i+3]>0){
    for(let c=0;c<3;c++)out[i+c]=Math.round(Math.sqrt(Math.min(sums[i+c]/sums[i+3],1))*255)
    out[i+3]=255
  }
  return {walls:out,planes}
}

// Reads the same grains as the hash of the facade shader.
const chanceOf=(grains:T.Texture|undefined)=>{
  const data=(grains?.image as {data?:ArrayLike<number>}|undefined)?.data
  return data?(x:number,y:number)=>data[((y&255)*256+(x&255))*4]/255:undefined
}

/** The light of the lamps in a passage: on its own floor, and out of each end over the pavement, as far as the walls let it. The walls and
 * the ceiling have it from their shader, on every level. */
function passageLights(lanes:readonly Gateway[],cx:number,cz:number,h:Int16Array,out:ShopLight[]){
  const ground=(x:number,z:number)=>elevation(h,clamp(x+96,0,192),clamp(z+96,0,192))
  for(const {ceiling,mouths,lamps} of lanes){
    for(const [x,z] of lamps)out.push([[cx+x,ceiling-.35,cz+z,5.5+Math.max(0,ceiling-ground(x,z)-4),80,1,.8,.52],NIGHTLONG])
    for(const {x,z,dx,dz,width} of mouths){
      const foot=ground(x-dz*.6,z+dx*.6),tall=(ceiling-foot)/2
      if(tall<.9||tall>4)continue
      out.push([[cx+x,foot+tall,cz+z,6,width*4,1,.8,.52,Math.atan2(-dz,dx)+FACES,[width/2,tall,1.8/width,1]],NIGHTLONG])
    }
  }
}
// A tile from the city has the ground that shops need. A test may bring only houses.
const furnished=(tile:object):tile is Tile=>'ground' in tile&&'blocked' in tile&&'h' in tile

export function buildingKit(weather:WeatherUniforms,builtSites:ReadonlySet<string>=unrestricted,plain=false):BuildingKit{
  const {u}=weather,shader=(deep:boolean):(map?:T.Texture)=>FacadeMaterial=>u?createFacade(u,u.grains.value,!plain,deep):()=>new FacadeMaterial(deep)
  const material=shader(false),plaster=material()
  // High and Ultra share the detailed frontage shader.
  let deepMaterial:typeof material|undefined
  function* steps(tile:BuildingTile,suppressed:ReadonlySet<number|string|null|undefined>,deep=false):Work<Mesh|null>{
    const all=tile.buildings.filter(building),blocks=all.filter(b=>!builtSites.has(b.id)&&b.landmark!=='paanu'&&!suppressed.has(b.ratu)&&!suppressed.has(b.id))
    const fronts=record(kit.fronts)?kit.fronts:undefined
    const front=(b:Building)=>fronts?.[b.id]??b.sompa?.fronts
    const dressed=yield* dressTile(blocks,tile.x+96,tile.z+96,front,all)
    let count=0
    for(const {b,roof,plant} of dressed)count+=((b.renderTri??b.tri).length+(roof?roof.roof.length+roof.fascia.length:0)+(plant?.length??0))/3
    if(!count)return null
    const dst={pos:new Float32Array(count*3),rgb:new Float32Array(count*3),norm:new Float32Array(count*3),
      field:new Float32Array(count*4),type:new Float32Array(count*4)},plot=ages()?new Float32Array(count):undefined
    const atlas=[0,0,0,0]
    recent.clear()
    let i=0
    const numbers=new Map(all.map(b=>[b.id,tile.buildings.indexOf(b)]))
    const chance=chanceOf(u?.grains.value),shops:ShopLight[]=[],entries:Entry[]=[],city=furnished(tile)?tile:undefined
    for(const {b,roof,plant,paint} of dressed){
      const home=city?.buildings.find(o=>o.id===b.id),shown=city&&home?shopsOf(fronts,city,home):undefined
      const from=i
      i=fillBuilding(b,tile.x+96,tile.z+96,dst,i,atlas,frontRows(front(b)),tile.h,roof,plant,deep,entries,paint,shown)
      // The renderer's own height of a storey, as the pattern of the wall climbs by it.
      const storey=recent.get(b)?.shape.storey??3,house=1+numbers.get(b.id)!
      if(plot)for(let v=from;v<i;v++)plot[v]=plotNumber(house,Math.abs(dst.norm[v*3+1])>.6?0:dst.type[v*4]>=0?storey:1)
      const known=recent.get(b)
      if(known&&tile.h&&initialLevel.passes===3)passageLights(known.shape.lanes,tile.x+96,tile.z+96,tile.h,shops)
      if(chance&&known)shopLights(b,tile.x+96,tile.z+96,known.shape,atlas,chance,shops)
      yield
    }
    const g=new T.BufferGeometry()
    for(const [name,data,size] of [['position',dst.pos,3],['normal',dst.norm,3],['color',dst.rgb,3],['fieldInfo',dst.field,4],['houseInfo',dst.type,4]] as const)
      g.setAttribute(name,new T.BufferAttribute(data.subarray(0,i*size),size))
    if(plot)g.setAttribute('plot',new T.BufferAttribute(plot.subarray(0,i),1))
    yield
    const map=openingMap(g,atlas)
    const surface=(deep?deepMaterial??=shader(true):material)(map)
    shareShaders(surface,plaster)
    g.addEventListener('dispose',()=>{map.dispose();surface.dispose()})
    if(plot)Object.assign(surface,{slot:slotOf(Math.round(tile.x/SIZE),Math.round(tile.z/SIZE))})
    const mesh=new T.Mesh(g,surface)
    // Draw the shell before its trim regardless of tile material creation order.
    mesh.renderOrder=-1
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name='talot '+tile.key
    kit.entrances.set(tile,entries)
    mesh.userData.shops=shops
    mesh.userData.shapes=dressed.map(({b})=>b.renderTri??b.tri)
    yield
    mesh.userData.skyline=skyline(dst.pos,dst.norm,i,tile.x,tile.z)
    Object.assign(mesh.userData,wallColours(dst.pos,dst.norm,dst.rgb,i,tile.x,tile.z))
    mesh.userData.dispose=()=>g.dispose()
    return mesh
  }
  const kit:BuildingKit={entrances:new WeakMap(),steps,build:(...of)=>complete(steps(...of)),plaster}
  return kit
}

type HorizonInput=Parameters<typeof distantCity>
export const makeHorizon=(data:HorizonInput[0],weather:HorizonInput[1],flora:HorizonInput[2],
  stream=false,builtSites:ReadonlySet<string>=unrestricted,compact=stream):ReturnType<typeof distantCity>=>distantCity(data,weather,flora,swatch,metal,stream,builtSites,layout,compact,ordinary,plasterPaint)
