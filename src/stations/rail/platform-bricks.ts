import {lerp3,type Batch,type Point} from '../../render/mesh.js'
import type {Tiles,TileSheets} from './passages.js'

type Flat=readonly [x:number,z:number]
/** Bricks and bands on a platform, in metres from its edge at the track inwards. */
export interface Bricks {
  /** The platforms of the map that make up this one. */
  decks:readonly string[]
  /** The middle of the platform. The last bricks end there. */
  axis:readonly [from:Flat,to:Flat]
  /** Sides nearer to the middle than this belong to stairs and lifts, not to a track. */
  out:number
  rows:readonly (readonly [near:number,far:number,look:number|Tiles])[]
}
/** An opening in a platform, in metres along a line and to its right. */
export interface Opening {x:number,z:number,tx:number,tz:number,s:readonly [number,number],r:number}

/** Above the paving, so that the two do not flicker. */
const LIFT=.012
/** Metres of one piece along the track, how closely it is checked for openings, and the smallest piece beside one. */
const PIECE=2.5,CHECK=.4,LEAST=.16

/** Lay the bricks over the paving of the map. They keep away from every opening. */
export function* layBricks({axis:[[ax,az],[bx,bz]],out,rows}:Bricks,rims:readonly (readonly Point[])[],height:(x:number,z:number)=>number|undefined,
  openings:readonly Opening[],m:Batch,sheets:TileSheets){
  const l=Math.hypot(bx-ax,bz-az),tx=(bx-ax)/l,tz=(bz-az)/l
  const right=(x:number,z:number)=>(z-az)*tx-(x-ax)*tz,along=(x:number,z:number)=>(x-ax)*tx+(z-az)*tz
  const free=(x:number,z:number)=>height(x,z)!==undefined&&!openings.some(o=>{
    const s=(x-o.x)*o.tx+(z-o.z)*o.tz,r=(z-o.z)*o.tx-(x-o.x)*o.tz
    return s>o.s[0]&&s<o.s[1]&&Math.abs(r)<o.r
  })
  let pieces=0
  for(const rim of rims)for(let i=1;i<rim.length;i++){
    const a=rim[i-1],b=rim[i],ra=right(a[0],a[2]),rb=right(b[0],b[2]),side=Math.sign(ra),length=Math.hypot(b[0]-a[0],b[2]-a[2])
    if(Math.min(ra*side,rb*side)<out||Math.abs(ra-rb)>.1*length)continue
    /** A point at a share of this side, and so far from the edge. A hair inside, where the paving surely has a height. */
    const at=(u:number,d:number):readonly [number,number]=>{
      const [x,,z]=lerp3(a,b,u),r=right(x,z),e=side*Math.min(Math.max(d,.02),r*side)
      return [x+e*tz,z-e*tx]
    }
    const lay=(u0:number,u1:number,d0:number,d1:number,look:number|Tiles)=>{
      const n=Math.max(1,Math.ceil((u1-u0)*length/CHECK)),k=Math.max(1,Math.ceil((d1-d0)/CHECK))
      let clear=0
      for(let p=0;p<=n;p++)for(let q=0;q<=k;q++)if(free(...at(u0+(u1-u0)*p/n,d0+(d1-d0)*q/k)))clear++
      if(clear===(n+1)*(k+1)){
        const corners=([[u0,d0],[u1,d0],[u1,d1],[u0,d1]] as const).map(([u,d]):Point=>{const [x,z]=at(u,d);return [x,(height(x,z)??0)+LIFT,z]})
        const [p,q,v,w]=corners
        if(typeof look==='number')m.quad(p,q,v,w,look)
        else sheets.quad(look,corners,corners.map(([x,,z])=>[along(x,z),right(x,z)]))
        return
      }
      if(!clear&&(u1-u0)*length<1)return
      const long=(u1-u0)*length>d1-d0
      if(Math.max((u1-u0)*length,d1-d0)<LEAST*2)return
      const u=(u0+u1)/2,d=(d0+d1)/2
      if(long){lay(u0,u,d0,d1,look);lay(u,u1,d0,d1,look)}else{lay(u0,u1,d0,d,look);lay(u0,u1,d,d1,look)}
    }
    const n=Math.max(1,Math.ceil(length/PIECE))
    for(const [near,far,look] of rows){
      const end=Math.min(far,Math.max(ra*side,rb*side))
      if(end>near)for(let j=0;j<n;j++){
        // Each piece checks the floor every 40 cm and subdivides beside a stair or a lift.
        if(++pieces%16===0)yield
        lay(j/n,(j+1)/n,near,end,look)
      }
    }
  }
}
