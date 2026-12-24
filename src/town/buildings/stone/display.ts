import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,abs,cameraPosition,clamp,dot,exp,float,floor,fract,instanceColor,length,max,mix,normalize,positionLocal,pow,referenceAttribute,
  smoothstep,sqrt,step,uv,varying,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {number,steady} from '../../../render/gpu/nodes.js'

// Unlabelled display cases behind the bronze frames. The room is sampled
// behind the glass and the sky is sampled in front, so the two slip in
// opposite directions during a pass. No baked light or external textures.
export interface DisplayCase {
  x:number;y:number;z:number;nx:number;nz:number;w:number;h:number;arch:number;id:number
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
    const dir=clamp(ray.xy.div(max(.4,ray.z)),vec2(-2),vec2(2)).toVar(),room=pane.sub(dir.mul(.31)).toVar()
    const u=fract(room.x.mul(.77).add(code.y)).toVar(),v=room.y
    const glow=smoothstep(.03,.46,v).mul(one.sub(smoothstep(.76,1,v)))
    const gold=mix(vec3(.26,.142,.074),vec3(.39,.283,.166),code.y).toVar()
    const c=vec3(.012,.009,.006).add(gold.mul(night.add(.31)).mul(glow).mul(one.sub(step(.945,u).mul(.61)))).toVar()
    If(code.z.greaterThan(.5),()=>{
      const top=floor(fract(floor(u.mul(16)).mul(.73).add(code.y)).mul(3)).mul(.055).add(.34)
      const shape=step(v,top).mul(step(.18,v)).mul(step(.12,fract(u.mul(16))))
      c.mulAssign(one.sub(shape.mul(.61)))
      If(abs(v.sub(.175)).lessThan(.016).or(abs(v.sub(.47)).lessThan(.012)),()=>{c.mulAssign(.22)})
    }).Else(()=>{
      c.mulAssign(one.sub(step(v,.32).mul(step(.07,u)).mul(step(u,.91)).mul(.63)))
    })
    const lamp=vec2(u.sub(.48),v.sub(.73)).toVar()
    c.addAssign(gold.mul(night.add(1.4)).mul(exp(dot(lamp,lamp).mul(-125))))
    If(length(lamp.mul(vec2(1,2))).lessThan(.054),()=>{c.addAssign(vec3(.88,.52,.22))})
    const edge=pow(one.sub(clamp(normalize(ray).z,0,1)),2),block=floor(dir.x.mul(4))
    const sky=smoothstep(.04,.10,dir.y.negate().sub(fract(block.mul(.71)).mul(.16)))
    c.addAssign(mix(vec3(.021,.055,.076),vec3(.21,.32,.41),sky).mul(edge.add(.39)).mul(one.sub(night.mul(.76))))
    return c
  })()
  function make(list:readonly DisplayCase[]){
    if(!list.length)return
    const m=new T.InstancedMesh(plane,mat,list.length)
    const matrix=new T.Matrix4(),code=new T.Color()
    list.forEach(({x,y,z,nx,nz,w,h,arch,id},i)=>{
      m.setMatrixAt(i,matrix.set(nz*w,0,nx,x,0,h,0,y,-nx*w,0,nz,z,0,0,0,1))
      m.setColorAt(i,code.setRGB(arch,(id%13)/13,id%2))
    })
    return m
  }
  return {make,update(ctx:{night?:number}){night.value=ctx.night??0},dispose(){plane.dispose();mat.dispose()}}
}
