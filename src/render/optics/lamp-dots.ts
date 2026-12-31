import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {attribute,cameraProjectionMatrix,cameraViewMatrix,exp,max,mix,positionGeometry,screenSize,smoothstep,varying,vec3,vec4} from 'three/tsl'
import {headGlare} from '../gpu/lamplight.js'
import {number} from '../gpu/nodes.js'
import {initialLevel} from '../levels.js'
import {mainsAt} from '../mains.js'
import type {Lamp} from './lamps.js'

/** Half the width of a lamp head, in metres, and of the smallest dot, in pixels. */
const SIZE=.22,LEAST=.8
/** The least brightness of a dot, in a picture this many pixels high. */
const FAINT=.45,HIGH=700
/** The heads of street lamps on tiles too far away for posts. A row of them marks a street from a bridge. */
export function createLampDots(most:number,haze:Node<'float'>,tint:readonly [r:number,g:number,b:number]=[1,1,1]){
  const g=new T.InstancedBufferGeometry(),at=new T.InstancedBufferAttribute(new Float32Array(most*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('lampHead',at)
  const inks=new T.InstancedBufferAttribute(new Float32Array(most*3),3).setUsage(T.DynamicDrawUsage)
  if(initialLevel.detail===2)g.setAttribute('lampInk',inks)
  g.instanceCount=0
  const night=number(),material=new NodeMaterial()
  const head=attribute<'vec4'>('lampHead','vec4'),clip=cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(head.xyz,1))).toVar() as unknown as Node<'vec4'>
  // Half the height of the picture is 1, at any distance.
  const real=cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(SIZE).div(max(clip.w,.1)),drawn=max(real,screenSize.y.reciprocal().mul(LEAST*2))
  const half=drawn.mul(clip.w),share=varying(real.div(drawn)),far=varying(mix(1,.4,smoothstep(500,2500,clip.w)))
  // The same haze as over the city. In snow the farthest lamps are lost in it.
  const thick=clip.w.mul(haze),clear=varying(exp(thick.mul(thick).negate()))
  const burns=varying(mainsAt(head.xz))
  const plain=vec3(tint[0],.88*tint[1],.68*tint[2]),ink=initialLevel.detail===2?varying(attribute<'vec3'>('lampInk','vec3')):plain
  Object.assign(material,{lights:false,fog:false,transparent:true,depthWrite:false,
    // Adds light, and leaves the mark of leaves in alpha alone.
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    vertexNode:vec4(clip.xy.add(positionGeometry.xy.mul(half).mul(vec4(screenSize.y.div(screenSize.x),1,0,0).xy)),clip.zw),
    // A dot wider than the lamp is as much darker, but never too dark to see. Only a head at its true size
    // is a star on High. The mirror in water has fewer and larger pixels, so the same light is thinner there.
    fragmentNode:vec4(ink.mul(night).mul(burns).mul(clear).mul(max(share.mul(share).mul(headGlare),screenSize.y.div(HIGH).min(1).pow2().mul(far).mul(FAINT))),1)})
  const mesh=new T.Mesh(g,material)
  mesh.name='Distant lamps'
  mesh.frustumCulled=false
  let count=0
  return {mesh,night,
    begin(){count=0},
    add([x,y,z,,,r,g,b]:Lamp){
      if(count>=most)return
      if(initialLevel.detail===2)inks.setXYZ(count,r*tint[0]*1.05,g*tint[1]*.957,b*tint[2]*.773)
      at.setXYZ(count++,x,y,z)
    },
    end(){g.instanceCount=count;at.needsUpdate=inks.needsUpdate=true},
    dispose(){g.dispose();material.dispose()}}
}
