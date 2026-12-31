import {finite,list,numbers} from '../../core/rc.js'

const SIZE=192,STEP=2,N=SIZE/STEP
const HOMES:ReadonlySet<unknown>=new Set(['apartment','modern','functional','timber','small'])
/** Metres from the wall of a home to where the mower turns. */
const REACH=15
const known=new WeakMap<object,Uint8Array>()
/** Around homes somebody mows, wherever the map only knows open ground. One garden in nine runs wild. */
export function mown(tile:{ground:object;x:number;z:number;buildings?:unknown},x:number,z:number){
  let cells=known.get(tile.ground)
  if(!cells){
    known.set(tile.ground,cells=new Uint8Array(N*N))
    if(list(tile.buildings))for(const b of tile.buildings as readonly {kind?:unknown;seed?:unknown;rings?:unknown}[]){
      const ring:unknown=list(b.rings)&&list(b.rings[0])?b.rings[0][0]:undefined
      if(!HOMES.has(b.kind)||!list(ring)||finite(b.seed)&&b.seed%9===4)continue
      const walls=ring.filter(numbers)
      for(const [i,[ax,az]] of walls.entries()){
        const [bx,bz]=walls[(i+1)%walls.length],dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1
        const from=(v:number,w:number,o:number)=>Math.max(0,Math.floor((Math.min(v,w)-REACH-o)/STEP)),to=(v:number,w:number,o:number)=>Math.min(N-1,Math.floor((Math.max(v,w)+REACH-o)/STEP))
        for(let k=from(az,bz,tile.z);k<=to(az,bz,tile.z);k++)for(let j=from(ax,bx,tile.x);j<=to(ax,bx,tile.x);j++){
          const u=tile.x+(j+.5)*STEP-ax,v=tile.z+(k+.5)*STEP-az,t=Math.max(0,Math.min(1,(u*dx+v*dz)/l2))
          if((u-dx*t)**2+(v-dz*t)**2<REACH*REACH)cells[k*N+j]=1
        }
      }
    }
  }
  const j=Math.floor((x-tile.x)/STEP),k=Math.floor((z-tile.z)/STEP)
  return j>=0&&k>=0&&j<N&&k<N&&cells[k*N+j]===1
}
