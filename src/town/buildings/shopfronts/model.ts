import {retail} from './retail.js'
import {looksOf} from './looks.js'
import type {Look} from './looks.js'
import {occupied} from '../walls.js'
import {finite,list,record} from '../../../core/rc.js'
import {classifyDistrict,described} from '../residential/districts.js'
import {localSurface,type Building,type Tile} from '../../ground/spatial.js'
import {BOARD,type FrontRow} from '../solid/fronts.js'
import {gateways,type Gateway} from '../solid/gateways.js'
import {modelled} from '../../../render/models.js'
import {window,type ShopLight} from '../../../render/optics/lamps.js'

export interface StreetRow extends FrontRow {
  shops:readonly {x:number;y:number;width:number;kind:string;name:string;id:string;store?:'entry'|'display'}[]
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
/** A gateway with the stone and the granite blocks at its sides takes so much more of the wall on each side. */
const JAMB=.4
type Span=readonly [from:number,to:number]
const passages=new WeakMap<Building,readonly Gateway[]>()
/** Where a wall is open for the gateways of its house, in metres from the start of the wall. */
function openings(tile:Pick<Tile,'x'|'z'>,b:Building,[x,z,u,v]:StreetRow['wall']):Span[]{
  if(!finite(b.base))return []
  let known=passages.get(b)
  if(!known)passages.set(b,known=gateways(b.renderTri??b.tri,b.base))
  const run=Math.hypot(u-x,v-z),dx=(u-x)/run,dz=(v-z)/run
  return known.flatMap(({mouths})=>mouths.flatMap(m=>{
    const a=tile.x+96+m.x-x,c=tile.z+96+m.z-z,at=a*dx+c*dz,half=m.width/2+JAMB
    return Math.abs(c*dx-a*dz)<1&&Math.abs(m.dx*dx+m.dz*dz)>.9?[[at-half,at+half] as const]:[]
  }))
}
/** The widest part of a shop beside the gateways, or nothing if it gets narrower than `least`. */
function beside(shop:{readonly x:number;readonly width:number},open:readonly Span[],least:number):{x:number;width:number}|undefined{
  let free:Span[]=[[shop.x-shop.width/2,shop.x+shop.width/2]]
  for(const [from,to] of open)free=free.flatMap(([l,r]):Span[]=>to<=l||from>=r?[[l,r]]:[[l,Math.min(from,r)],[Math.max(to,l),r]])
  const [l,r]=free.reduce((best,part)=>part[1]-part[0]>best[1]-best[0]?part:best)
  return r-l>=least?{x:(l+r)/2,width:r-l}:undefined
}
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

/** A number that belongs to the address of a house, for what its shops look like. */
export function addressOf({address,id}:Building){
  let number=0
  for(const c of String(address||id))number=(Math.imul(number,31)+c.charCodeAt(0))>>>0
  return number
}
/** How far a cloth awning reaches out from the wall, and how high its front edge hangs above the shop. */
export const AWNING={out:1.21,high:2.36}
/** What hangs over the window of this shop. A small screen draws fewer. */
export const awningOf=(shops:StreetRow['shops'],shop:StreetRow['shops'][number],detailed:boolean)=>detailed||eatery(shop.kind)?looksOf(shops)[shops.indexOf(shop)].awning:0

/** The glass door that a shop has on Ultra, by metres from the start of its wall: at one end, unless the house has a door right beside it. */
export function shopDoor({doors}:Pick<StreetRow,'doors'>,{x,width,id,store}:StreetRow['shops'][number]){
  if(!modelled()||store||width<=2.1||doors.some(d=>Math.abs(d.x-x)<width/2+1.2))return
  const wide=Math.min(1.15,width*.43),side=Number(id.slice(1))%5%2?1:-1
  return {x:x+side*(width-wide)/2,wide,side}
}

export const eatery=(kind:string)=>['pub','cafe','restaurant'].includes(kind)
/** The light of a shop with a name on the pavement in front, with a lamp for every four metres or so, so that each leaves a patch of its own.
 * Places to eat stay open late, and the others shut one by one. */
export function frontLights({wall:[x0,z0,x1,z1],shops}:StreetRow,shop:StreetRow['shops'][number]):ShopLight[]{
  const {x,y,width,kind,id,store}=shop
  const run=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/run,dz=(z1-z0)/run,number=Number(id.slice(1))
  const cool=(looksOf(shops)[shops.indexOf(shop)] as Look|undefined)?.cool??.4
  const shuts=kind==='empty'?0:eatery(kind)?.85:store&&kind==='supermarket'?.78:number*37%80/100
  const count=Math.max(1,Math.round(width/4)),part=width/count
  return Array.from({length:count},(_,i)=>{
    const u=x-width/2+part*(i+.5)
    return [window(x0+dx*u-dz*.15,y+1.5,z0+dz*u+dx*.15,-dz,dx,part,cool),shuts]
  })
}

/** The named shops, doors and street signs of a building, from the city's own list or its tile. */
export function frontsOf(records:unknown,tile:Pick<Tile,'x'|'z'>,building:Building){
  if(building.landmark)return []
  const rows=visibleStreetRows((record(records)?records[building.id]:undefined)||(record(building.sompa)?building.sompa.fronts:undefined),building)
  return rows.map(row=>{
    const open=row.shops.length?openings(tile,building,row.wall):[]
    return open.length?{...row,shops:row.shops.flatMap(shop=>{
      const place=beside(shop,open,narrowest)
      return place?[{...shop,...place}]:[]
    })}:row
  })
}

/** Where a street sign hangs on its wall: its middle, its size, and how far its face stands out.
 * Courses and pilasters stand out up to 11 cm, so the sign is a deeper box in front of them. */
export function streetSign(row:StreetRow){
  const {wall:[x,z,u,v],shops,street,doorway}=row
  if(!street)return
  const {right,fi,sv,y}=street,length=Math.hypot(u-x,v-z)
  // Beside windows with sills of their own there is only room for a plate of the true size.
  const size=modelled()?.64:1,width=Math.min(length-.3,(.14*Math.max(fi.length,sv.length)+.31)*size)
  const middle=right?length-width/2-.24:width/2+.24
  const shop=shops.some(s=>Math.abs(s.x-middle)<(s.width+width)/2)
  return {x:middle,y:y+(shop||doorway?3.82:3.18),width,height:.55*size,out:.13}
}

function panel(value:unknown):value is DisplayPanel {
  return list(value)&&value.length===7&&value.slice(0,6).every(finite)&&typeof value[6]==='boolean'
}

export function displayPanels(value:unknown):readonly DisplayPanel[]{
  return list(value)?value.filter(panel):[]
}

const PAVING:ReadonlySet<number>=new Set([6,10,11,19,23])
const traders=[
  ['cafe','Kultamuru'],['books','Lukuraita'],['clothes','Helma & Havu'],['restaurant','Kattohaikara'],
  ['florist','Suvikimppu'],['hairdresser','Kampalaine'],['cafe','Paahtopilvi'],['optician','Prismapaja'],
  ['bakery','Kanelipiha'],['shoes','Askelpari'],['restaurant','Pikkukala'],['clothes','Villakajo'],
] as const

/** At the foot of a block in a suburb are other shops than in the middle of the town, and one of them has stood empty for a while. */
const corner=[
  ['convenience','Kulmakioski'],['restaurant','Pizzeria Uunilintu'],['hairdresser','Parturi Saksiniekka'],['empty','Vapaa liiketila'],
  ['second_hand','Kierrätyskellari'],['restaurant','Lounas-Lempi'],['convenience','Lähikauppa Eväsreppu'],['hairdresser','Kampaamo Kiharakulma'],
  ['restaurant','Kebab Lyhtypiha'],['craft','Suutari Kantapää'],['pub','Baari Peräpöytä'],['florist','Kukka-Orvokki'],
  ['restaurant','Pizzeria Kivijalka'],['empty','Vapaa liiketila'],['convenience','Kioski Karkkipussi'],['beauty','Jalkahoitola Askel'],
  ['pet_grooming','Trimmaamo Tassu'],['craft','Ompelimo Neulansilmä'],['restaurant','Grilli Nakkipiha'],['hairdresser','Hiushuone Latva'],
] as const
/** Among offices and workshops people buy lunch, and little else. */
const lunch=[
  ['restaurant','Lounas-Lempi'],['cafe','Kahvila Vuorotauko'],['restaurant','Lounasravintola Tarjotin'],['cafe','Aamukahvio Termos'],['restaurant','Henkilöstöravintola Kauha'],
] as const
const OLD=new Set(['classic','jugend','functional']),old=new WeakMap<Tile,boolean>()
/** Streets of the time before the war have a shop in every house. Later the shops moved together, and most blocks have none. */
function oldStreets(tile:Tile){
  let known=old.get(tile)
  if(known===undefined){
    const blocks=tile.buildings.filter(b=>finite(b.top)&&finite(b.base)&&b.top-b.base>11)
    const before=blocks.filter(b=>OLD.has(String(b.kind))).length
    old.set(tile,known=before>0&&before>=blocks.length*.3)
  }
  return known
}
/** Houses of a suburb that keep shops at their foot: one block of flats in five, and one office in three. */
const keeps=(seed:number,one:number)=>(Math.imul(seed^seed>>>15,0x2c1b3c6d)>>>0)%one===0

// Fill unsurveyed retail frontage only. Use the actual footprint and
// pavement grade, leaving a break for the entrance between shops.
function shoppingStreet(tile:Tile,b:Building,highStreet:boolean,block:ReturnType<typeof retail.get>,sellers:readonly (readonly [string,string])[]=traders):StreetRow[]{
  const suburb=sellers!==traders
  if(b.landmark||b.sompa||b.ownedStreetFrontOpenings?.length||b.decorationCut||
    !finite(b.seed)||!finite(b.base)||!finite(b.top)||b.top-b.base<(block?7:8)||
    !['classic','jugend','functional','office','apartment','modern'].includes(String(b.kind)))return []
  const rows:StreetRow[]=[],taken=new Set<string>()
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
      // A shopping block needs room for three eight-metre bays before cuts.
      if(length<(block?24:7)||block&&!block[1].includes(i))continue
      const dx=(a-x)/length,dz=(c-z)/length
      const single=block&&block[0]!=='row'
      const count=Math.max(1,Math.floor(length/(single?5:8))),pitch=length/count
      const shops:StreetRow['shops'][number][]=[]
      let open:Span[]|undefined
      for(let j=0;j<count;j++){
        const key=(b.seed+i*47+j*17)>>>0,u=(j+.5)*pitch
        const at=(d:number,t=0)=>localSurface(tile,x+dx*(u+t)-dz*d,z+dz*(u+t)+dx*d)
        const kerb=at(2)
        if(kerb.blocked||![6,8,10,11,12,13,16,17,19,23,24].includes(kerb.id))continue
        if(!block&&!highStreet&&![4,7,10,14,18].some(d=>[7,13,22,24,25].includes(at(d).id)))continue
        const width=single?pitch:Math.min(9,pitch-1.42)
        // Two or three of them, side by side at one end, where the paving is wide enough to stand and talk.
        if(suburb&&((b.seed&16?count-1-j:j)>1+(b.seed>>5&1)||[1,2,3.2].some(d=>[-.45,0,.45].some(f=>!PAVING.has(at(d,f*width).id)))))continue
        // Nobody builds a shop across the way into the yard.
        const place=beside({x:u,width},open??=openings(tile,b,[x,z,a,c]),single?width:3)
        if(!place)continue
        if(block){
          // Keep the entire shop and a walking strip on this tile. The
          // register already excludes platforms, tracks and fences.
          if(Math.abs(kerb.y-b.base)>1.2)continue
          let clear=true
          const steps=Math.ceil(width/.5)
          for(let k=0;k<=steps&&clear;k++)for(const d of [.65,1.3,2,2.7]){
            const p=at(d,(k/steps-.5)*(width-.2))
            if(p.x<tile.x||p.z<tile.z||p.x>=tile.x+192||p.z>=tile.z+192||
               ![6,10,11,19,23].includes(p.id)||p.blocked||occupied(tile,p.x,p.z)||Math.abs(p.y-kerb.y)>.24){
              clear=false
              break
            }
          }
          if(!clear)continue
          if(single){
            const food=block[0]==='food'
            shops.push({x:u,y:kerb.y,width,kind:food?'supermarket':'shop',name:food?'Ruokakauppa':'Kauppa',id:'s'+b.seed,store:'display'})
            continue
          }
        }
        if([-.47,0,.47].some(f=>{
          const p=at(1.16,f*width)
          return p.blocked||Math.abs(p.y-kerb.y)>.33
        }))continue
        // No house has the same shop twice while another one is free.
        let n=key%sellers.length
        if(taken.size<sellers.length)while(taken.has(sellers[n][1]))n=(n+1)%sellers.length
        const [kind,name]=sellers[n]
        taken.add(name)
        shops.push({...place,y:kerb.y,kind,name,id:'v'+key})
      }
      // Do not leave an isolated pane or a second entrance across a gap.
      if(single){
        let first=0,best=0,longest=0
        for(let j=0;j<shops.length;j++){
          if(j&&shops[j].x-shops[j-1].x>pitch+.01)first=j
          if(j+1-first>longest){best=first;longest=j+1-first}
        }
        shops.splice(best+longest)
        shops.splice(0,best)
      }
      if(shops.length>=(block?2:1))rows.push({wall:[x,z,a,c],shops,doors:[]})
    }
  }
  // Keep the two faces with the most accessible display space, leaving
  // the other sides of a freestanding block available for service access.
  if(block){
    const span=(row:StreetRow)=>row.shops.reduce((sum,shop)=>sum+shop.width,0)
    const fronts=rows.sort((a,b)=>span(b)-span(a)).slice(0,2)
    if(block[0]!=='row'&&fronts.length){
      const shops=fronts[0].shops
      // A large store keeps its display by the entrance. Leave the
      // loading end and side walls solid once the front fills forty metres.
      const centre=Math.floor(shops.length/2)
      const bays=Math.round(40/shops[0].width)
      const start=Math.max(0,centre-Math.floor(bays/2))
      shops[centre].store='entry'
      if(fronts.reduce((sum,row)=>sum+span(row),0)>40)
        return [{...fronts[0],shops:shops.slice(start,start+bays)}]
    }
    return fronts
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
  // The city packs low retail buildings as offices. As in the residential
  // typology, leave taller offices and surveyed shells to their own finish.
  const block=retail.get(b.id)
  if(block&&(b.mesh!==false||b.kind!=='office'||!finite(b.floors)||b.floors>2))return []
  const suburb=!block&&!highStreet&&!described(tile.x+96,tile.z+96)&&!oldStreets(tile)
  const rows=!suburb?block||highStreet||district==='central'||district==='kallio'?shoppingStreet(tile,b,highStreet,block):[]:finite(b.seed)&&keeps(b.seed,b.kind==='office'?3:5)?shoppingStreet(tile,b,false,undefined,b.kind==='office'?lunch:corner).slice(0,1):[]
  generated.set(b,rows)
  return rows
}

/** The shops that the street shows at a building: the ones the city names, or else its own. */
export function shopsOf(records:unknown,tile:Tile,b:Building){
  const mapped=frontsOf(records,tile,b)
  return mapped.length?mapped:generatedRows(tile,b)
}

/** Whether a shop or its door takes a part of the wall that is `half` metres wide to each side of a place. */
export function besideShop(rows:readonly StreetRow[],x:number,z:number,half:number){
  return rows.some(({wall:[a,c,u,v],shops,doors})=>{
    const l=Math.hypot(u-a,v-c),along=((x-a)*(u-a)+(z-c)*(v-c))/l
    return Math.abs((x-a)*(v-c)-(z-c)*(u-a))<l*1.35&&(shops.some(s=>Math.abs(along-s.x)<s.width/2+half)||doors.some(d=>Math.abs(along-d.x)<.85+half))
  })
}

/** The shops of a house with a model of its own, which leaves its walls free for them up to a height, and the door of the house in the widest gap. */
export function modelRows(tile:Tile,b:Building,{ring,top}:{readonly ring:[number,number][];readonly top:number}):readonly StreetRow[]{
  const rows=generatedRows(tile,{...b,rings:[[ring]]}).filter(row=>row.shops.every(s=>s.y+BOARD<top))
  let widest=2.2,at:{row:StreetRow;x:number}|undefined
  for(const row of rows){
    const [x,z,u,v]=row.wall
    let from=0
    for(const {x:middle,width} of [...row.shops,{x:Math.hypot(u-x,v-z),width:0}]){
      const gap=middle-width/2-from
      if(gap>widest){widest=gap;at={row,x:from+gap/2}}
      from=middle+width/2
    }
  }
  if(!at)return rows
  const {row,x}=at,[a,c,u,v]=row.wall,length=Math.hypot(u-a,v-c),dx=(u-a)/length,dz=(v-c)/length
  const door={x,y:localSurface(tile,a+dx*x-dz,c+dz*x+dx).y,label:/\d+\w*/.exec(String(b.address))?.[0]??''}
  return rows.map(r=>r===row?{...r,doors:[door]}:r)
}
