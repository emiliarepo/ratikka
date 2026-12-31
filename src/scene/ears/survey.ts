import {clamp,mix} from '../../core/route.js'
import type {Roofs} from '../../render/behind.js'
import type {Room} from '../../audio/index.js'
import type {Echoes} from './echoes.js'
import type {Outlines} from './outlines.js'
import type {Tile} from '../../town/ground/spatial.js'

const SIZE=192,CELL=4,ROW=48
type Heights=ArrayLike<number>|undefined
/** How high the houses stand at a place, from the squares that the renderer keeps to know what they hide. */
export function createRoofs(tiles:ReadonlyMap<string,Roofs>,far?:(key:string)=>Heights){
  let atI=NaN,atK=NaN,heights:Heights
  return {
    /** Tiles come and go between two steps. */
    renew(){atI=NaN},
    at(x:number,z:number){
      const i=Math.floor(x/SIZE),k=Math.floor(z/SIZE)
      if(i!==atI||k!==atK){
        const key=i+'_'+k
        atI=i;atK=k
        heights=tiles.get(key)?.house?.userData.skyline??far?.(key)
      }
      return heights?.[Math.floor((z-k*SIZE)/CELL)*ROW+Math.floor((x-i*SIZE)/CELL)]??-Infinity
    },
  }
}
type RoofMap=ReturnType<typeof createRoofs>

/** What the houses in between leave of a sound, and up to which pitch. Low sounds come round the corner. */
export function shade(roofs:RoofMap,from:Spot,x:number,y:number,z:number,out:{gain:number;cut:number}){
  const dx=x-from.x,dy=y-from.y,dz=z-from.z,n=Math.ceil(Math.hypot(dx,dz)/CELL)
  let hidden=0
  // Its own wall does not stand in its way.
  for(let i=1;i<n-1&&hidden<3;i++)if(roofs.at(from.x+dx*i/n,from.z+dz*i/n)>from.y+dy*i/n+.5)hidden++
  out.gain=[1,.5,.28,.17][hidden]
  out.cut=[2e4,2600,1200,720][hidden]
}

/** The way of a sound round the corner that is nearest to it. */
export interface Bend {gain:number;cut:number;/** Where it seems to come from: one metre of the way from the ears to that corner. */bent:boolean;wx:number;wz:number}
/** Metres between two places where a corner is looked for, and metres that a way round may be longer than the straight one. */
const CORNER=5,DETOUR=70
/** Whether no house stands between two places. The line climbs from one to the other. */
function clear(roofs:RoofMap,ax:number,ay:number,az:number,bx:number,by:number,bz:number){
  const n=Math.ceil(Math.hypot(bx-ax,bz-az)/CELL)
  for(let i=1;i<n-1;i++)if(roofs.at(ax+(bx-ax)*i/n,az+(bz-az)*i/n)>ay+(by-ay)*i/n+.5)return false
  return true
}
/** Behind a house a sound comes round its corner, from there and not through the wall. The longer the way round, the less is left of it. `gaps` are the metres to
 * the walls in every direction from the ears. */
export function bend(roofs:RoofMap,from:Spot,gaps:ArrayLike<number>,x:number,y:number,z:number,out:Bend){
  const far=Math.hypot(x-from.x,z-from.z),turn=2*Math.PI/gaps.length
  let best=far+DETOUR
  out.bent=false
  for(let i=0;i<gaps.length;i++){
    const ux=Math.sin(i*turn),uz=-Math.cos(i*turn)
    for(let d=CORNER;d<gaps[i]-1;d+=CORNER){
      const px=from.x+ux*d,pz=from.z+uz*d,way=d+Math.hypot(x-px,z-pz)
      if(way>=best||!clear(roofs,px,from.y,pz,x,y,z))continue
      best=way
      out.bent=true
      out.wx=ux
      out.wz=uz
    }
  }
  if(!out.bent)return
  const {gain,cut}=past(best-far)
  out.gain=Math.max(out.gain,gain)
  out.cut=Math.max(out.cut,cut)
}

/** The same by the true corners of the houses: `corners` are those that the ears see, as x and z. A sound that no single corner leads to is left as it was. */
export function round(walls:Outlines,from:Spot,corners:readonly number[],x:number,y:number,z:number,out:Bend){
  out.bent=false
  if(walls.clear(from.x,from.y,from.z,x,y,z)){out.gain=1;out.cut=2e4;return true}
  const far=Math.hypot(x-from.x,z-from.z)
  let best=far+DETOUR
  for(let i=0;i<corners.length;i+=2){
    const cx=corners[i],cz=corners[i+1],first=Math.hypot(cx-from.x,cz-from.z),way=first+Math.hypot(x-cx,z-cz)
    if(first<.5||way>=best||!walls.clear(cx,from.y,cz,x,y,z))continue
    best=way
    out.bent=true
    out.wx=(cx-from.x)/first
    out.wz=(cz-from.z)/first
  }
  if(!out.bent)return false
  Object.assign(out,past(best-far))
  return true
}
/** What is left of a sound that goes round a corner, by how much longer that way is. The walls of the side street carry it along, so it falls more slowly than behind a lone screen. */
const past=(more:number)=>({gain:.62/(1+.3*more)**.6,cut:5200/(1+.9*more)**.6})

/** What a roof leaves of a bang above the city. Sound bends over its edge, and the longer the way round is, the less comes of what is high. */
export function overRoofs(roofs:RoofMap,from:Spot,x:number,y:number,z:number,out:{gain:number;cut:number}){
  const dx=x-from.x,dy=y-from.y,dz=z-from.z,far=Math.hypot(dx,dz),n=Math.min(90,Math.ceil(far/CELL))
  let detour=0
  for(let i=1;i<n;i++){
    // Near the ears and near the burst a house counts most, so look there more closely.
    const u=n*CELL<far?.5-.5*Math.cos(i/n*Math.PI):i/n,above=roofs.at(from.x+dx*u,from.z+dz*u)-from.y-dy*u
    if(above>0)detour=Math.max(detour,above*above/2*(1/(far*u)+1/(far*(1-u))))
  }
  // Even in the deepest shadow the wall across the street still sees the bang, and throws it down.
  out.gain=detour?Math.max(.5,.85-.1*detour):1
  out.cut=detour?Math.max(1500,Math.min(2e4,330/detour)):2e4
}

export interface Spot {x:number;y:number;z:number}
interface Wall extends Spot {gap:number;share:number;from?:number;until?:number}
/** A thing that stands still in the city and is heard, like a fan in a wall. */
export interface Still extends Spot {id:number;roll:number}
const RAYS=24,STEP=3,FAR=75,WALLS=4,MOST=6,REACH=22
/** Energy that the hall of the engine gives each ear of a clap of one. */
const HALL=.25
/** What one ear gets of a sound in the open next to a place without a head. The echo must not get more. */
const EARED=.52
/** A number from 0 to 1 that belongs to a place. */
export function roll(x:number,z:number,salt=0){
  let h=Math.imul(Math.round(x)*73856093^Math.round(z)*19349663^salt*83492791,0x9e3779b1)
  h=Math.imul(h^h>>>15,0x85ebca6b)
  return ((h^h>>>13)>>>0)/4294967296
}

/** Looks around from the ears, and finds how the walls there answer and what hangs on them. */
export class Survey{
  readonly room:Room&{walls:number[];spans:number[]}={tail:.4,echo:.02,dull:5200,wide:20,walls:new Array<number>(MOST*4).fill(0),spans:new Array<number>(MOST*2).fill(0),leaves:0}
  /** Trees near the ears, and spots on the walls of houses. */
  readonly trees:Still[]=[]
  readonly spots:Still[]=[]
  readonly parked:Still[]=[]
  /** How much of the horizon houses close off, from 0 to 1. */
  closed=0
  private readonly walls:Wall[]=[]
  private readonly open={tail:0,echo:0,dull:0,wide:0}
  /** Metres to the first wall in each direction, clockwise from the north. */
  readonly gaps=new Float32Array(RAYS)
  private readonly tops=new Float32Array(RAYS)
  constructor(private readonly roofs:RoofMap){}
  /** `leafy` is how much of their leaves the trees have. */
  look(eye:Spot,tile:Tile|undefined,leafy:number){
    this.exactly=false
    const {gaps,tops,room,roofs}=this,turn=2*Math.PI/RAYS
    let area=0,sides=0,open=0,high=0,hits=0
    for(let i=0;i<RAYS;i++){
      const x=Math.sin(i*turn),z=-Math.cos(i*turn)
      let d=STEP,top=0
      for(;d<=FAR;d+=STEP)if((top=roofs.at(eye.x+x*d,eye.z+z*d)-eye.y)>1)break
      const hit=d<=FAR
      while(hit&&d>1&&roofs.at(eye.x+x*(d-1),eye.z+z*(d-1))-eye.y>1)d--
      gaps[i]=hit?d-.5:FAR
      tops[i]=hit?Math.min(40,top):0
      area+=gaps[i]**2*turn/2
      if(hit){sides+=gaps[i]*turn*tops[i];high+=tops[i];hits++}else open+=gaps[i]*turn
    }
    const tall=hits?high/hits:8,closed=this.closed=hits/RAYS
    // The sky and the ends of the street take everything, and stone gives nearly everything back.
    const lost=area+open*tall+.06*sides+.04*area,all=2*area+sides+open*tall,mean=Math.min(.95,lost/all)
    // A sound only goes to and fro where walls face each other. One alone sends it back once.
    let pairs=0,often=0
    for(let i=0;i<RAYS/2;i++)if(tops[i]&&tops[i+RAYS/2]){pairs++;often+=1/(gaps[i]+gaps[i+RAYS/2])}
    const facing=pairs/RAYS*2
    room.tail=clamp(.161*area*tall/(-all*Math.log(1-mean)),.12,3)*mix(.2,1,facing)
    room.echo=Math.sqrt(16*Math.PI/lost)*mix(.3*closed,1,facing)
    if(pairs)room.wide=pairs/often
    this.face()
    this.green(eye,tile,leafy)
    this.hung(eye)
    room.dull=5400-2400*room.leaves
    this.keep()
  }
  /** Whether the outlines have as many houses here as the squares. */
  exactly=false
  /** Puts what the true outlines say in place of what the squares of 4 m gave. Where the map has no outline of what stands there, as beside some landmarks, the squares stay. */
  exact(echoes:Echoes){
    const {walls,room}=this,{gaps,tops,fronts}=echoes,half=gaps.length/2
    let met=0,pairs=0,often=0
    for(const top of tops)if(top>0)met++
    this.exactly=met/gaps.length>=.6*this.closed
    if(!this.exactly)return
    walls.length=0
    for(const {x,z,gap,share,from,until} of fronts)walls.push({x,y:0,z,gap,share,from,until})
    for(let i=0;i<half;i++)if(tops[i]&&tops[i+half]){pairs++;often+=1/(gaps[i]+gaps[i+half])}
    if(pairs)room.wide=pairs/often
    this.heard(echoes)
  }
  /** What the rays have found out since then. */
  heard({known,late,tail}:Echoes){
    if(!this.exactly||!known)return
    const {room}=this
    room.tail=Math.min(2.4,tail)
    room.echo=Math.sqrt(EARED*late/(HALL*Math.min(1,.1+tail)))
    this.keep()
  }
  private keep(){const {tail,echo,dull,wide}=this.room;Object.assign(this.open,{tail,echo,dull,wide})}
  /** Under a bridge or in a gateway the stone overhead throws every step back at once. `share` is how much of it is there, and `traced` whether the rays have met it, which then know better. */
  cover(share:number,traced=false){
    const {room,open}=this
    room.tail=traced?open.tail:mix(open.tail,Math.max(open.tail,1.7),share)
    room.echo=traced?open.echo:mix(open.echo,Math.max(open.echo,.3),share)
    room.vault=traced?share:0
    room.dull=mix(open.dull,2900,share)
    room.wide=mix(open.wide,9,share)
  }
  /** A wall sends a sound back where it faces the ears, and there it is nearer than to both sides of that. */
  private face(){
    const {gaps,tops,walls}=this,gap=(i:number)=>gaps[(i+RAYS)%RAYS]
    walls.length=0
    for(let i=0;i<RAYS;i++){
      if(!tops[i]||gap(i-1)<=gap(i))continue
      let end=i
      while(end<i+RAYS/2&&gap(end+1)===gap(i))end++
      if(gap(end+1)<gap(i))continue
      const angle=(i+end)*Math.PI/RAYS
      walls.push({x:Math.sin(angle),y:0,z:-Math.cos(angle),gap:gaps[i],share:.8*Math.min(1,tops[i]/6)})
    }
    walls.sort((a,b)=>a.gap-b.gap)
    if(walls.length>WALLS)walls.length=WALLS
    // A wall keeps its number while the head turns.
    walls.sort((a,b)=>Math.atan2(a.x,a.z)-Math.atan2(b.x,b.z))
  }
  private green(eye:Spot,tile:Tile|undefined,leafy:number){
    const {trees,parked}=this
    trees.length=parked.length=0
    let leaves=0
    for(const [x,y,z,height] of tile?.plants??[]){
      const d=Math.hypot(x-eye.x,z-eye.z)
      if(height<3||d>45)continue
      if(d<16)leaves+=.16
      trees.push({x,y:y+height*.7,z,id:roll(x*10,z*10)*1e6|0,roll:roll(x*10,z*10,1)})
    }
    this.room.leaves=Math.min(1,leaves)*leafy
    for(const [kind,x,y,z] of tile?.props??[])if(kind==='parked_car'&&Math.hypot(x-eye.x,z-eye.z)<30)
      parked.push({x,y:y+.4,z,id:roll(x*10,z*10,2)*1e6|0,roll:roll(x*10,z*10,3)})
  }
  /** Squares of a house with the street beside them. */
  private hung(eye:Spot){
    const {spots,roofs}=this
    spots.length=0
    const a=Math.floor(eye.x/CELL),b=Math.floor(eye.z/CELL),n=Math.ceil(REACH/CELL)
    for(let i=a-n;i<=a+n;i++)for(let k=b-n;k<=b+n;k++){
      const x=(i+.5)*CELL,z=(k+.5)*CELL
      if(roofs.at(x,z)<eye.y+1)continue
      for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]] as const){
        if(roofs.at(x+u*CELL,z+v*CELL)>eye.y-6)continue
        spots.push({x:x+u*CELL*.6,y:eye.y,z:z+v*CELL*.6,id:roll(i,k,4)*1e6|0,roll:roll(i,k,5)})
        break
      }
    }
  }
  /** Below the ground or in a hall the walls are close on every side. */
  enclose(kind:'tunnel'|'hall'|'passage'){
    const {room,walls}=this,tunnel=kind==='tunnel',tiled=kind==='passage'
    walls.length=0
    this.trees.length=this.spots.length=this.parked.length=0
    this.closed=1
    room.tail=tunnel?2:tiled?1.2:1.9
    room.echo=tunnel?.3:tiled?.32:.2
    // Glazed tiles keep the high notes.
    room.dull=tunnel?2700:tiled?4400:3600
    room.wide=tunnel?5.2:tiled?7:18
    room.leaves=0
    this.keep()
    for(const [x,z] of [[1,0],[-1,0]])walls.push({x,y:0,z,gap:tunnel?2.6:tiled?3.5:9,share:.85})
  }
  /** Where the walls are from ears at `x`, `z` that look ahead, since the last look around at `from`. */
  turn(from:Spot,eye:Spot,right:Spot,ahead:Spot){
    const {room:{walls:out,spans},walls}=this
    for(let i=0;i<MOST;i++){
      const w=walls[i],o=i*4
      if(i>=walls.length){out[o+3]=0;continue}
      out[o]=w.x*right.x+w.z*right.z
      out[o+1]=w.x*ahead.x+w.z*ahead.z
      out[o+2]=Math.max(.6,w.gap-(eye.x-from.x)*w.x-(eye.z-from.z)*w.z)
      out[o+3]=w.share
      // Along the wall the ears have moved as well.
      const along=(eye.x-from.x)*-w.z+(eye.z-from.z)*w.x
      spans[i*2]=(w.from??-1e3)-along
      spans[i*2+1]=(w.until??1e3)-along
    }
  }
}
