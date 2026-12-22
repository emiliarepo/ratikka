// Stone facing on the compiled s163674 and s489760 walls. Reuse streetScene's opaque
// batch, including disposal and shadows. Both edges come from its solid.
import {localSurface, type Tile} from '../../ground/spatial.js'
import type {Batch, Point} from '../../../render/mesh.js'

const granite=[0x817871,0x776e6a,0x938b84,0x887f79,0x716964,0x847973,0x8c827d]
const steel=0x42494a

export function kaarlenkatu(tile:Tile,level:number,m:Batch){
  if(tile.key!=='1_-9'||level>1)return
  const wall=tile.walls?.find(([key,[r]])=>key.startsWith('kansi-')&&r.length===4&&
    Math.abs(r[0][0]-298.76)<.01&&r[0][1]===-1727&&Math.abs(r[1][0]-304.74)<.01&&r[1][1]===-1612)
  if(!wall)return
  const [[a,b,c,d]]=wall[1]
  const count=39
  const edge=Array.from({length:count+1},(_,i)=>{
    const t=i/count
    const x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1])
    const span=a[0]-d[0]+t*(b[0]-c[0]-a[0]+d[0])
    const y=localSurface(tile,x-span-.65,z).y
    return {x,y,z,span,drop:y-localSurface(tile,x+.6,z).y}
  })
  // Sample the upper footway once per post. Interpolate every course
  // between the same two posts so the return slopes have no open joints.
  function point(i:number,depth:number,dy:number):Point{
    const j=Math.floor(i),a=edge[j],b=edge[Math.min(count,j+1)],u=i-j
    return [a.x+u*(b.x-a.x)-depth*(a.span+u*(b.span-a.span)),
      a.y+u*(b.y-a.y)+dy,a.z+u*(b.z-a.z)]
  }
  // Alternate stretcher joints. Continue courses under the rising footway.
  const n=level===0?4:2
  const height=level===0?.52:1.04
  for(let l=0;l<count;l++){
    const r=l+1
    const drop=Math.max(edge[l].drop,edge[r].drop)+.45
    for(let j=0;j*height<drop;j++){
      const y=.04-height*j
      for(let i=0;i<n;i++){
        const a=l+i/n,b=l+(i+1)/n
        const joint=Math.floor((n*l+i+j%2)/2)
        const ink=granite[(joint*3+j*5+Math.floor(joint/4))%granite.length]
        m.quad(point(a,0,y-height),point(a,0,y),point(b,0,y),point(b,0,y-height),ink)
      }
    }
    m.quad(point(l,1,.04),point(r,1,.04),point(r,0,.04),point(l,0,.04),0x9a9289)
    m.quad(point(l,1,-1),point(r,1,-1),point(r,1,.04),point(l,1,.04),0x776e68)
    m.beam(point(l,.06,.10),point(r,.06,.10),.41,.16,0xb5aba0)
    for(const dy of [.59,1.08])m.beam(point(l,.09,dy),point(r,.09,dy),.047,.048,steel)
    m.beam(point(l,.09,.16),point(l,.09,1.09),.056,.056,steel)
  }
  m.beam(point(count,.09,.16),point(count,.09,1.09),.056,.056,steel)
  for(const t of [0,1]){
    const u=1-t
    m.quad(point(count*t,t,-4.8),point(count*t,u,-4.8),point(count*t,u,.04),point(count*t,t,.04),0x817872)
  }
}
