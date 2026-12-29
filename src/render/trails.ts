import * as T from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {attribute,cameraPosition,cross,exp,float,int,ivec2,max,mix,normalize,positionGeometry,sin,cos,smoothstep,texture,varying,vec3,vec4} from 'three/tsl'
import {number} from './gpu/nodes.js'
import type {Exposure} from '../core/exposure.js'
import type {SkyUniforms} from './weather.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
const ROW=256
/** How far the glow of a streak reaches, in half widths. */
const REACH=5

/** The streaks that vehicles leave on their tracks, for a camera with an open shutter. */
export function createTrails(exposure:Exposure,u:Pick<SkyUniforms,'night'|'sunBright'|'sunlight'|'skyMid'|'haze'>){
  const rows=Math.ceil(exposure.count/ROW),spots=new Float32Array(4*ROW*rows),light=new Float32Array(2*ROW*rows)
  spots.set(exposure.spots.subarray(0,4*exposure.count))
  const nearest=(map:T.DataTexture)=>{map.minFilter=map.magFilter=T.NearestFilter;map.needsUpdate=true;return map}
  const places=nearest(new T.DataTexture(spots,ROW,rows,T.RGBAFormat,T.FloatType)),lights=nearest(new T.DataTexture(light,ROW,rows,T.RGFormat,T.FloatType))
  const g=new T.InstancedBufferGeometry(),n=exposure.kinds.length,link=new Float32Array(3*n)
  for(let i=0;i<n;i++)link.set([exposure.links[2*i],exposure.links[2*i+1],exposure.kinds[i]],3*i)
  g.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,1,-1,0,1,1,0,0,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  g.setAttribute('link',new T.InstancedBufferAttribute(link,3))
  g.instanceCount=n
  /** How much brighter the lamps are than what the open shutter leaves of them, and how strong the whole is. */
  const gain=number(26),power=number(1),pixel=number(.001),least=number(.8)
  const ends=attribute<'vec3'>('link','vec3')
  const at=(map:T.Texture,i:F)=>{const k=int(i.add(.5));return texture(map).load(ivec2(k.mod(int(ROW)),k.div(int(ROW)))) as unknown as V4}
  const a=at(places,ends.x).toVar(),b=at(places,ends.y).toVar(),end=positionGeometry.x,side=positionGeometry.y
  const place=mix(a,b,end).toVar(),eye=cameraPosition.sub(place.xyz).toVar(),away=eye.length().toVar()
  const bearing=mix(a.w,b.w,end) as unknown as F
  // The bearing of the nearer end, since a mean of two angles can point backwards.
  const own=mix(a.w,b.w,end.greaterThan(.5).select(float(1),float(0)))
  void bearing
  const along=vec3(sin(own),0,cos(own).negate()).toVar(),across=normalize(cross(along,eye)).toVar()
  const real=float(1.25),width=max(real,away.mul(pixel).mul(least)).toVar()
  const seen=mix(at(lights,ends.x).xy,at(lights,ends.y).xy,end)
  const t=varying(side.mul(REACH)),share=varying(real.div(width)),kept=varying(seen),kind=varying(ends.z)
  const facing=varying(along.dot(eye.div(away)) as unknown as F),thick=away.mul(u.haze),clear=varying(exp(thick.mul(thick).negate()))
  const material=new MeshBasicNodeMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,fog:false})
  Object.assign(material,{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  material.positionNode=place.xyz.add(vec3(0,1.7,0)).add(across.mul(side.mul(REACH).mul(width)))
  // Light fills the film quickly, so a place that is often lit is bright but never endless.
  const filled=(x:F)=>float(1).sub(exp(x.mul(gain).negate()))
  const streak=filled(kept.x),glow=filled(kept.y.mul(.8)),d=t.abs()
  const core=float(1).sub(smoothstep(.7,1.3,d)),halo=exp(d.mul(-1.15)).mul(float(1).sub(smoothstep(REACH*.6,REACH,d))).mul(.3)
  const tints=[vec3(1,.80,.50),vec3(.80,.95,.86),vec3(.86,.84,1),vec3(1,.62,.32)]
  const saloon=tints.reduce((c,tint,i)=>i?mix(c,tint,kind.sub(i).abs().lessThan(.5).select(float(1),float(0))) as unknown as typeof c:c,tints[0]) as unknown as V3
  const ahead=smoothstep(.05,.8,facing),behind=smoothstep(.05,.8,facing.negate())
  const lamps=saloon.mul(.75).add(vec3(1,.9,.72).mul(ahead).mul(1.5)).add(vec3(1,.07,.03).mul(behind).mul(1.3))
  const strength=streak.mul(1).add(glow.mul(.42))
  const lit=lamps.mul(strength).mul(core.add(halo)).mul(u.night.mul(2.6).add(.05)).mul(mix(float(1),share,.55))
  const body=saloon.mul(.5).add(.1).mul(u.sunlight.mul(u.sunBright).mul(.8).add(u.skyMid.mul(.5)))
  const cover=streak.mul(core).mul(.55).mul(share).mul(float(1).sub(u.night)).mul(power).mul(clear)
  material.colorNode=vec4(lit.mul(power).mul(clear).add(body.mul(cover)),cover) as unknown as Node<'vec4'>
  material.premultipliedAlpha=true
  const mesh=new T.Mesh(g,material)
  mesh.name='Trails'
  mesh.frustumCulled=false
  mesh.renderOrder=6000
  return {mesh,gain,power,least,
    /** Show what the shutter has kept. */
    show(camera:T.PerspectiveCamera,height:number){
      pixel.value=2*Math.tan(camera.fov*Math.PI/360)/Math.max(1,height)
      light.set(exposure.light)
      lights.needsUpdate=true
    },
    dispose(){g.dispose();material.dispose();places.dispose();lights.dispose()}}
}
export type Trails=ReturnType<typeof createTrails>
