import {Matrix4} from 'three'
import {localSurface,surfaceId,type Tile} from '../ground/spatial.js'
import type {Instance} from '../buildings/residential/place.js'
import {SOFT} from './survey.js'
import {FLAT} from './sizes.js'

/** What a path from a door may lead to: anything hard that is no street. */
const PAVED:ReadonlySet<number>=new Set([6,7,9,10,11,19,23,24]),HALF=.62,SLAB=.5,FAR=28
const slabs=[0xa39f96,0x9a968d,0xaca89d,0x928f88]
type Spot=readonly [x:number,z:number,r:number]
export type Way=readonly [x:number,z:number,dx:number,dz:number,length:number]
const ways=new WeakMap<object,Way[]>()
/** The ways from the doors of a tile over its lawns. They come with the houses, so there can be more of them later. */
export const waysOf=(tile:{ground:object}):readonly Way[]=>ways.get(tile.ground)??[]
const laid=new WeakMap<object,Spot[]>()
/** Where slabs lie in the lawns of a tile, so that no grass grows there. */
export const slabsOf=(tile:{ground:object}):readonly Spot[]=>laid.get(tile.ground)??[]

/** The way from a door that opens on a lawn to the nearest paving: straight out first, then the shortest turn. The map draws most of these paths, but not all.
 * `nx` and `nz` look out of the house. */
export function wayFrom(tile:Tile,x:number,z:number,nx:number,nz:number):Way|undefined{
  let best:Way|undefined,least=Infinity
  if(!SOFT.has(surfaceId(tile,x+nx*.9,z+nz*.9)))return
  // What stands near, each with the room it takes.
  const near:Spot[]=[]
  for(const [u,,v,h] of tile.plants)if(h>.4&&Math.abs(u-x)<FAR+2&&Math.abs(v-z)<FAR+2)near.push([u,v,HALF+.35])
  for(const [kind,u,,v] of tile.props)if(!FLAT.has(kind)&&Math.abs(u-x)<FAR+3&&Math.abs(v-z)<FAR+3)near.push([u,v,kind==='parked_car'?2.9:kind==='shed'?3.2:1.5])
  for(let i=-4;i<=4;i++){
    const a=i*.28,dx=nx*Math.cos(a)-nz*Math.sin(a),dz=nz*Math.cos(a)+nx*Math.sin(a)
    const l=clear(tile,near,x,z,dx,dz)
    if(l&&l*(1+Math.abs(a)*.35)<least){least=l*(1+Math.abs(a)*.35);best=[x,z,dx,dz,l]}
  }
  return best
}
/** Metres to the paving that way, or 0 if something stands there, or the ground is too steep. */
function clear(tile:Tile,near:readonly Spot[],x:number,z:number,dx:number,dz:number){
  let before=localSurface(tile,x+dx*.9,z+dz*.9).y
  for(let d=.9;d<FAR;d+=.45){
    const X=x+dx*d,Z=z+dz*d,ids=[-HALF,0,HALF].map(u=>surfaceId(tile,X-dz*u,Z+dx*u))
    if(PAVED.has(ids[1]))return d>1.3?d:0
    if(ids.some(id=>!SOFT.has(id)&&!PAVED.has(id)))return 0
    const y=localSurface(tile,X,Z).y
    if(Math.abs(y-before)>.075)return 0
    before=y
    const c=Math.round(X-tile.x)+193*Math.round(Z-tile.z)
    if(d>1.4&&tile.blocked[c>>3]&(1<<(c&7)))return 0
    if(near.some(([u,v,r])=>Math.hypot(u-X,v-Z)<r))return 0
  }
  return 0
}
/** Lays slabs from a door to the nearest path. */
export function approach(tile:Tile,solids:Instance[],x:number,z:number,nx:number,nz:number,seed:number){
  const way=wayFrom(tile,x,z,nx,nz)
  if(!way)return
  const [,,dx,dz,length]=way,spots=laid.get(tile.ground)??[]
  laid.set(tile.ground,spots)
  ways.set(tile.ground,[...waysOf(tile),way])
  for(let i=0,n=Math.ceil((length-.3)/SLAB);i<n;i++){
    const d=.3+(i+.5)*SLAB
    for(const side of [-1,1]){
      const u=side*HALF/2,wide=HALF-.014,deep=SLAB-.014,X=x+dx*d+dz*u,Z=z+dz*d-dx*u,at=(a:number,b:number)=>localSurface(tile,X+dz*a+dx*b,Z-dx*a+dz*b).y
      // Each slab lies as the ground does, and a few millimetres higher or lower than the next.
      const along=at(0,.25)-at(0,-.25),across=at(.3,0)-at(-.3,0),y=(at(0,.25)+at(0,-.25))/2-.004+((seed>>>(i*2+side+1)%13)&7)/1200
      solids.push([new Matrix4().set(dz*wide,0,dx*deep,X,across/.6*wide,.09,along/.5*deep,y,-dx*wide,0,dz*deep,Z,0,0,0,1),slabs[(seed+i*3+side)&3]])
    }
    spots.push([x+dx*d,z+dz*d,HALF+.04])
  }
}

type Bed=readonly [x:number,z:number,tx:number,tz:number]
const planted=new WeakMap<object,Bed[]>()
/** Pieces of the beds at the foot of the houses of a tile, each as long as one of a hedge. */
export const bedsOf=(tile:{ground:object}):readonly Bed[]=>planted.get(tile.ground)??[]
interface Wall {lo:number;hi:number;dx:number;dz:number;at(u:number,y:number):{x:number;z:number};openings:readonly {left:number;right:number;door?:boolean}[]}
/** Shrubs along the wall of a small house, one garden in two, with room on both sides of a door. */
export function border(tile:Tile,wall:Wall,seed:number){
  const luck=Math.imul(seed^Math.round(wall.dx*50+wall.dz*90),0x2c1b3c6d)>>>0
  if(luck%2||wall.hi-wall.lo<5)return
  const beds=planted.get(tile.ground)??[]
  planted.set(tile.ground,beds)
  for(let u=wall.lo+1;u<wall.hi-1;u+=1.5){
    if(wall.openings.some(o=>o.door&&u>o.left-1.9&&u<o.right+1.9))continue
    const {x,z}=wall.at(u,0),nx=-wall.dz,nz=wall.dx
    // Along most walls runs a strip of gravel. The bed begins behind it.
    const d=[.65,.9,1.2,1.5,1.8].find(d=>[-.4,.4].every(e=>SOFT.has(surfaceId(tile,x+nx*(d+e*.6),z+nz*(d+e*.6)))))
    if(!d)continue
    const X=x+nx*d,Z=z+nz*d
    if((luck>>>8)%7===Math.floor(u)%7||slabsOf(tile).some(([a,b])=>Math.hypot(a-X,b-Z)<1.7)||
      tile.props.some(([kind,a,,b])=>kind!=='bay'&&Math.abs(a-X)+Math.abs(b-Z)<2.4))continue
    beds.push([X,Z,wall.dx,wall.dz])
  }
}
