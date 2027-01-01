import {BufferGeometry,DynamicDrawUsage,Float32BufferAttribute,InstancedBufferAttribute,InstancedMesh,Matrix4,Vector3,type Quaternion} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {paintsShade} from '../render/gpu/marks.js'
import {abs,attribute,positionGeometry,smoothstep,varying} from 'three/tsl'

/** How far the shade reaches out from under a body, in metres. */
const SOFT=.65
type Body=Readonly<{position:Vector3;quaternion:Quaternion}>
const size=attribute<'vec4'>('size','vec4')
// Metres from the middle of the patch, half its size, and at which ends the vehicle ends.
const at=varying(positionGeometry.xz.mul(size.xy)),beyond=varying(size)
const edge=smoothstep(-.35,SOFT,abs(at.x).sub(beyond.x.sub(SOFT))).oneMinus()
// Between two bodies of one vehicle the shade goes on.
const front=smoothstep(-.35,SOFT,at.y.negate().sub(beyond.y.sub(SOFT))).mul(beyond.z).oneMinus()
const rear=smoothstep(-.35,SOFT,at.y.sub(beyond.y.sub(SOFT))).mul(beyond.w).oneMinus()

/** No sky reaches the street below a long vehicle. One soft dark patch lies under each of its bodies and tilts with it, all of them in one draw. */
export class Undershade {
  readonly mesh:InstancedMesh<BufferGeometry,MeshBasicNodeMaterial>
  private readonly sizes:InstancedBufferAttribute
  private readonly matrix=new Matrix4()
  private readonly lift=new Vector3()
  private readonly scale=new Vector3()
  constructor(private readonly most=96){
    const plane=new BufferGeometry(),material=paintsShade(new MeshBasicNodeMaterial({color:0x0b0e15,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
    plane.setAttribute('position',new Float32BufferAttribute([-1,0,-1,-1,0,1,1,0,-1,1,0,1],3))
    plane.setIndex([0,1,2,2,1,3])
    this.sizes=new InstancedBufferAttribute(new Float32Array(most*4),4).setUsage(DynamicDrawUsage)
    plane.setAttribute('size',this.sizes)
    material.opacityNode=edge.mul(edge).mul(front).mul(rear).mul(.9)
    this.mesh=new InstancedMesh(plane,material,most)
    this.mesh.name='Shade under trams'
    this.mesh.frustumCulled=false
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.reset()
  }
  reset(){this.mesh.count=0;this.mesh.visible=false}
  /** `first` and `last` say at which ends the vehicle ends too. `lift` is how high over the rails the ground is. */
  add({position,quaternion}:Body,length:number,halfWidth:number,first:boolean,last:boolean,lift=.03){
    const n=this.mesh.count
    if(n>=this.most)return
    this.lift.copy(position).y+=lift
    this.mesh.setMatrixAt(n,this.matrix.compose(this.lift,quaternion,this.scale.set(halfWidth+SOFT,1,length/2+SOFT)))
    this.sizes.setXYZW(n,halfWidth+SOFT,length/2+SOFT,Number(first),Number(last))
    this.mesh.count=n+1
  }
  flush(){
    this.mesh.visible=this.mesh.count>0
    this.mesh.instanceMatrix.needsUpdate=this.sizes.needsUpdate=true
  }
  dispose(){
    this.mesh.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
