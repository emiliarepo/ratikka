import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {attribute,cameraPosition,cross,exp,float,max,mix,normalize,positionGeometry,smoothstep,varying,vec3} from 'three/tsl'
import {clear,u} from './look.js'

/** Start with its power, end with its power, then colour and half the width in metres. */
export const STRIDE=12
/** How far the glow reaches, in half widths. */
const REACH=6

export interface GlowOptions {
  /** Half the least width on the screen, in pixels. */
  least:number
  /** Shine through houses with this share of the light. */
  behind?:number
  /** Lie on the ground in place of facing the eye, and grow darker where narrower than a pixel. */
  flat?:boolean
  dynamic?:boolean
}

/** Rods of light with a soft edge. The brightest one counts where several meet, so neither the joints of a
 * line nor lines on the same street stand out, and no pass over the picture is needed. */
export class Glow {
  readonly group=new T.Group()
  readonly data:Float32Array<ArrayBuffer>
  private readonly buffer:T.InstancedInterleavedBuffer
  private readonly shape=new T.InstancedBufferGeometry()
  private readonly materials:MeshBasicNodeMaterial[]=[]
  constructor(rods:number|Float32Array<ArrayBuffer>,options:GlowOptions){
    this.data=typeof rods==='number'?new Float32Array(rods*STRIDE):rods
    const {shape}=this,buffer=this.buffer=new T.InstancedInterleavedBuffer(this.data,STRIDE)
    if(options.dynamic)buffer.setUsage(T.DynamicDrawUsage)
    shape.setAttribute('position',new T.BufferAttribute(new Float32Array([0,-1,0,1,-1,0,1,1,0,0,1,0]),3))
    shape.setIndex([0,1,2,0,2,3])
    shape.setAttribute('head',new T.InterleavedBufferAttribute(buffer,4,0))
    shape.setAttribute('tail',new T.InterleavedBufferAttribute(buffer,4,4))
    shape.setAttribute('paint',new T.InterleavedBufferAttribute(buffer,4,8))
    shape.instanceCount=typeof rods==='number'?0:rods.length/STRIDE
    for(const share of options.behind?[1,options.behind]:[1]){
      const material=glowMaterial(options,share),mesh=new T.Mesh(shape,material)
      if(share<1)material.depthFunc=T.GreaterDepth
      mesh.frustumCulled=false
      mesh.renderOrder=share<1?6:7
      this.materials.push(material)
      this.group.add(mesh)
    }
  }
  /** Show the first `rods` of `data`. */
  show(rods:number){
    this.shape.instanceCount=rods
    this.buffer.clearUpdateRanges()
    this.buffer.addUpdateRange(0,rods*STRIDE)
    this.buffer.needsUpdate=true
  }
  dispose(){
    this.shape.dispose()
    for(const material of this.materials)material.dispose()
  }
}

function glowMaterial({least,flat}:GlowOptions,share:number){
  const from=attribute<'vec4'>('head','vec4'),to=attribute<'vec4'>('tail','vec4'),paint=attribute<'vec4'>('paint','vec4')
  const end=positionGeometry.x,side=positionGeometry.y
  const rod=to.xyz.sub(from.xyz),length=rod.length(),along=rod.div(max(length,.001))
  const here=mix(from.xyz,to.xyz,end),eye=cameraPosition.sub(here)
  const width=max(paint.w,eye.length().mul(u.pixel).mul(least))
  const across=flat?normalize(vec3(along.z.negate(),0,along.x)):normalize(cross(along,eye))
  const reach=width.mul(REACH)
  // Along the rod, across it, and the size of both, so that the two ends can differ in width.
  const s=varying(mix(reach.negate(),length.add(reach),end)),t=varying(side.mul(reach)),w=varying(width),l=varying(length)
  const past=max(max(s.negate(),s.sub(l)),0),d=past.mul(past).add(t.mul(t)).sqrt().div(w)
  const colour=varying(paint.xyz),power=mix(varying(from.w),varying(to.w),s.div(l.max(.001)).clamp(0,1)).mul(flat?varying(paint.w.div(width)):float(1))
  const edge=float(1).sub(smoothstep(.65,1.1,d))
  const halo=exp(d.mul(-.95)).mul(float(1).sub(smoothstep(REACH*.6,REACH,d))).mul(.42)
  const light=colour.mul(power).mul(edge.add(halo)),white=power.sub(1).max(0).mul(edge.mul(.5).add(halo.mul(.12)))
  const material=new MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor})
  material.positionNode=here.add(along.mul(mix(reach.negate(),reach,end))).add(across.mul(side.mul(reach)))
  // Light past the full scale of the screen bends towards white.
  material.colorNode=(float(1).sub(exp(light.add(white).negate().mul(1.6))) as unknown as Node<'vec3'>).mul(clear()).mul(share)
  return material
}
