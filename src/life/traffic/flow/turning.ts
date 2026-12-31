import {DynamicDrawUsage,InstancedBufferAttribute,InstancedBufferGeometry,Mesh,Vector3,type BufferGeometry,type InstancedMesh,type Object3D} from 'three'
import {NodeMaterial} from 'three/webgpu'
import {Fn,attribute,dot,positionGeometry,vec3,vec4} from 'three/tsl'
import {moving} from '../../../render/gpu/nodes.js'
import {itsWay,movesItself,strode} from '../../../render/optics/limbs.js'

/** So many wheels at most are drawn once more for the way of their spokes. */
const WHEELS=12
/** A little more than the radius of a wheel, in metres. */
const RADIUS=.55
interface Wheel {key:number;mesh:InstancedMesh;own:number}
const rows=['x','y','z'] as const

/** Ultra builds each picture from those before, and the body of a car does not tell how its wheels turn. */
export function turningWheels(group:Object3D){
  const wheels:Wheel[]=[],twins=new Map<BufferGeometry,Mesh<InstancedBufferGeometry,NodeMaterial>>(),at=new Vector3()
  let before=new Map<number,Float32Array>()
  const put=(name:string)=>{
    const [x,y,z]=rows.map(row=>dot(attribute<'vec4'>(name+row,'vec4'),vec4(positionGeometry,1)))
    return vec3(x,y,z)
  }
  const material=moving(Object.assign(new NodeMaterial(),{name:'Turning wheels',fog:false,lights:false}))
  material.positionNode=Fn(()=>strode(put('now').toVar(),put('was').toVar()))()
  material.fragmentNode=itsWay()
  function twinOf(shape:BufferGeometry){
    let twin=twins.get(shape)
    if(!twin){
      const own=new InstancedBufferGeometry().setIndex(shape.index)
      own.setAttribute('position',shape.attributes.position)
      for(const name of ['now','was'])for(const row of rows)own.setAttribute(name+row,new InstancedBufferAttribute(new Float32Array(WHEELS*4),4).setUsage(DynamicDrawUsage))
      twins.set(shape,twin=new Mesh(own,material))
      twin.frustumCulled=twin.matrixAutoUpdate=twin.matrixWorldAutoUpdate=false
      shape.addEventListener('dispose',()=>{own.dispose();twins.delete(shape)})
    }
    return twin
  }
  const held=({mesh,own}:Wheel)=>(mesh.instanceMatrix.array as Float32Array).subarray(own*16,own*16+16)
  const leave=movesItself({from:group,
    ready(eye){
      const found:{wheel:Wheel;points:number;now:Float32Array;was:Float32Array}[]=[]
      for(const wheel of wheels){
        const was=before.get(wheel.key)
        if(!was)continue
        const now=held(wheel),points=eye.points(at.set(now[12],now[13],now[14]),RADIUS,RADIUS)
        if(!points)continue
        let turned=0
        for(let i=0;i<11;i++)turned=Math.max(turned,Math.abs(now[i]-was[i]))
        if(turned*points>1)found.push({wheel,points,now,was})
      }
      const shown=new Set<Mesh<InstancedBufferGeometry,NodeMaterial>>()
      for(const {wheel:{mesh},now,was} of found.sort((a,b)=>b.points-a.points).slice(0,WHEELS)){
        const twin=twinOf(mesh.geometry),{geometry}=twin
        if(!shown.has(twin)){
          shown.add(twin)
          geometry.instanceCount=0
          twin.matrixWorld.copy(group.matrixWorld)
        }
        const i=geometry.instanceCount++
        for(const [name,m] of [['now',now],['was',was]] as const)rows.forEach((row,k)=>{
          const list=geometry.attributes[name+row] as InstancedBufferAttribute
          list.setXYZW(i,m[k],m[4+k],m[8+k],m[12+k])
          list.needsUpdate=true
        })
      }
      return [...shown]
    },
    passed(){before=new Map(wheels.map(wheel=>[wheel.key,held(wheel).slice()]))}
  })
  return {
    /** Where a wheel stands is read when the picture is drawn, for it moves on until then. */
    note(key:number,mesh:InstancedMesh,own:number){wheels.push({key,mesh,own})},
    reset(){wheels.length=0},
    dispose(){
      leave()
      material.dispose()
    }
  }
}
