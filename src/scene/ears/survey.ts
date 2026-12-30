import {clamp,mix} from '../../core/route.js'
import type {Roofs} from '../../render/behind.js'
import type {Room} from '../../audio/index.js'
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
interface Wall extends Spot {gap:number;share:number}
/** A thing that stands still in the city and is heard, like a fan in a wall. */
export interface Still extends Spot {id:number;roll:number}
const RAYS=24,STEP=3,FAR=75,WALLS=4,REACH=22
/** A number from 0 to 1 that belongs to a place. */
export function roll(x:number,z:number,salt=0){
  let h=Math.imul(Math.round(x)*73856093^Math.round(z)*19349663^salt*83492791,0x9e3779b1)
  h=Math.imul(h^h>>>15,0x85ebca6b)
  return ((h^h>>>13)>>>0)/4294967296
}

/** Looks around from the ears, and finds how the walls there answer and what hangs on them. */
export class Survey{
  readonly room:Room&{walls:number[]}={tail:.4,echo:.02,dull:5200,wide:20,walls:new Array<number>(WALLS*4).fill(0),leaves:0}
  /** Trees near the ears, and spots on the walls of houses. */
  readonly trees:Still[]=[]
  readonly spots:Still[]=[]
  readonly parked:Still[]=[]
  /** How much of the horizon houses close off, from 0 to 1. */
  closed=0
  private readonly walls:Wall[]=[]
  private readonly gaps=new Float32Array(RAYS)
  private readonly tops=new Float32Array(RAYS)
  constructor(private readonly roofs:RoofMap){}
  /** `leafy` is how much of their leaves the trees have. */
  look(eye:Spot,tile:Tile|undefined,leafy:number){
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
  enclose(kind:'tunnel'|'hall'){
    const {room,walls}=this,tunnel=kind==='tunnel'
    walls.length=0
    this.trees.length=this.spots.length=this.parked.length=0
    this.closed=1
    room.tail=tunnel?2:1.9
    room.echo=tunnel?.3:.2
    room.dull=tunnel?2700:3600
    room.wide=tunnel?5.2:18
    room.leaves=0
    for(const [x,z] of [[1,0],[-1,0]])walls.push({x,y:0,z,gap:tunnel?2.6:9,share:.85})
  }
  /** Where the walls are from ears at `x`, `z` that look ahead, since the last look around at `from`. */
  turn(from:Spot,eye:Spot,right:Spot,ahead:Spot){
    const {room:{walls:out},walls}=this
    for(let i=0;i<WALLS;i++){
      const w=walls[i],o=i*4
      if(i>=walls.length){out[o+3]=0;continue}
      out[o]=w.x*right.x+w.z*right.z
      out[o+1]=w.x*ahead.x+w.z*ahead.z
      out[o+2]=Math.max(.6,w.gap-(eye.x-from.x)*w.x-(eye.z-from.z)*w.z)
      out[o+3]=w.share
    }
  }
}
