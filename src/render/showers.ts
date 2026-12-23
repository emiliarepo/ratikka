import * as T from 'three'
import {NodeMaterial} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,cos,float,length,max,min,mix,mod,positionGeometry,sin,smoothstep,
  varying,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {number} from './gpu/nodes.js'
import type {Sky,SkyTime} from './weather.js'
import {falling} from './wetness.js'

// Tile a seeded 30 metre cube about the observer. World-space drift avoids
// gluing the drops to the windscreen. The opaque depth buffer hides indoor rain.
export function showers(scene:T.Scene,sky?:Sky){
  let state=1292
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  const steps=2800, data=new Float32Array(steps*4)
  for(let i=0;i<steps;i++)data.set([rand()*30,rand()*30,rand()*30,rand()],i*4)
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,-.5,1,0,.5,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('seed',new T.InstancedBufferAttribute(data,4))
  g.instanceCount=steps
  const tm=number(),flakes=number(),night=number(),roof=number(),high=sky?.u.high??number(),cover=sky?.u.cover??number()
  const seed=attribute<'vec4'>('seed','vec4'),one=float(1),corner=positionGeometry
  const shown=varyingProperty('float','rainShown'),across=varying(vec2(corner.x,corner.y.sub(.5)))
  const mat=new NodeMaterial()
  Object.assign(mat,{name:'Rain',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide})
  mat.vertexNode=Fn(()=>{
    const p=seed.xyz.add(vec3(1.43,mix(11.9,1.08,flakes).negate().mul(seed.w.mul(.26).add(.83)),-.64).mul(tm)).toVar()
    p.xz.addAssign(flakes.mul(.53).mul(vec2(sin(seed.y.add(tm.mul(.78))),cos(seed.z.add(tm)))))
    p.assign(mod(p.sub(cameraPosition).add(15),30).sub(15))
    const range=length(p).toVar(),alpha=smoothstep(mix(.17,2.1,roof),mix(1.3,3.8,roof),range).mul(one.sub(smoothstep(10,15,range))).mul(seed.w.mul(.6).add(.36)).toVar()
    const mv=cameraViewMatrix.mul(vec4(p.add(cameraPosition),1)).toVar()
    If(high.greaterThan(0).and(flakes.lessThan(.5)),()=>{
      // Project a short segment of the actual drop trajectory. Looking
      // sideways changes the wind slope, looking up shortens the streak.
      const trail=cameraViewMatrix.mul(vec4(vec3(-1.43,seed.w.mul(.26).add(.83).mul(11.9),.64).mul(.019),0)).xyz.toVar()
      const axis=trail.xy.sub(mv.xy.mul(trail.z).div(min(mv.z,-.25))).toVar(),extent=max(.0001,length(axis)).toVar()
      const width=seed.w.mul(.009).add(.007).mul(smoothstep(1,8,range).mul(.15).add(.85))
      mv.xy.addAssign(vec2(axis.y,axis.x.negate()).div(extent).mul(width).mul(corner.x).add(axis.mul(min(1,range.mul(.064).div(extent))).mul(corner.y)))
      alpha.mulAssign(smoothstep(.04,.21,extent).mul(.30).add(.70))
    }).Else(()=>{
      mv.xy.addAssign(vec2(corner.x.mul(mix(.016,.043,flakes)),corner.y.mul(mix(.278,.044,flakes))).mul(seed.w.mul(.76).add(.68)))
      mv.x.subAssign(corner.y.mul(one.sub(flakes)).mul(.044))
    })
    shown.assign(alpha.mul(one.sub(high.mul(smoothstep(.01,.92,cover)))))
    return cameraProjectionMatrix.mul(mv)
  })()
  mat.fragmentNode=Fn(()=>{
    const v=shown.mul(one.sub(smoothstep(.15,.55,length(across)))).mul(mix(.50,.92,flakes)).toVar()
    const tint=mix(vec3(.81,.88,.95),vec3(.46,.61,.8),night).toVar()
    If(high.greaterThan(0).and(flakes.lessThan(.5)),()=>{
      tint.assign(mix(vec3(.74,.82,.92),vec3(.21,.30,.42),night))
      v.mulAssign(float(1.24).sub(across.y.mul(.48)))
    })
    return vec4(tint,v)
  })()
  const rain=new T.Mesh(g,mat)
  rain.name='Sade'
  rain.renderOrder=9000
  rain.frustumCulled=false
  scene.add(rain)
  return function update(ctx:Pick<SkyTime,'time'|'weather'|'turning'>&{night:number},eye:{view:string}){
    const amount=falling(ctx)
    rain.visible=amount>0
    if(!rain.visible)return
    g.instanceCount=Math.ceil(steps*amount)
    tm.value=ctx.time
    night.value=ctx.night
    flakes.value=ctx.weather==='snow'?1:0
    roof.value=['cab','saloon','aisle'].includes(eye.view)?1:0
  }
}
