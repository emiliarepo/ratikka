import {finite,list,record} from '../../../core/rc.js'
import {classifyDistrict} from '../residential/districts.js'
import {localSurface,type Building,type Tile} from '../../ground/spatial.js'
import type {FrontRow} from '../solid/fronts.js'
import {window,type ShopLight} from '../../../render/optics/lamps.js'

export interface StreetRow extends FrontRow {
  shops:readonly {x:number;y:number;width:number;kind:string;name:string;id:string}[]
  doors:readonly {id?:string;x:number;y:number;label:string}[]
  street?:{fi:string;sv:string;right:boolean;y:number}|null
  /** A station has a door below the street sign. */
  doorway?:boolean
}
export type DisplayPanel=readonly [x:number,z:number,yaw:number,width:number,y:number,low:number,free:boolean]

function streetRow(value:unknown):value is StreetRow {
  if(!record(value))return false
  const {wall,shops,doors,street}=value
  return list(wall)&&wall.length===4&&Array.from(wall).every(finite)
    &&list(shops)&&Array.from(shops).every(row=>record(row)&&finite(row.x)&&finite(row.y)
      &&finite(row.width)&&typeof row.kind==='string'&&typeof row.name==='string'&&typeof row.id==='string')
    &&list(doors)&&Array.from(doors).every(row=>record(row)&&finite(row.x)&&finite(row.y)&&typeof row.label==='string')
    &&(street==null||record(street)&&finite(street.y)&&typeof street.fi==='string'
      &&typeof street.sv==='string'&&typeof street.right==='boolean')
}

export function streetRows(value:unknown):readonly StreetRow[]{
  return list(value)?value.filter(streetRow):[]
}

const narrowest=1.2
/** Shops make room for every opening that a station cuts in the wall, such as the doors of the Metro.
 * A strip beside the opening that is too narrow for a window goes too. */
function besideDoorways(rows:readonly StreetRow[],{decorationCut}:Pick<Building,'decorationCut'>){
  if(!decorationCut)return rows
  return rows.map(row=>{
    const [x,z,u,v]=row.wall,run=Math.hypot(u-x,v-z),dx=(u-x)/run,dz=(v-z)/run
    const cut=(l:number,r:number,y:number)=>decorationCut([l,r].flatMap(a=>[-.2,.3].flatMap(d=>[y+.4,y+2.7].map(h=>
      [x+dx*a-dz*d,h,z+dz*a+dx*d] as const))))
    const shops=row.shops.flatMap(shop=>{
      const {width,y}=shop,left=shop.x-width/2,steps=Math.ceil(width/.1),step=width/steps
      const free:[number,number][]=[]
      let whole=true
      for(let i=0;i<steps;i++){
        const l=left+i*step,last=free.at(-1)
        if(cut(l,l+step,y))whole=false
        else if(last&&Math.abs(last[1]-l)<step/2)last[1]=l+step
        else free.push([l,l+step])
      }
      return whole?[shop]:free.filter(([l,r])=>r-l>=narrowest).map(([l,r])=>({...shop,x:(l+r)/2,width:r-l}))
    })
    const sign=streetSign({...row,shops})
    return {...row,shops,doorway:!!sign&&!!row.street&&cut(sign.x-sign.width/2,sign.x+sign.width/2,row.street.y)}
  })
}

// Do not leave an opaque generated leaf drawn in an owned physical
// passage. Retain every shop, sign and unrelated door in the packed row.
export function visibleStreetRows(value:unknown,building:Pick<Building,'ownedStreetFrontOpenings'|'decorationCut'>){
  const rows=besideDoorways(streetRows(value),building),openings=building.ownedStreetFrontOpenings
  if(!openings?.length)return rows
  return rows.map(row=>{
    const matched=openings.filter(o=>row.doors.some(d=>d.id===o.id))
    if(!matched.length)return row
    const [x,z,u,v]=row.wall,run=Math.hypot(u-x,v-z)
    const along=([a,b]:readonly [number,number])=>((a-x)*(u-x)+(b-z)*(v-z))/run
    const doors=row.doors.filter(d=>!matched.some(o=>o.id===d.id))
    let shops=row.shops
    for(const {edge} of matched){
      const a=along(edge[0]),b=along(edge[1]),lo=Math.min(a,b)-.083,hi=Math.max(a,b)+.083
      // A generated shop panel can spill into the real doorway by more
      // than its frame. Trim only its overlapping interval on this row.
      shops=shops.flatMap(shop=>{
        const l=shop.x-shop.width/2,r=shop.x+shop.width/2
        if(r<=lo||l>=hi)return [shop]
        return [[l,Math.min(lo,r)],[Math.max(hi,l),r]].flatMap(([l,r])=>
          r-l>.16?[{...shop,x:(l+r)/2,width:r-l}]:[])
      })
    }
    return {...row,doors,shops}
  })
}

export const eatery=(kind:string)=>['pub','cafe','restaurant'].includes(kind)
/** The light of a shop with a name on the pavement in front, with a lamp for every four metres or so, so that each leaves a patch of its own.
 * Places to eat stay open late, and the others shut one by one. */
export function frontLights({wall:[x0,z0,x1,z1]}:StreetRow,{x,y,width,kind,id}:StreetRow['shops'][number]):ShopLight[]{
  const run=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/run,dz=(z1-z0)/run,number=Number(id.slice(1))
  const cool=eatery(kind)?.2:kind==='pharmacy'?1:number%5/5,shuts=eatery(kind)?.85:number*37%80/100
  const count=Math.max(1,Math.round(width/4)),part=width/count
  return Array.from({length:count},(_,i)=>{
    const u=x-width/2+part*(i+.5)
    return [window(x0+dx*u-dz*.15,y+1.5,z0+dz*u+dx*.15,-dz,dx,part,cool),shuts]
  })
}

/** The named shops, doors and street signs of a building, from the city's own list or its tile. */
export function frontsOf(records:unknown,building:Building){
  if(building.landmark)return []
  return visibleStreetRows((record(records)?records[building.id]:undefined)||(record(building.sompa)?building.sompa.fronts:undefined),building)
}

/** Where a street sign hangs on its wall: its middle, its size, and how far its face stands out.
 * Courses and pilasters stand out up to 11 cm, so the sign is a deeper box in front of them. */
export function streetSign(row:StreetRow){
  const {wall:[x,z,u,v],shops,street,doorway}=row
  if(!street)return
  const {right,fi,sv,y}=street,length=Math.hypot(u-x,v-z)
  const width=Math.min(length-.3,.14*Math.max(fi.length,sv.length)+.31)
  const middle=right?length-width/2-.24:width/2+.24
  const shop=shops.some(s=>Math.abs(s.x-middle)<(s.width+width)/2)
  return {x:middle,y:y+(shop||doorway?3.82:3.18),width,height:.55,out:.13}
}

function panel(value:unknown):value is DisplayPanel {
  return list(value)&&value.length===7&&value.slice(0,6).every(finite)&&typeof value[6]==='boolean'
}

export function displayPanels(value:unknown):readonly DisplayPanel[]{
  return list(value)?value.filter(panel):[]
}

const traders=[
  ['cafe','Kultamuru'],['books','Lukuraita'],['clothes','Helma & Havu'],['restaurant','Kattohaikara'],
  ['florist','Suvikimppu'],['hairdresser','Kampalaine'],['cafe','Paahtopilvi'],['optician','Prismapaja'],
  ['bakery','Kanelipiha'],['shoes','Askelpari'],['restaurant','Pikkukala'],['clothes','Villakajo'],
] as const

// Fill unsurveyed retail frontage only. Use the actual footprint and
// pavement grade, leaving a break for the entrance between shops.
function shoppingStreet(tile:Tile,b:Building,highStreet:boolean):StreetRow[]{
  if(b.landmark||b.sompa||b.ownedStreetFrontOpenings?.length||b.decorationCut||
    !finite(b.seed)||!finite(b.base)||!finite(b.top)||b.top-b.base<8||
    !['classic','jugend','functional','office','apartment','modern'].includes(String(b.kind)))return []
  const rows:StreetRow[]=[]
  for(const [ring] of b.rings){
    let signed=0
    for(let i=0;i<ring.length;i++){
      const [x,z]=ring[i],[a,c]=ring[(i+1)%ring.length]
      signed+=x*c-z*a
    }
    for(let i=0;i<ring.length;i++){
      const start=ring[i],end=ring[(i+1)%ring.length]
      const [[x,z],[a,c]]=signed>0?[end,start]:[start,end]
      const length=Math.hypot(a-x,c-z)
      if(length<7)continue
      const dx=(a-x)/length,dz=(c-z)/length
      const count=Math.max(1,Math.floor(length/8)),pitch=length/count
      const shops:StreetRow['shops'][number][]=[]
      for(let j=0;j<count;j++){
        const key=(b.seed+i*47+j*17)>>>0,u=(j+.5)*pitch
        const at=(d:number,t=0)=>localSurface(tile,x+dx*(u+t)-dz*d,z+dz*(u+t)+dx*d)
        const kerb=at(2)
        if(kerb.blocked||![6,8,10,11,12,13,16,17,19,23,24].includes(kerb.id))continue
        if(!highStreet&&![4,7,10,14,18].some(d=>[7,13,22,24,25].includes(at(d).id)))continue
        const width=Math.min(9,pitch-1.42)
        if([-.47,0,.47].some(f=>{
          const p=at(1.16,f*width)
          return p.blocked||Math.abs(p.y-kerb.y)>.33
        }))continue
        const [kind,name]=traders[key%traders.length]
        shops.push({x:u,y:kerb.y,width,kind,name,id:'v'+key})
      }
      if(shops.length)rows.push({wall:[x,z,a,c],shops,doors:[]})
    }
  }
  return rows
}

/** Stone bands and display cases reserve the same bays that receive signs. */
const generated=new WeakMap<Building,readonly StreetRow[]>()
export function generatedRows(tile:Tile,b:Building):readonly StreetRow[]{
  const known=generated.get(b)
  if(known)return known
  const district=classifyDistrict({x:tile.x+96,z:tile.z+96})
  const highStreet=typeof b.address==='string'&&/^(Mannerheimintie|Aleksanterinkatu|Runeberginkatu|Hämeentie|Läntinen Brahenkatu|Töölönkatu|Fredrikinkatu|Iso Roobertinkatu) /.test(b.address)
  const rows=highStreet||district==='central'||district==='kallio'?shoppingStreet(tile,b,highStreet):[]
  generated.set(b,rows)
  return rows
}
