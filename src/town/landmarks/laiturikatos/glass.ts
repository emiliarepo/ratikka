import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,abs,cameraPosition,clamp,dot,float,floor,fract,fwidth,max,min,mix,modelWorldMatrix,normalLocal,normalize,positionWorld,pow,reflect,smoothstep,
  uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {dress} from '../../../render/dress.js'
import {number,steady} from '../../../render/gpu/nodes.js'

type F=Node<'float'>
const one=float(1)
const grid=(x:F,w:number,pixel:F)=>{
  const dist=abs(fract(x.add(.5)).sub(.5)),wide=max(pixel,.0001).toVar()
  const coverage=clamp(float(w).sub(dist).div(wide).add(.5),0,1)
  return mix(min(coverage,float(2*w).div(wide)),2*w,smoothstep(.35,1,pixel))
}

// One skin, seen from either side. UVs count panes, even on the end screens.
// Integrate the narrow glazing bars over a pixel before they become subpixel.
export function glazing(dusk:ReturnType<typeof number>) {
  const mat=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,depthWrite:false})
  mat.forceSinglePass=true
  return steady(dress(mat,{colorNode:Fn(()=>{
    const tile=uv(),px=fwidth(tile).toVar()
    const rib=grid(tile.y.mul(.5),.014,px.y.mul(.5)).toVar(),frame=max(max(grid(tile.x,.019,px.x),grid(tile.y,.014,px.y)),rib).toVar()
    const n=normalize(varying(modelWorldMatrix.mul(vec4(normalLocal,0)).xyz)).toVar(),v=normalize(positionWorld.sub(cameraPosition)).toVar()
    const grazing=pow(one.sub(abs(dot(n,v)).min(1)),3).toVar(),gleam=smoothstep(.52,.98,abs(reflect(v,n).y)).toVar()
    const hash=fract(dot(floor(tile),vec2(.719,.381))),facet=hash.sub(.5).mul(one.sub(smoothstep(.15,.9,max(px.x,px.y)))).toVar()
    const day=mix(vec3(.085,.245,.31),vec3(.57,.81,.87),gleam).add(vec3(.18,.21,.23).mul(facet)).add(vec3(.14).mul(grazing))
    const blue=mix(day,vec3(.012,.036,.076).add(vec3(.062,.079,.102).mul(gleam)),dusk)
    const steel=mix(vec3(.054,.11,.14),vec3(.28,.39,.43),rib).mul(one.sub(dusk.mul(.72)))
    return vec4(mix(blue,steel,frame),mix(grazing.mul(.45).add(gleam.mul(.12)).add(facet.mul(.14)).add(.32),.97,frame))
  })()}))
}
