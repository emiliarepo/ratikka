export type Polygon = [number,number][][]
/** A wall counts at every height, unless it has a foot: then it only stops people who walk near that height. */
export interface WallTile {walls?:[id:string,poly:Polygon,foot?:number][];/** What the trim of its own houses adds, which may reach over its edge. */trims?:readonly Trim[];/** All such walls in this tile. They also stop people on a deck beside the house. */fences?:WallTile}
type Trim=readonly [id:string,poly:Polygon,foot:number]
interface Edge {a:number; b:number; x:number; z:number; length:number; u:number; v:number; foot?:number}
interface Bounds {left:number; right:number; top:number; bottom:number; poly:Polygon}
interface Bucket {edges:Edge[]; polys:Bounds[]}

// All distances in metres. The compiler repeats complete outlines in a 1 m
// halo. One starting bin therefore covers even a step across a cell seam.
export const radius=.32, maxStep=.2
const margin=radius+maxStep+.001
/** People pass above or below something that is this far from their floor. */
export const storey=2.5
// Kept by list, because a tile gets a new one when a house gives way.
const bins=new WeakMap<NonNullable<WallTile['walls']>,Map<number,Bucket>>()
/** What the trim of a house adds to the walls of its tile. */
const TRIM='trim '
const SIZE=192
type Placed=WallTile & {i:number;k:number}
const touches=([,[ring]]:Trim,{i,k}:Placed)=>[i,k].every((n,axis)=>
  ring.some(p=>p[axis]>n*SIZE-margin)&&ring.some(p=>p[axis]<(n+1)*SIZE+margin))
/** Takes such walls into the tile, in place of those from the last time that it was made. A walker asks only the tile underfoot, so a wall
 * goes to each loaded tile that it touches. */
export function fence(tile:Placed,barriers:readonly Trim[]=[],loaded:(i:number,k:number)=>Placed|undefined=()=>undefined){
  tile.trims=barriers
  const at=(i:number,k:number)=>i===tile.i&&k===tile.k?tile:loaded(i,k)
  const around=({i,k}:Placed)=>[-1,0,1].flatMap(a=>[-1,0,1].flatMap(b=>at(i+a,k+b)??[]))
  for(const t of around(tile)){
    if(!t.walls)continue
    const old=t.walls.filter(([id])=>id.startsWith(TRIM)),now=around(t).flatMap(o=>(o.trims??[]).filter(trim=>touches(trim,t)))
    // A new list has to be sorted into bins again, so keep one that is still right.
    if(old.length===now.length&&old.every(([,poly],n)=>poly===now[n][1]))continue
    const walls=now.map(([id,poly,foot]):[string,Polygon,number]=>[TRIM+id,poly,foot])
    t.fences=walls.length?{walls}:undefined
    t.walls=[...t.walls.filter(([id])=>!id.startsWith(TRIM)),...walls]
  }
}
const bin=(x:number)=>Math.floor(x/8)
const key=(x:number,z:number)=>x+4096*z

function index(walls:NonNullable<WallTile['walls']>){
  const grid=new Map<number,Bucket>()
  function add(x:number,z:number,u:number,v:number,item:Edge|Bounds){
    for(let i=bin(x-margin);i<=bin(u+margin);i++)for(let j=bin(z-margin);j<=bin(v+margin);j++){
      const k=key(i,j)
      let bucket=grid.get(k)
      if(!bucket)grid.set(k,bucket={polys:[],edges:[]})
      if('poly' in item)bucket.polys.push(item)
      else bucket.edges.push(item)
    }
  }
  for(const [,poly,foot] of walls){
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
    for(const ring of poly){
      let [a,b]=ring[ring.length-1]
      for(const [x,z] of ring){
        left=Math.min(left,x);right=Math.max(right,x)
        top=Math.min(top,z);bottom=Math.max(bottom,z)
        const length=Math.hypot(x-a,z-b)
        if(length)add(Math.min(a,x),Math.min(b,z),Math.max(a,x),Math.max(b,z),
          {a,b,x,z,length,u:(x-a)/length,v:(z-b)/length,foot})
        a=x;b=z
      }
    }
    add(left,top,right,bottom,{left,right,top,bottom,poly})
  }
  bins.set(walls,grid)
  return grid
}

function nearby({walls}:WallTile,x:number,z:number){
  return walls&&(bins.get(walls)??index(walls)).get(key(bin(x),bin(z)))
}

export function occupied(tile:WallTile,x:number,z:number){
  const list=nearby(tile,x,z)
  if(!list)return false
  for(const {a,b,u,v,length} of list.edges){
    const dx=x-a,dz=z-b,t=Math.max(0,Math.min(length,dx*u+dz*v))
    if((dx-t*u)**2+(dz-t*v)**2<radius**2-1e-10)return true
  }
  for(const {left,right,top,bottom,poly} of list.polys){
    if(x<left||x>right||z<top||z>bottom)continue
    let inside=false
    for(const ring of poly){
      let [a,b]=ring[ring.length-1]
      for(const [c,d] of ring){
        if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
        a=c;b=d
      }
    }
    if(inside)return true
  }
  return false
}

// First entry into the capsule around each segment. Side hits are linear,
// vertex hits quadratic. Ignore contacts moving away or parallel to the wall.
function firstHit(edges:Edge[],x:number,z:number,dx:number,dz:number){
  let time=1,nx=0,nz=0
  const speed2=dx*dx+dz*dz
  function cap(a:number,b:number){
    const p=x-a,q=z-b,dot=p*dx+q*dz
    if(dot>=0)return
    const det=radius**2*speed2-(p*dz-q*dx)**2
    if(det<=1e-18)return
    const t=(-dot-Math.sqrt(det))/speed2
    if(t< -1e-8||t>=time)return
    time=Math.max(0,t);nx=(p+t*dx)/radius;nz=(q+t*dz)/radius
  }
  for(const e of edges){
    const {a,b,u,v,length}=e
    const along=(x-a)*u+(z-b)*v,rate=dx*u+dz*v
    if(Math.min(along,along+rate)<0)cap(a,b)
    if(Math.max(along,along+rate)>length)cap(e.x,e.z)
    const normal=dz*u-dx*v
    if(Math.abs(normal)<1e-12)continue
    const sign=normal<0?1:-1
    const t=(sign*radius-((z-b)*u-(x-a)*v))/normal
    if(t< -1e-8||t>=time||along+rate*t<0||along+rate*t>length)continue
    time=Math.max(0,t);nx=-v*sign;nz=u*sign
  }
  return time<1?{time,nx,nz}:null
}

const away=({foot}:Edge,y:number)=>foot!==undefined&&Math.abs(foot-y)>storey

export function sweep(tile:WallTile,x:number,z:number,dx:number,dz:number,slide=false,y?:number){
  let edges=nearby(tile,x,z)?.edges
  if(y!==undefined&&edges?.some(e=>away(e,y)))edges=edges.filter(e=>!away(e,y))
  if(!edges?.length)return {x:x+dx,z:z+dz}
  for(let i=0;i<4&&dx*dx+dz*dz>1e-18;i++){
    const hit=firstHit(edges,x,z,dx,dz)
    if(!hit)return {x:x+dx,z:z+dz}
    if(!slide)return null
    const {time,nx,nz}=hit
    const t=Math.max(0,time-1e-6)
    x+=dx*t;z+=dz*t
    const inward=dx*nx+dz*nz
    dx=(1-time)*(dx-inward*nx)
    dz=(1-time)*(dz-inward*nz)
  }
  return {x,z}
}
