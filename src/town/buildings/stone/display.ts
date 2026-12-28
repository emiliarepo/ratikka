import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {Fn,abs,bool,cameraPosition,clamp,dot,float,fwidth,instanceColor,max,normalWorldGeometry,normalize,positionLocal,positionWorld,pow,referenceAttribute,
  reflect,sqrt,uv,varying,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {streetRoom} from '../shopfronts/room.js'
import {houseView} from '../../../render/rainlight/fronts.js'
import {skyAt,tones} from '../../../render/rainlight/shaders.js'
import {limitedMemory} from '../../../render/levels.js'
import {number,steady} from '../../../render/gpu/nodes.js'

// Unlabelled display cases behind the bronze frames. The room is sampled
// behind the glass and the sky is sampled in front, so the two slip in
// opposite directions during a pass. No baked light or external textures.
export interface DisplayCase {
  x:number;y:number;z:number;nx:number;nz:number;w:number;h:number;arch:number;id:number;house:number
}

export function displays(){
  const plane=new T.PlaneGeometry()
  const night=number(),mat=steady(new MeshBasicNodeMaterial())
  const ray=varyingProperty('vec3','displayRay'),code=varyingProperty('vec3','displayCode'),pane=varying(uv())
  mat.positionNode=Fn(()=>{
    const matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>
    const column=(x:number,y:number,z:number)=>matrix.mul(vec4(x,y,z,0)).xyz
    const v=cameraPosition.sub(positionLocal).toVar()
    ray.assign(vec3(dot(v,normalize(column(1,0,0))),v.y,dot(v,column(0,0,1))))
    // The colour holds the arch and two codes. Three would tint the pane with it.
    code.assign(instanceColor)
    instanceColor.assign(vec3(1))
    return positionLocal
  })()
  const one=float(1),radius=abs(pane.x.mul(2).sub(1))
  mat.maskNode=pane.y.lessThanEqual(one.sub(code.x.mul(one.sub(sqrt(max(0,one.sub(radius.mul(radius))))))))
  mat.colorNode=Fn(()=>{
    const dir=clamp(ray.xy.div(max(.4,ray.z)),vec2(-2),vec2(2)).toVar()
    const size=fwidth(pane).toVar()
    const room=streetRoom(pane,dir,code.y,code.z,bool(true),night,max(size.x,size.y))
    const n=normalWorldGeometry,reflected=reflect(positionWorld.sub(cameraPosition).normalize(),n)
    const edge=pow(one.sub(clamp(normalize(ray).z,0,1)),2)
    // Phones use a dimmer sky to keep the room visible. Elsewhere read the
    // street grid directly so the pass never samples its own target.
    const sky=skyAt(tones,reflected)
    const street=limitedMemory?sky:houseView(positionWorld,reflected,sky,tones.sunDir)
    return room.add(street.mul(edge.mul(.55).add(limitedMemory?.08:.16)))
  })()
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
  return {make,update(ctx:{night?:number}){night.value=ctx.night??0},dispose(){plane.dispose();mat.dispose()}}
}
