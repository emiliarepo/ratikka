import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,clamp,dot,exp,floor,float,fract,max,mix,normalize,positionGeometry,smoothstep,sqrt,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {STEAMING,steaming} from '../../../render/frost.js'
import {number} from '../../../render/gpu/nodes.js'
import {grit} from '../../../render/grit.js'
import {skyIn,tones,windowSun} from '../../../render/rainlight/shaders.js'

type V2=Node<'vec2'>
/** Metres to which the tallest columns stand, and metres that they rise in a second. */
const TALL=24,RISE=2.6
/** Smooth noise with cells of `metres`, turned against the column, or its cells would show as blocks. */
const puffy=(at:V2,metres:number,turn:number)=>{
  const c=Math.cos(turn)/metres,s=Math.sin(turn)/metres,p=vec2(at.x.mul(c).sub(at.y.mul(s)),at.x.mul(s).add(at.y.mul(c))).toVar()
  const cell=floor(p).toVar(),f=fract(p).toVar()
  return texture(grit,cell.add(f.mul(f).mul(f.mul(-2).add(3))).add(.5).div(256)).level(float(0))
}

/** Steam over the chimneys. On a still, freezing day it stands up straight from a few roofs, turns over as it cools, and dries up high above the street. */
export function createSteam(){
  const quad=new T.BufferGeometry(),time=number(),material=new NodeMaterial()
  quad.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3))
  quad.setIndex([0,1,2,2,1,3])
  const at=varyingProperty('vec2','steamAt'),own=varyingProperty('vec2','steamOwn'),side=varyingProperty('vec2','steamSide'),place=varyingProperty('vec3','steamPlace'),warm=varyingProperty('float','steamWarm')
  material.vertexNode=Fn(()=>{
    const flue=attribute<'vec4'>('flue','vec4'),to=cameraPosition.xz.sub(flue.xz).toVar(),across=normalize(vec2(to.y,to.x.negate()).add(1e-4)).toVar()
    const tall=fract(flue.w.mul(97)).mul(.45).add(.55).mul(TALL).toVar(),high=positionGeometry.y.mul(tall).toVar(),wide=high.mul(.17).add(1.1)
    at.assign(vec2(positionGeometry.x.mul(wide),high))
    own.assign(vec2(flue.w.mul(211),tall))
    side.assign(across)
    // Each has its own frost from which it steams, and comes in thin.
    warm.assign(smoothstep(0,.02,steaming.sub(flue.w)))
    place.assign(flue.xyz.add(vec3(across.x.mul(at.x),high,across.y.mul(at.x))))
    return cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(place,1)))
  })()
  material.fragmentNode=Fn(()=>{
    const {x,y}=at,look=vec4(0).toVar()
    If(warm.greaterThan(.01),()=>{
      const rises=y.sub(time.mul(RISE)).toVar(),big=puffy(vec2(x.add(own.x),rises),2.7,.7).toVar(),curl=vec2(x.add(own.x),rises).add(big.gb.sub(.5).mul(1.9)).toVar()
      const mid=puffy(curl,1.15,2.1).toVar(),small=puffy(curl.add(mid.gb.sub(.5).mul(.7)),.46,1.2).toVar()
      // It leans to and fro a little with its height, as one long rope.
      const radius=y.mul(.1).add(.38).toVar(),middle=puffy(vec2(own.x.add(3.7),rises),9,0).r.sub(.5).mul(y).mul(.09),r=x.sub(middle).div(radius).toVar()
      const lumps=big.r.mul(.46).add(mid.r.mul(.34)).add(small.r.mul(.2)).toVar()
      // Lumpy at the edges, and one unbroken rope inside.
      const edge=r.mul(r).toVar(),body=smoothstep(.02,.8,float(1).sub(edge).mul(.8).add(lumps.sub(.5).mul(edge.mul(1.6).add(.7)))).toVar()
      const share=y.div(own.y).toVar(),dries=smoothstep(share.mul(1.1).sub(.42),share.mul(1.1).add(.12),lumps.mul(.8).add(.1))
      const thick=body.mul(dries).mul(smoothstep(0,.7,y)).mul(exp(share.mul(-1.5))).mul(smoothstep(1,.8,share)).mul(warm).mul(.86).toVar()
      thick.lessThan(.004).discard()
      // Round lumps of cloud: one side in the sun, the other in the blue of the sky, and all of it aglow before the sun.
      const nx=clamp(r.mul(.8).add(big.b.sub(.5).mul(.7)).add(mid.b.sub(.5).mul(.7)).add(small.b.sub(.5).mul(.4)),-1,1).toVar(),toEye=normalize(cameraPosition.sub(place)).toVar(),out=sqrt(max(float(1).sub(nx.mul(nx)),0))
      const sun=vec3(tones.sunDir),turned=vec3(side.x.mul(nx),small.a.sub(.5).mul(.5),side.y.mul(nx)).add(vec3(toEye.x,0,toEye.z).mul(out)),facing=clamp(dot(turned,sun).mul(.6).add(.4),0,1).toVar()
      const before=max(dot(toEye,sun).negate(),0).pow(8),low=smoothstep(.5,.05,sun.y),gold=mix(vec3(1,.95,.88),vec3(1,.74,.47),low)
      const colour=vec3(skyIn).mul(.85).add(.008).add(gold.mul(windowSun).mul(facing.mul(.85).add(before.mul(1.5).mul(thick.oneMinus().mul(.6).add(.4)))))
      // Drops as fine as these throw the light behind them on towards the eye. Until the sun outshines the sky they hide nothing of it.
      look.assign(vec4(colour.mul(thick),thick.mul(smoothstep(.5,1,windowSun))))
    })
    return look
  })()
  // Without `premultipliedAlpha`, which would multiply the colour by its share once more and leave the steam dark.
  Object.assign(material,{name:'Chimney steam',lights:false,fog:false,transparent:true,depthWrite:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const all=new Set<T.Mesh>()
  return {time,
    /** `flues` has x, y, z and a number of its own from 0 to 1 for each chimney. The lowest numbers steam first. */
    over(flues:readonly number[]){
      const warm:number[]=[]
      for(let i=0;i<flues.length;i+=4)if(flues[i+3]!<STEAMING)warm.push(...flues.slice(i,i+4))
      if(!warm.length)return
      const g=new T.InstancedBufferGeometry(),rows=new T.InstancedBufferAttribute(new Float32Array(warm),4)
      g.index=quad.index
      g.setAttribute('position',quad.getAttribute('position')!)
      g.setAttribute('flue',rows)
      g.instanceCount=warm.length/4
      const box=new T.Box3().setFromArray(warm.filter((_,i)=>i%4<3))
      box.min.addScalar(-8);box.max.addScalar(8);box.max.y+=TALL
      g.boundingBox=box
      g.boundingSphere=box.getBoundingSphere(new T.Sphere())
      const mesh=new T.Mesh(g,material)
      mesh.name='Chimney steam'
      mesh.renderOrder=19
      mesh.visible=steaming.value>0
      mesh.userData.dispose=()=>{
        all.delete(mesh)
        // Every chimney shares the quad. Disposing of it here would take it from the others too.
        g.deleteAttribute('position').setIndex(null)
        g.dispose()
      }
      all.add(mesh)
      return mesh
    },
    update(clock:number){
      time.value=clock%4096
      for(const mesh of all)mesh.visible=steaming.value>0
    },
    dispose(){quad.dispose();material.dispose()}}
}
