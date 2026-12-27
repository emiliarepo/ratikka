import type {Point} from './frame.js'

export type Projection=((p:Point)=>Point)&{inPlace?:(p:Point)=>Point}

// A caller owns its returned point. Mesh packing already owns a scratch
// triple and can transform it directly for each vertex.
export function projection(inPlace:(p:Point)=>Point):Projection{
  return Object.assign((p:Point)=>inPlace([p[0],p[1],p[2]]),{inPlace})
}

export function horizontalFrame(x0:number,z0:number,c:number,s:number){
  return projection(p=>{
    const x=p[0],z=p[2]
    p[0]=x0+x*c-z*s
    p[2]=z0+x*s+z*c
    return p
  })
}
