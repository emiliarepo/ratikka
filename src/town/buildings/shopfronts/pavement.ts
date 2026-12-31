import {list,numbers,record} from '../../../core/rc.js'
import {localSurface,SIZE,type Tile} from '../../ground/spatial.js'
import {occupied} from '../walls.js'
import {closedShops} from '../../../render/weather.js'
import {frontLights,shopDoor,shopsOf,type StreetRow} from './model.js'
import type {Solid} from '../../ground/solids.js'

/** Half width along the wall and full depth from the back of the piece. */
export const sizes={
  board:[.31,.66],flowers:[.81,.69],crate:[.71,.66],rail:[.78,.65],table:[1.07,1.14],
  pot:[.31,.58],bike:[.92,.52],grit:[.53,.61],bin:[.29,.53],
  grate:[.51,.38],cover:[.32,.64],scuff:[.65,.91],joint:[1.5,1.28],
  cabinet:[.44,.38],cage:[.42,.7],sacks:[.52,.54],scooter:[.6,.5],fallen:[.6,1.24],
  pole:[.05,.1],sledge:[.3,.24],
  notes:[.15,.3],gum:[.72,1.2],stain:[.6,.6],scraps:[.3,.46],
} as const
export type Piece=keyof typeof sizes
/** `tx` and `tz` follow the wall. Nobody puts a thing down quite straight: `turn` is how far it stands off that line.
 * A mark on the ground follows it, by `rise` metres per metre along the wall and `fall` away from it. */
export interface Site {kind:Piece;x:number;y:number;z:number;tx:number;tz:number;seed:number;turn?:number;rise?:number;fall?:number
  /** What the shop behind it sells. */
  shop?:string
  /** The share of shops that are shut when this one shuts, as its window has it. */
  shuts?:number}
export interface FrontWalk {wall:StreetRow['wall'];entries:number[]}
/** The snow map needs the same door positions as the pavement furniture. */
export const frontWalks=new WeakMap<Tile,FrontWalk[]>()
export type Stop={origin:{x:number;z:number;tx:number;tz:number};sign:{width?:number}}
export type Clear=(x:number,y:number,z:number)=>boolean
export const paving:ReadonlySet<number>=new Set([6,10,11,19,23])
const street:Piece[]=['bike','grit','bin','cabinet','bike','scooter','cabinet']
/** What a shop sells before its door. It takes that in when it rains, through the winter unless it is clothes on a dry day, and before it closes. */
const goods:ReadonlySet<Piece>=new Set<Piece>(['rail','crate','flowers'])
/** Whether a shop has this out at this hour. Everything else stands there day and night. */
export function putOut({kind,shuts=.4}:Pick<Site,'kind'|'shuts'>,hour:number,rain:boolean,snowing:boolean,winter:boolean){
  if(!goods.has(kind))return true
  if(rain||snowing||winter&&kind!=='rail'||hour<7.5||hour>21)return false
  return Math.max(closedShops(hour-.4),closedShops(hour+.4))<shuts
}
/** Nobody walks into these. */
export const flat:ReadonlySet<Piece>=new Set<Piece>(['grate','cover','scuff','joint','notes','gum','stain','scraps'])
/** How far a piece may stand off the line of the wall, in radians each way. */
const loose:Partial<Record<Piece,number>>={board:.2,flowers:.05,crate:.05,rail:.07,table:.16,pot:3,bike:.07,grit:.05,bin:.3,cage:.16,pole:.3,sledge:.12,sacks:.2,scooter:.3}
const turned=(kind:Piece,seed:number)=>((seed%211)/105-1)*(loose[kind]??0)
export function footprintOf({kind,x,y,z,tx,tz,turn=0}:Site,scale=1):Solid|undefined{
  if(flat.has(kind))return
  const [w,d]=sizes[kind],half=(w-d*.5)*scale,c=Math.cos(turn),s=Math.sin(turn)
  // Deeper than wide, such as a roll cage or a scooter that has been knocked over: it reaches out from the wall.
  if(half<0)return {x,y,z,dx:-(tz*c+tx*s)*(d*.5-w)*scale,dz:(tx*c-tz*s)*(d*.5-w)*scale,r:w*scale}
  return {x,y,z,dx:(tx*c-tz*s)*half,dz:(tz*c+tx*s)*half,r:d*.5*scale}
}
/** Every part of a crossing, with room to step onto it. */
export function crossingsOf(tile:Tile){
  const out:{x:number;z:number;r:number}[]=[]
  if(record(tile.crosswalks))for(const row of Object.values(tile.crosswalks)){
    if(!list(row)||!list(row[3]))continue
    for(const ring of row[3]){
      if(!numbers(ring)||!ring.length)continue
      const x=ring[0]*.01,z=ring[1]*.01
      let r=0
      for(let i=2;i<ring.length;i+=2)r=Math.max(r,Math.hypot(ring[i]*.01-x,ring[i+1]*.01-z))
      out.push({x,z,r:r+.65})
    }
  }
  return out
}

function stock(kind:string):Piece{
  switch(kind){
    case 'florist':return 'flowers'
    case 'greengrocer':case 'convenience':case 'supermarket':return 'crate'
    case 'second_hand':case 'clothes':case 'shoes':return 'rail'
    case 'pub':case 'cafe':case 'restaurant':case 'bakery':return 'table'
    default:return 'board'
  }
}

/** What waits by the wall for the van or for the bin lorry. */
function waste(kind:string):Piece|undefined{
  switch(kind){
    case 'supermarket':case 'convenience':case 'bakery':case 'greengrocer':case 'alcohol':return 'cage'
    case 'restaurant':case 'fast_food':case 'pub':case 'kitchen':case 'bar':return 'sacks'
  }
}

/** Sample the full frontage and the continuous walking strip in front of it.
 * A tile cannot promise a clear way across a neighbour it hasn't loaded. */
export function* pavementSites(tile:Tile,rows:readonly StreetRow[],stops:readonly Stop[],clear:Clear,
                              entrances:readonly {x:number;z:number}[]=[]){
  const crossings=crossingsOf(tile)
  const sites:Site[]=[],walks:FrontWalk[]=[]
  const near=stops.filter(({origin:p})=>Math.abs(p.x-tile.x-96)<133&&Math.abs(p.z-tile.z-96)<133)
  for(const row of rows){
    const {wall,doors,shops}=row
    yield
    const [x,z,a,b]=wall
    const len=Math.hypot(a-x,b-z)
    if(len<1.6)continue
    const tx=(a-x)/len,tz=(b-z)/len
    const seed=(Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663))>>>0
    const entries=doors.map(d=>d.x)
    for(const e of entrances)if(Math.abs((e.z-z)*tx-(e.x-x)*tz)<.65){
      const u=(e.x-x)*tx+(e.z-z)*tz
      if(u>0&&u<len&&!entries.some(a=>Math.abs(a-u)<.5))entries.push(u)
    }
    for(const shop of shops){
      const door=shopDoor({doors},shop)
      if(shop.store==='entry')entries.push(shop.x)
      else if(door)entries.push(door.x)
      else if(shop.id.startsWith('v'))entries.push(shop.x+(Number(shop.id.slice(1))%5%2?1:-1)*(shop.width/2-.66))
    }
    walks.push({wall,entries})
    function place(kind:Piece,u:number,back:number,shop?:string,shuts?:number){
      const [w,d]=sizes[kind],low=flat.has(kind),mid=back+d/2
      const X=x+tx*u-tz*mid,Z=z+tz*u+tx*mid
      if(u<w||u>len-w||X<tile.x+1.3||Z<tile.z+1.3||X>tile.x+SIZE-1.3||Z>tile.z+SIZE-1.3)return false
      if(kind!=='scuff'&&kind!=='joint'&&(entries.some(e=>Math.abs(e-u)<w+1.1)||
        // The door of the next house, or of one round the corner.
        entrances.some(e=>Math.hypot(e.x-X,e.z-Z)<w+1.2)))return false
      const foot=localSurface(tile,X,Z)
      if(!paving.has(foot.id)||foot.blocked||!clear(X,foot.y,Z))return false
      if(near.some(({origin:p,sign})=>Math.abs((X-p.x)*p.tx+(Z-p.z)*p.tz)<24+w&&
        Math.abs((X-p.x)*p.tz-(Z-p.z)*p.tx)<(sign.width??3.8)+1.4))return false
      if(tile.flights?.some(f=>Math.hypot(X-f.x,Z-f.z)<f.count*f.run+f.width+3))return false
      const end=back+d+(low?0:1.9)
      const touches=(px:number,pz:number,r:number)=>{
        const along=(px-x)*tx+(pz-z)*tz-u,out=(pz-z)*tx-(px-x)*tz
        return Math.abs(along)<w+r&&out>back-r&&out<end+r
      }
      if(crossings.some(p=>touches(p.x,p.z,p.r)))return false
      if(tile.props.some(([type,px,,pz,,size])=>touches(px,pz,type==='zebra'?size/2+2:type==='parked_car'?2.4:type==='rack'||type==='seat'?1.1:.48))||
        tile.plants.some(([px,,pz,h])=>h>1&&touches(px,pz,.52)))return false
      // Two façades can meet at a corner. Keep earlier walking strips
      // clear too, including a strip running across this wall.
      for(const s of sites){
        const [half,depth]=sizes[s.kind]
        if(touches(s.x,s.z,Math.max(half,depth/2)+.12)&&(!low||!flat.has(s.kind)||Math.hypot(s.x-X,s.z-Z)<.9))return false
        if(low||flat.has(s.kind))continue
        const reach=Math.max(w,d/2),dx=X-s.x,dz=Z-s.z
        const out=dz*s.tx-dx*s.tz-depth/2
        if(out>-reach&&out<1.9+reach&&Math.abs(dx*s.tx+dz*s.tz)<half+reach)return false
      }
      const across=Math.ceil(2*w/.24),out=Math.ceil((end-back)/.24)
      for(let j=0;j<=across;j++)for(let k=0;k<=out;k++){
        const along=u-w+2*w*j/across,r=back+(end-back)*k/out
        const px=x+tx*along-tz*r,pz=z+tz*along+tx*r
        if(px<tile.x||px>=tile.x+SIZE||pz<tile.z||pz>=tile.z+SIZE)return false
        const p=localSurface(tile,px,pz)
        if(!paving.has(p.id)||Math.abs(p.y-foot.y)>(r<=back+d?.105:.29))return false
        if(tile.walls?occupied(tile,px,pz):p.blocked)return false
      }
      const own=(seed+Math.round(u*23))>>>0
      sites.push({x:X,z:Z,y:foot.y,tx,tz,kind,seed:own,turn:turned(kind,own),shop,shuts})
      return true
    }
    for(const shop of shops){
      const {x:u,width,kind,id,store}=shop
      if(store)continue
      const side=Number(id.slice(1))%5%2?-1:1,offer=stock(kind)
      const start=u+side*(width*.5-sizes[offer][0]-.36)
      if(width>2*sizes[offer][0]+.72&&!place(offer,start,.41,kind,frontLights(row,shop)[0]?.[1])&&offer!=='board')
        place('board',u+side*(width*.5-.76),.48,kind)
      if(width>5.6&&(offer==='table'||Number(id.slice(1))%3===0))place(offer==='table'?'board':'pot',u-side*.28,.43,kind)
      if(width>7.1&&offer==='table')place('table',u-side*1.73,.42,kind)
      const out=waste(kind)
      if(out&&Number(id.slice(1))%3!==1)place(out,u-side*(width*.5+sizes[out][0]-.2),.36)
    }
    for(const u of entries){
      place('scuff',u,.39)
      if((seed+Math.round(u))%3&&!sites.some(s=>s.kind==='pot'&&Math.hypot(s.x-x-tx*u,s.z-z-tz*u)<3.7)){
        if(!place('pot',u-1.62,.39))place('pot',u+1.62,.39)
      }
    }
    if(len>5){
      const utility=street[seed%street.length],spare=street[(seed+3)%street.length]
      // Not always at the same distance from the corner.
      const shift=seed%97/97*Math.min(4,len*.12)
      const put=(kind:Piece,places:number[])=>places.some(u=>
        !shops.some(s=>Math.abs(s.x-u)<s.width/2+sizes[kind][0])&&place(kind,u,.36))
      put(utility,[1.62+shift,len-1.62-shift,len*.45])
      if(len>22)put(spare,[len*.62+shift,len*.3-shift])
      place('grate',len-1.53,.36)
      if(len>10)place('cover',len*.53,1.83)
      // Only carry seams along a measured, parallel kerb. At corners,
      // crossings and oblique stretches leave the surface alone.
      const edge=(u:number)=>{
        for(let r=1.6;r<8;r+=.2){
          const id=localSurface(tile,x+tx*u-tz*r,z+tz*u+tx*r).id
          if(!paving.has(id))return [7,12,13,22,25].includes(id)?r:0
        }
        return 0
      }
      for(let u=1.5;u+1.5<len;u+=3){
        const r=edge(u)
        if(r<3.1||Math.abs(edge(u-1.5)-r)>.35||Math.abs(edge(u+1.5)-r)>.35)continue
        place('joint',u,r-1.56)
      }
    }
  }
  frontWalks.set(tile,walks)
  return sites
}

/** On residential façades leave the central entrance and both returns clear. */
export function frontage(tile:Tile,data:unknown,hidden:ReadonlySet<unknown>){
  const rows:StreetRow[]=[]
  for(const b of tile.buildings){
    if(hidden.has(b.id)||b.ratu!=null&&hidden.has(b.ratu)||b.landmark||b.decorationCut||b.ownedStreetFrontOpenings?.length)continue
    const front=shopsOf(data,tile,b)
    rows.push(...front)
    if(!b.address||b.sompa||!['classic','jugend','functional','apartment','modern'].includes(String(b.kind)))continue
    for(const [ring] of b.rings){
      const reverse=ring.reduce((s,[x,z],i)=>{const [u,v]=ring[(i+1)%ring.length];return s+x*v-z*u},0)>0
      for(let i=0;i<ring.length;i++){
        const start=ring[i],end=ring[(i+1)%ring.length]
        const [[x,z],[a,b]]=reverse?[end,start]:[start,end]
        const len=Math.hypot(a-x,b-z)
        if(len<=9)continue
        const tx=(a-x)/len,tz=(b-z)/len
        if(front.some(({wall:[u,v,m,n]})=>Math.abs((u-x)*tz-(v-z)*tx)<.5&&
          Math.abs((m-x)*tz-(n-z)*tx)<.5&&Math.abs((u+m-2*x)*tx+(v+n-2*z)*tz-len)<len+Math.hypot(u-m,v-n)))continue
        rows.push({wall:[x,z,a,b],doors:[],shops:[]})
      }
    }
  }
  return rows
}
