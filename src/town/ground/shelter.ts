import {rutSpan} from '../../render/ruts.js'
import {isIsland,shelterBack,shelterFront,sheltered} from '../stops/footprint.js'
import {DECK,type Street} from '../streets/roads/record.js'
import {SIZE,localSurface,offset,type Building,type Platform,type Tile} from './spatial.js'

/** Half the width of a crown, as a share of the height of the tree, and how much rain it keeps off. */
const CROWN=.29,LEAVES=.62
const low=new Set(['bush','grass','flower'])
/** Metres of free height below a floor that make it a roof over the street. */
const HEADROOM=2
/** Metres from the road on a bridge to its underside, and from the platform of a stop to its roof. */
const DEEP=.8,STOP=2.5
/** A tile with what stands on it. */
type Site=Parameters<typeof localSurface>[0]&Pick<Tile,'plants'>&{buildings:readonly Pick<Building,'tri'>[]}
interface Stop {d:Pick<Platform,'side'|'width'|'points'|'code'>}
interface Marks {
  /** A round shade that fades to its rim. */
  round(x:number,z:number,radius:number,share:number):void
  /** A roof over this triangle, how high it hangs, and whether it is the glass of a stop. */
  roof(corners:readonly [x:number,z:number,x:number,z:number,x:number,z:number],y:number,glass:boolean):void
}

/** What keeps the rain off the ground: floors above a passage or an arcade, bridges, the roofs of stops, and trees in leaf. */
export function* shelters<S extends Site>(tiles:Iterable<S>,streets:(tile:S)=>readonly Street[],stops:readonly Stop[],west:number,north:number,{round,roof}:Marks){
  const outside=(x:number,z:number,reach:number)=>x<west-reach||z<north-reach||x>west+rutSpan+reach||z>north+rutSpan+reach
  const slab=(x:number,z:number,ax:number,az:number,bx:number,bz:number,y:number,glass:boolean)=>{
    roof([x-ax-bx,z-az-bz,x+ax-bx,z+az-bz,x+ax+bx,z+az+bz],y,glass)
    roof([x-ax-bx,z-az-bz,x+ax+bx,z+az+bz,x-ax+bx,z-az+bz],y,glass)
  }
  for(const tile of tiles){
    yield
    for(const [x,,z,height,kind] of tile.plants)if(height>3&&!low.has(kind)&&!outside(x,z,8))round(x,z,Math.min(7,height*CROWN),LEAVES)
    for(const [i,b] of tile.buildings.entries()){
      if(i%8===0)yield
      undersides(tile,b)
    }
    for(const street of streets(tile))if(street.flags&DECK)for(let s=1;s<street.length;s+=2){
      const p=street.at(s),x=tile.x+p.x,z=tile.z+p.z
      if(p.y===undefined||outside(x,z,12)||p.y-localSurface(tile,x,z).y<HEADROOM)continue
      const middle=(p.right-p.left)/2,half=(p.left+p.right)/2
      slab(x+p.nx*middle,z+p.nz*middle,p.nz*1.05,-p.nx*1.05,p.nx*half,p.nz*half,p.y-DEEP,false)
    }
  }
  for(const {d} of stops){
    const p=d.points[Math.floor(d.points.length/2)]
    if(!p||!sheltered(d.width)||outside(p[0],p[2],12))continue
    const island=isIsland(d.code??''),front=shelterFront(d.width,island),back=shelterBack(d.width)
    const [x,,z]=offset(p,d.side*(1.35+(front+back)/2)),long=island?6.6:3.2,deep=(back-front)/2+.1
    slab(x,z,p[3]*long,p[4]*long,-p[4]*deep,p[3]*deep,p[1]+STOP,true)
  }
  function undersides(tile:Site,{tri:t}:Pick<Building,'tri'>){
    const cx=tile.x+SIZE/2,cz=tile.z+SIZE/2
    for(let i=0;i<t.length;i+=9){
      const y=t[i+1]
      if(t[i+4]!==y||t[i+7]!==y)continue
      const ax=cx+t[i]*.01,az=cz+t[i+2]*.01,bx=cx+t[i+3]*.01,bz=cz+t[i+5]*.01,dx=cx+t[i+6]*.01,dz=cz+t[i+8]*.01
      // Only what faces down, and hangs over a street that people can stand in.
      if((bx-ax)*(dz-az)-(bz-az)*(dx-ax)<=.02)continue
      const mx=(ax+bx+dx)/3,mz=(az+bz+dz)/3
      if(outside(mx,mz,40)||mx<tile.x||mz<tile.z||mx>=tile.x+SIZE||mz>=tile.z+SIZE||y*.01-localSurface(tile,mx,mz).y<HEADROOM)continue
      roof([ax,az,bx,bz,dx,dz],y*.01,false)
    }
  }
}
