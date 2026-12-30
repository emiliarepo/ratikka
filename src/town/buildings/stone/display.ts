import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {Fn,abs,bool,cameraPosition,clamp,dot,float,fract,fwidth,instanceColor,length,max,normalWorldGeometry,normalize,positionLocal,positionWorld,referenceAttribute,
  select,sqrt,uv,varying,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {streetRoom} from '../shopfronts/room.js'
import {houseView} from '../../../render/rainlight/fronts.js'
import {skyAt,tones} from '../../../render/rainlight/shaders.js'
import {beyond,rebuilt,withBeyond} from '../../../render/gpu/beyond.js'
import {steady} from '../../../render/gpu/nodes.js'
import {keepTint} from '../../../render/gpu/varyings.js'
import type {SkyUniforms} from '../../../render/weather.js'
import {SHOP,facing,lampShare,lean,thrown,twoPanes} from '../glass.js'

// Unlabelled display cases behind the bronze frames. The room is sampled
// behind the glass and the sky is sampled in front, so the two slip in
// opposite directions during a pass. No baked light or external textures.
export interface DisplayCase {
  x:number;y:number;z:number;nx:number;nz:number;w:number;h:number;arch:number;id:number;house:number
}

export function displays(sky?:SkyUniforms){
  const plane=new T.PlaneGeometry()
  const mat=steady(new MeshBasicNodeMaterial())
  const ray=varyingProperty('vec3','displayRay'),code=varyingProperty('vec3','displayCode'),pane=varying(uv())
  mat.positionNode=Fn(builder=>{
    const matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>
    const column=(x:number,y:number,z:number)=>matrix.mul(vec4(x,y,z,0)).xyz
    const v=cameraPosition.sub(positionLocal).toVar()
    ray.assign(vec3(dot(v,normalize(column(1,0,0))),v.y,dot(v,column(0,0,1))))
    // The colour holds the arch and two codes. Three would tint the pane with it.
    code.assign(instanceColor)
    keepTint(builder)
    return positionLocal
  })()
  const one=float(1),radius=abs(pane.x.mul(2).sub(1))
  mat.maskNode=pane.y.lessThanEqual(one.sub(code.x.mul(one.sub(sqrt(max(0,one.sub(radius.mul(radius))))))))
  mat.colorNode=Fn(()=>{
    const dir=clamp(ray.xy.div(max(.4,ray.z)),vec2(-2),vec2(2)).toVar()
    const size=fwidth(pane).toVar(),n=normalWorldGeometry,v=cameraPosition.sub(positionWorld).normalize().toVar()
    const room=streetRoom(pane,dir,code.y,code.z,bool(true),max(size.x,size.y)),gloss=twoPanes(facing(v,n)).toVar()
    const by=lean({at:pane.mul(2).sub(1),own:vec3(code.y,fract(code.z.mul(.38)),fract(code.y.add(code.z.mul(.62)))),old:float(1),metres:pane.mul(2.4)})
    // These arches appear in the shop reflection pass itself. Read the
    // street grid directly so the pass never samples its own target.
    const away=thrown(v,n,by).toVar(),street=houseView(positionWorld,away,skyAt(tones,away),tones.sunDir)
    // This material takes no light, so the light of the shaded street comes from the sky.
    const lit=sky?room.day.mul(sky.skyMid).mul(2).add(room.lamps.mul(lampShare(sky,SHOP))):room.day
    const inside=lit.mul(one.sub(gloss)),image=street.mul(gloss)
    // A window is about 1.6 m wide, and the houses it mirrors stand across the street.
    if(rebuilt)beyond.assign(select(image.g.greaterThan(inside.g),15,room.deep.mul(1.6).mul(length(vec3(dir,1)))))
    return inside.add(image)
  })()
  if(rebuilt)mat.outputNode=withBeyond
  function make(list:readonly DisplayCase[]){
    if(!list.length)return
    const m=new T.InstancedMesh(plane,mat,list.length)
    const matrix=new T.Matrix4(),code=new T.Color()
    list.forEach(({x,y,z,nx,nz,w,h,arch,id,house},i)=>{
      m.setMatrixAt(i,matrix.set(nz*w,0,nx,x,0,h,0,y,-nx*w,0,nz,z,0,0,0,1))
      m.setColorAt(i,code.setRGB(arch,(house%97)/97,id%12))
    })
    return m
  }
  return {make,dispose(){plane.dispose();mat.dispose()}}
}
