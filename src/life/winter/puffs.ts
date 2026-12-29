import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,attribute,cameraProjectionMatrix,cameraViewMatrix,clamp,dot,exp,float,floor,fract,max,mix,normalize,positionGeometry,select,sin,
  smoothstep,sqrt,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {among,number} from '../../render/gpu/nodes.js'

/** Breath, falling sand, sand lying on the rail, snow thrown by a plough and sparks. */
export type Puff='breath'|'grain'|'trail'|'spray'|'dust'|'spark'|'steam'
const kinds:readonly Puff[]=['breath','grain','trail','spray','dust','spark','steam']

/** Up to `count` small things of a few `kinds` in one draw call. They fly by themselves in the shader, and the oldest one makes room.
 * `paint` gets the clock and the night, and reads the rows `born`, `motion` and `look` that `add` writes. */
export function particles<K extends string>(name:string,kinds:readonly K[],count:number,paint:(u:Record<'tm'|'night',ReturnType<typeof number>>)=>NodeMaterial){
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,-.5,.5,0,.5,.5,0],3))
  g.setIndex([0,1,2,2,1,3])
  const rows=['born','motion','look'].map(row=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
    g.setAttribute(row,a)
    return a
  })
  g.instanceCount=count
  const u={tm:number(),night:number()},material=paint(u)
  // The vertices live in world space in the shader. Give the phone's upload
  // queue a position near the effect instead of the centre of the city.
  const extent=g.boundingSphere=new T.Sphere(new T.Vector3(),1)
  const mesh=new T.Mesh(g,material)
  mesh.name=name
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=false
  mesh.renderOrder=20
  mesh.visible=false
  // Seconds of the day do not fit a float exactly, so count from the last quiet moment.
  let next=0,epoch=0,until=-Infinity,first=count,last=-1
  return {
    mesh,
    /** Start one puff at a clock time, which may lie a little ahead. */
    add(kind:K,clock:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,from:number,to:number,alpha:number){
      if(clock>until||clock<epoch)epoch=clock-1
      extent.center.set(x,y,z)
      rows[0].setXYZW(next,x,y,z,clock-epoch)
      rows[1].setXYZW(next,vx,vy,vz,life)
      rows[2].setXYZW(next,from,to,kinds.indexOf(kind),alpha)
      first=Math.min(first,next);last=Math.max(last,next)
      next=(next+1)%count
      until=Math.max(until,clock+life)
    },
    update(clock:number,night:number){
      mesh.visible=clock<until&&clock>=epoch
      if(!mesh.visible)return
      u.tm.value=clock-epoch
      u.night.value=night
      if(last>=0)for(const a of rows){
        a.clearUpdateRanges()
        a.addUpdateRange(first*4,(last-first+1)*4)
        a.needsUpdate=true
      }
      first=count;last=-1
    },
    clear(){
      until=-Infinity
      mesh.visible=false
      ;(rows[1].array as Float32Array).fill(0)
      first=0;last=count-1
    },
    dispose(){g.dispose();material.dispose();mesh.removeFromParent()},
  }
}

/** Everything small that drifts, falls or fades in winter. */
export const createPuffs=()=>particles('Hengitys ja hiekka',kinds,640,u=>{
  const one=float(1)
  const at=varyingProperty('vec2','puffAt'),own=varyingProperty('vec2','puffOwn')
  const alpha=varyingProperty('float','puffAlpha'),kind=varyingProperty('float','puffKind')
  const material=new NodeMaterial()
  Object.assign(material,{name:'Puffs',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true})
  material.vertexNode=Fn(()=>{
    const born=attribute<'vec4'>('born','vec4'),motion=attribute<'vec4'>('motion','vec4'),look=attribute<'vec4'>('look','vec4')
    const corner=positionGeometry,age=u.tm.sub(born.w).toVar(),life=motion.w,f=clamp(age.div(max(life,.0001)),0,1).toVar()
    const lies=look.z.equal(2),falls=among(look.z,1,3,5),place=vec4(2,2,2,1).toVar()
    own.assign(born.xz.mul(3).add(born.w))
    kind.assign(look.z)
    at.assign(corner.xy.mul(2))
    alpha.assign(look.w.mul(select(lies,one.sub(smoothstep(.7,1,f)),smoothstep(0,.08,f).mul(one.sub(f)).mul(one.sub(f.mul(.4))))))
    If(age.greaterThanEqual(0).and(age.lessThan(life)),()=>{
      // Air stops a puff within half a metre. Sand and snow just fall.
      const p=born.xyz.add(motion.xyz.mul(select(falls,age,one.sub(exp(age.mul(-2.2))).div(2.2)))).toVar()
      p.y.subAssign(select(falls,age.mul(age).mul(4.9),float(0)))
      const size=mix(look.x,look.y,sqrt(f)).toVar(),view=vec4(0).toVar()
      If(lies,()=>{
        const d=normalize(motion.xz).toVar()
        p.xz.addAssign(d.mul(corner.x).mul(size).mul(3.4).add(vec2(d.y.negate(),d.x).mul(corner.y).mul(size)))
        view.assign(cameraViewMatrix.mul(vec4(p,1)))
      }).Else(()=>{
        view.assign(cameraViewMatrix.mul(vec4(p,1)))
        view.xy.addAssign(corner.xy.mul(size))
      })
      place.assign(cameraProjectionMatrix.mul(view))
    })
    return place
  })()
  const hash=(p:Node<'vec2'>)=>fract(sin(dot(p,vec2(41.3,289.1))).mul(4758.5))
  const wisp=Fn(([p]:[Node<'vec2'>])=>{
    const i=floor(p).toVar(),s=p.sub(i).toVar(),f=s.mul(s).mul(float(3).sub(s.mul(2))).toVar()
    return mix(mix(hash(i),hash(i.add(vec2(1,0))),f.x),mix(hash(i.add(vec2(0,1))),hash(i.add(vec2(1,1))),f.x),f.y)
  }) as unknown as (p:Node<'vec2'>)=>Node<'float'>
  material.fragmentNode=Fn(()=>{
    const r=dot(at,at).toVar(),look=vec4(0).toVar()
    // Torn edges keep a puff from reading as a ball.
    If(kind.greaterThan(5.5).or(kind.lessThan(.5)).or(kind.greaterThan(2.5).and(kind.lessThan(4.5))),()=>{
      r.addAssign(wisp(at.mul(1.7).add(own)).sub(.35).mul(.9).add(wisp(at.mul(4.3).add(own.yx)).sub(.5).mul(.4)))
    })
    r.greaterThan(1).discard()
    If(kind.greaterThan(5.5),()=>{
      const soft=one.sub(max(r,0))
      const door=alpha.mul(.74).add(.26)
      look.assign(vec4(mix(vec3(.94,.94,.96),vec3(1,.91,.76),door),alpha.mul(soft).mul(soft)))
    }).ElseIf(kind.greaterThan(4.5),()=>{
      look.assign(vec4(mix(vec3(1,.86,.5),vec3(1,.36,.05),one.sub(alpha)),smoothstep(0,.3,alpha)))
    }).Else(()=>{
      const sandy=kind.greaterThan(.5).and(kind.lessThan(2.5)).or(kind.greaterThan(3.5)),soft=one.sub(max(r,0)).toVar()
      look.assign(vec4(select(sandy,vec3(.52,.38,.21),vec3(.80,.85,.91)).mul(mix(1,.34,u.night)),
        alpha.mul(select(kind.greaterThan(.5).and(kind.lessThan(1.5)),one,soft.mul(soft)))))
    })
    return look
  })()
  return material
})
export type Puffs=ReturnType<typeof createPuffs>
