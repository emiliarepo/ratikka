import {BufferGeometry,DynamicDrawUsage,Float32BufferAttribute,InstancedBufferAttribute,InstancedMesh,Matrix4,Vector3,type Group} from 'three'
import {attribute,cross,dFdx,dFdy,mix,normalWorldGeometry,normalize,positionView,positionWorld,smoothstep,varying} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {brokenStone,KINDS,turned,type Heap} from '../../render/broken-stone.js'
import {granite} from '../../render/gpu/ballast.js'
import {stonePicture,whenPoured} from '../../render/gpu/stone-picture.js'
import {lampLit} from '../../render/lamplight.js'
import {streetWet} from '../../render/soak.js'
import {xyz,type LinePose} from '../../render/mesh.js'
import {number} from '../../render/gpu/nodes.js'
import {exposed,SNOW,snowOnTrack,type Covered} from './exposure.js'
import {clipShape,fresh,HEAPED,levelled} from './bed.js'
import {sleeperAt,type Track} from './turnouts.js'

/** A length of track, and the metres to its first sleeper. */
export interface Length {a:LinePose;b:LinePose;n:number;track:Track;s:number;next:number}
type Eye={x:number;y?:number;z:number}

/** Real stones lie up to this far from the eye, in metres. Beyond, the picture of them looks the same. */
const REACH=4.4,FADE=1.1
/** Up to here the springs that hold the rails can be told from the sleeper. */
const CLIPS=19
/** Copies of one kind of stone, and of the clips. */
const MOST=1100,HELD=700
/** They are laid anew after so many metres. */
const STEP=.5,STRIDE=2.5
/** Nobody can look at a stone from a faster seat, in m/s. */
const FAST=6

/** Height of the stones on a bed `u` metres from the middle of the track. */
function high(u:number){
  for(let i=1;i<HEAPED.length;i++){
    const [a,h]=HEAPED[i-1],[b,g]=HEAPED[i]
    if(u<=b)return h+(g-h)*(u-a)/(b-a)
  }
  return -Infinity
}

function stoneShape(kind:number){
  const {points,faces}=brokenStone(kind+1),p:number[]=[]
  for(const face of faces)for(const i of face)p.push(...points[i])
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.computeVertexNormals()
  return g
}
function stonePaint(sky:Node<'float'>){
  const mat=lampLit({vertexColors:false}),own=varying(attribute<'vec4'>('stone','vec4')) as unknown as Node<'vec4'>
  // Between the stones hardly any sky gets in.
  const open=smoothstep(-.03,.022,positionWorld.y.sub(own.z)).mul(.72).add(.28)
  const share=exposed(sky),wet=streetWet.mul(share),face=normalWorldGeometry.y
  const snow=snowOnTrack(own.x,share,smoothstep(-.02,.05,positionWorld.y.sub(own.z))).mul(smoothstep(.1,.7,face)).toVar()
  mat.colorNode=mix(granite(positionWorld.xz,own.x,own.y.mul(.5).add(.5).mul(open),{fresh:own.w.max(0),stop:own.w.negate().max(0),wet}),SNOW,snow)
  mat.normalNode=normalize(cross(dFdx(positionView),dFdy(positionView)))
  mat.roughnessNode=wet.mul(-.5).add(.93)
  return mat
}

/** What only somebody close to a railway can see: each stone by itself, and the springs on the sleepers. */
export class NearTrack {
  /** 1 where the eye has the sky above it, and 0 in a tunnel. */
  private readonly open=number(1)
  private readonly paint=stonePaint(this.open)
  private readonly steel=lampLit({roughness:.66,metalness:.25})
  private readonly stones:readonly InstancedMesh[]
  private readonly own:readonly InstancedBufferAttribute[]
  private readonly clips:InstancedMesh
  private heap?:Heap
  private readonly at=new Vector3(Infinity,0,0)
  private readonly held=new Vector3(Infinity,0,0)
  private last?:{x:number;z:number;time:number}
  private speed=0
  /** `oil` tells how much of it drips at a place, as for the stones farther out. */
  constructor(root:Group,private readonly oil:(x:number,z:number)=>number,private readonly covered:Covered){
    this.stones=Array.from({length:KINDS},(_,kind)=>{
      const mesh=new InstancedMesh(stoneShape(kind),this.paint,MOST)
      mesh.name='Sepelikivet'
      return mesh
    })
    this.own=this.stones.map(({geometry})=>{
      const own=new InstancedBufferAttribute(new Float32Array(MOST*4),4)
      own.setUsage(DynamicDrawUsage)
      geometry.setAttribute('stone',own)
      return own
    })
    this.clips=new InstancedMesh(clipShape(),this.steel,HELD)
    this.clips.name='Kiskonkiinnitykset'
    for(const mesh of [...this.stones,this.clips]){
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.frustumCulled=false
      mesh.receiveShadow=true
      mesh.count=0
      mesh.visible=false
      root.add(mesh)
    }
    stonePicture()
    whenPoured(heap=>{this.heap=heap;this.at.x=Infinity})
  }
  /** Lay what lies around the eye. `near` gives the lengths of track within some metres of it. */
  update(eye:Eye,near:(reach:number)=>Iterable<Length>,now=performance.now()){
    if(this.last){
      const time=(now-this.last.time)/1000,far=Math.hypot(eye.x-this.last.x,eye.z-this.last.z)
      if(time>0)this.speed+=(far/Math.max(time,.004)-this.speed)*Math.min(1,time*4)
      if(far>20)this.speed=0
    }
    this.last={x:eye.x,z:eye.z,time:now}
    if(Math.hypot(eye.x-this.held.x,eye.z-this.held.z)>STRIDE){
      this.held.set(eye.x,0,eye.z)
      this.fasten(near(CLIPS))
    }
    if(this.speed>FAST){
      if(this.at.x!==Infinity)for(const mesh of this.stones)mesh.visible=false
      this.at.x=Infinity
    }else if(this.heap&&Math.hypot(eye.x-this.at.x,(eye.y??0)-this.at.y,eye.z-this.at.z)>STEP){
      this.at.set(eye.x,eye.y??0,eye.z)
      this.pour(this.heap,near(REACH+1))
    }
  }
  /** A new length of track has been drawn. */
  stale(){this.at.x=this.held.x=Infinity}
  private fasten(lengths:Iterable<Length>){
    const {clips,held}=this,m=new Matrix4()
    let count=0
    clips.position.copy(held)
    for(const {a,b,n,track,s,next} of lengths)for(let u=next;u<n;u+=.65){
      const t=u/n,p={...a,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t}
      if(Math.hypot(p.x-held.x,p.z-held.z)>CLIPS||!sleeperAt(track,s+u))continue
      for(const side of [-1,1]){
        if(count===HELD)break
        const [x,y,z]=xyz(p,side*.762,-.142)
        clips.setMatrixAt(count++,m.makeRotationY(Math.atan2(-a.tx,-a.tz)).setPosition(x-held.x,y,z-held.z))
      }
    }
    clips.count=count
    clips.visible=count>0
    clips.instanceMatrix.needsUpdate=true
  }
  private pour({laid,metres,mean}:Heap,lengths:Iterable<Length>){
    const {stones,own,at}=this,counts=stones.map(()=>0),m=new Matrix4(),y=at.y
    const beside=[...lengths].filter(({track,a})=>Math.abs(a.y-y)<6&&!levelled(track,a.x,a.z))
    for(const mesh of stones)mesh.position.set(at.x,0,at.z)
    const x0=Math.floor((at.x-REACH)/metres),x1=Math.floor((at.x+REACH)/metres),z0=Math.floor((at.z-REACH)/metres),z1=Math.floor((at.z+REACH)/metres)
    // Trains stand on a whole stretch, so one answer will do for all stones.
    const stained=this.oil(at.x,at.z)
    this.open.value=this.covered(at)?0:1
    if(beside.length)for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++)for(const [ox,oy,oz,size,ta,tb,tc,kind,tone,share] of laid){
      // One that shows only a corner is as good in the picture.
      if(share<.14||counts[kind]===MOST)continue
      const x=i*metres+ox,z=j*metres+oz,dx=x-at.x,dz=z-at.z,flat=dx*dx+dz*dz
      if(flat>REACH*REACH)continue
      for(const {a,n,b,track,s,next} of beside){
        const along=(x-a.x)*a.tx+(z-a.z)*a.tz
        if(along<0||along>=n)continue
        const u=Math.abs((z-a.z)*a.tx-(x-a.x)*a.tz),r=size*.42
        if(u>2.2)continue
        // The gang has swept the sleepers and the foot of the rail.
        const row=((along-next)%.65+.65)%.65,tie=Math.min(row,.65-row)
        if(u<1.3+r*.6&&tie<.125+r||Math.abs(u-.762)<.09+r)continue
        const bed=a.y+(b.y-a.y)*along/n+high(u)-track.layer*.004,d=Math.sqrt(flat+(y-bed)**2)
        if(d>REACH)continue
        const grown=Math.min(1,(REACH-d)/FADE),k=counts[kind]++
        const t=turned(ta,tb,tc,size)
        m.set(t[0],t[1],t[2],dx,t[3],t[4],t[5],bed+oy-mean-(1-grown)*size*.8,t[6],t[7],t[8],dz,0,0,0,1)
        stones[kind].setMatrixAt(k,m)
        own[kind].setXYZW(k,u,tone,bed,fresh(track,s+along)-stained)
        break
      }
    }
    for(const [kind,mesh] of stones.entries()){
      mesh.count=counts[kind]
      mesh.visible=counts[kind]>0
      mesh.instanceMatrix.needsUpdate=own[kind].needsUpdate=true
    }
  }
  dispose(){
    for(const mesh of [...this.stones,this.clips]){
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.dispose()
    }
    this.paint.dispose()
    this.steel.dispose()
  }
}
