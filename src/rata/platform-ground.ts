import type {Point} from '../view/mesh.js'
import {ShapeUtils,Vector2} from 'three'
import type {Tile} from '../core/spatial.js'
import type {Work} from './ground-cuts.js'

/** Three corners of a platform top. */
export type Top=readonly [Point,Point,Point]

const SIZE=192,ROW=SIZE+1
// Turf this far under the paving cannot reach through it.
const DEEP=.3
// Paving next to a platform only has to stay out of its surface.
const FLUSH=.02
// The first ground identities are the ones that grow grass.
const GRASS=3

export function platformTops({points,faces}:{points:readonly Point[],faces?:readonly (readonly number[])[]}):Top[]{
  const rim=points.slice(0,-1)
  return (faces??ShapeUtils.triangulateShape(rim.map(([x,,z])=>new Vector2(x,z)),[]))
    .map(([a,b,c]):Top=>[rim[a],rim[b],rim[c]])
}

export type GroundTile=Pick<Tile,'x'|'z'|'h'|'ground'|'factor'|'dim'>
export interface Platform {x0:number,x1:number,z0:number,z1:number,tops:Top[]}
export function openPlatform(island:Parameters<typeof platformTops>[0]):Platform{
  const xs=island.points.map(p=>p[0]),zs=island.points.map(p=>p[2])
  return {x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs),tops:platformTops(island)}
}

/** Keep the ground, and every ground cell that touches a platform, below the platforms. */
export function* sinkGround(tile:GroundTile,platforms:readonly Platform[]):Work<void>{
  // Two more rows on every side, so that tiles agree about their shared edge.
  const across=ROW+4,x0=tile.x-2,z0=tile.z-2
  const tops=platforms.filter(p=>p.x1>=x0&&p.x0<x0+across&&p.z1>=z0&&p.z0<z0+across).flatMap(p=>p.tops)
  if(!tops.length)return
  // Deck heights at the ground points under a platform, and at the corners of every cell it crosses.
  const under=new Float32Array(across*across).fill(Infinity),beside=under.slice()
  let rows=0
  for(const [a,b,c] of tops){
    const west=Math.min(a[0],b[0],c[0])-x0,east=Math.max(a[0],b[0],c[0])-x0
    const north=Math.max(0,Math.min(a[2],b[2],c[2])-z0),south=Math.min(across-1,Math.max(a[2],b[2],c[2])-z0)
    const det=(b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2])
    if(east<0||west>=across||north>south||Math.abs(det)<1e-6)continue
    // Rows a quarter of a metre apart, and both ends, reach every cell that matters.
    for(let row=Math.floor(north*4);row<=Math.ceil(south*4);row++){
      if(++rows%256===0)yield
      const j=Math.max(north,Math.min(south,row/4)),z=j+z0
      // A long diagonal platform crosses only a few metres of each row.
      let left=Infinity,right=-Infinity
      for(const [p,q] of [[a,b],[b,c],[c,a]] as const){
        if((z-p[2])*(z-q[2])>1e-9)continue
        const x=p[2]===q[2]?p[0]:p[0]+(q[0]-p[0])*(z-p[2])/(q[2]-p[2])
        left=Math.min(left,x-x0)
        right=Math.max(right,x-x0)
      }
      const dz=z-a[2],whole=Number.isInteger(j)
      for(let i=Math.max(0,Math.floor(left));i<=Math.min(across-1,Math.ceil(right));i++){
        const dx=Math.max(left,Math.min(right,i))+x0-a[0]
        const u=(dx*(c[2]-a[2])-dz*(c[0]-a[0]))/det,v=(dz*(b[0]-a[0])-dx*(b[2]-a[2]))/det
        const y=a[1]+u*(b[1]-a[1])+v*(c[1]-a[1])
        for(const k of whole?[j]:[Math.floor(j),Math.ceil(j)])beside[k*across+i]=Math.min(beside[k*across+i],y)
        if(whole&&i>=left&&i<=right)under[j*across+i]=Math.min(under[j*across+i],y)
      }
    }
  }
  const {h,ground,factor,dim}=tile
  for(let k=0;k<ROW;k++)for(let i=0;i<ROW;i++){
    if(!i&&k%32===0)yield
    const at=(k+2)*across+i+2
    let level=under[at],drop=DEEP
    if(level===Infinity){
      level=beside[at]
      if(level===Infinity)continue
      drop=FLUSH
      // The grid carries one more cell on every side, so that neighbouring tiles agree.
      for(const x of [i-.1,i+.1])for(const z of [k-.1,k+.1])
        if(ground[(1+Math.floor(z*factor))*dim+Math.floor(x*factor)+1]<=GRASS)drop=DEEP
    }
    // A warped deck can lie lower a step further in.
    for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)level=Math.min(level,beside[at+z*across+x])
    const y=h[k*ROW+i]/100
    if(y>level-drop)h[k*ROW+i]=Math.floor(100*(level-drop))
  }
}
