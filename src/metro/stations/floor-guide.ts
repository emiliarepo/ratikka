import type {Batch,Point} from './frame.js'

/** Left and right edges in metres from the path centre, looking along it, then the colour. */
export type GuideBand=readonly [left:number,right:number,color:number]

/** Raised floor guide. Mitred joints keep every band one width and closed at its turns. */
export function floorGuide(batch:Pick<Batch,'quad'>,path:readonly Point[],bands:readonly GuideBand[],lift=.009){
  const nodes=path.filter((p,i)=>!i||Math.hypot(p[0]-path[i-1][0],p[2]-path[i-1][2])>.001)
  const last=nodes.length-1
  if(last<1)return
  const along=nodes.slice(1).map(([x,,z],i)=>{
    const u=x-nodes[i][0],v=z-nodes[i][2],length=Math.hypot(u,v)
    return [u/length,v/length] as const
  })
  const sections=nodes.map((_,i)=>{
    const [a,b]=along[Math.max(0,i-1)],[c,d]=along[Math.min(last-1,i)]
    // The two unit normals sum to the joint direction. A hairpin has none, so it stays square.
    const reach=1+a*c+b*d
    return reach<.1?[-b,a]:[-(b+d)/reach,(a+c)/reach]
  })
  const at=(i:number,offset:number):Point=>{
    const [x,y,z]=nodes[i],[u,v]=sections[i]
    return [x+u*offset,y+lift,z+v*offset]
  }
  for(let i=0;i<last;i++)for(const [l,r,color] of bands)
    batch.quad(at(i,l),at(i+1,l),at(i+1,r),at(i,r),color)
}

/** Parallel ribs of one width, centred on the path. */
export const guideRibs=(offsets:readonly number[],width:number,color:number):GuideBand[]=>
  offsets.map(at=>[at-width/2,at+width/2,color])
