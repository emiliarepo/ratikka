import {BufferGeometry,DynamicDrawUsage,Float32BufferAttribute,InstancedBufferAttribute,InstancedMesh,Matrix4,Vector3,type Group} from 'three'
import {abs,attribute,dot,fwidth,length,mix,normalWorldGeometry,positionGeometry,positionLocal,positionWorld,sign,smoothstep,step,varying,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {brokenStone,KINDS,turned,type Heap} from '../../render/broken-stone.js'
import type {Work} from '../../core/works.js'
import {granite,wheelDust} from '../../render/gpu/ballast.js'
import {grain3} from '../../render/gpu/grain.js'
import {stonePicture,whenPoured} from '../../render/gpu/stone-picture.js'
import {lampLit} from '../../render/lamplight.js'
import {streetWet} from '../../render/soak.js'
import {xyz,type LinePose} from '../../render/mesh.js'
import {pair,triple} from '../../render/gpu/nodes.js'
import {exposed,SNOW,snowOnTrack,unwashed,type Depth} from './exposure.js'
import {clipShape,FILLED,fresh,HEAPED,levelled} from './bed.js'
import {sleeperAt,type Track} from './turnouts.js'

/** A length of track, and the metres to its first sleeper. */
export interface Length {a:LinePose;b:LinePose;n:number;track:Track;s:number;next:number;yard?:boolean}
type Eye={x:number;y?:number;z:number}

/** Real stones lie up to this far from the eye, in metres. Beyond, the picture of them looks the same. */
const REACH=4.4,FADE=1.1
/** Nor does an eye higher than this above the bed see single stones. That is about a person on a platform, not a driver at the window. */
const TALL=2.9
/** Milliseconds of each picture that go into laying them. */
const SLICE=1.5
/** Up to here the springs that hold the rails can be told from the sleeper. */
const CLIPS=19
/** Copies of one kind of stone, and of the clips. */
const MOST=1100,HELD=700
/** Stones that are looked at each time, and steps of distance in which they are counted. */
const LISTED=30000,BINS=44
/** They are laid anew after so many metres. */
const STEP=.5,STRIDE=2.5
/** Metres that they lie above their picture, or the smooth picture of the lowest would show between them. */
const LIFT=.014
/** Nobody can look at a stone from a faster seat, in m/s. */
const FAST=3.5

/** Height of the stones on a bed `u` metres from the middle of the track. */
function high(u:number,yard?:boolean){
  const shape=yard?FILLED:HEAPED
  for(let i=1;i<shape.length;i++){
    const [a,h]=shape[i-1],[b,g]=shape[i]
    if(u<=b)return h+(g-h)*(u-a)/(b-a)
  }
  return -Infinity
}

/** The city stops the matrices of all that belongs to the railway, so a new place has to be written into them here. */
function place(mesh:InstancedMesh,x:number,z:number){
  mesh.position.set(x,0,z)
  mesh.updateMatrix()
  mesh.updateWorldMatrix(false,false)
}

function stoneShape(kind:number){
  const {points,faces}=brokenStone(kind+1),p:number[]=[]
  for(const face of faces)for(const i of face)p.push(...points[i])
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.computeVertexNormals()
  return g
}
function stonePaint(plane:Node<'vec3'>,way:Node<'vec2'>){
  const mat=lampLit({vertexColors:false}),own=varying(attribute<'vec4'>('stone','vec4')) as unknown as Node<'vec4'>
  // Between the stones hardly any sky gets in.
  const open=smoothstep(-.03,.022,positionWorld.y.sub(own.z)).mul(.72).add(.28)
  const deep=plane.x.mul(positionLocal.x).add(plane.y.mul(positionLocal.z)).add(plane.z).toVar(),sky=exposed(deep),wet=streetWet.mul(sky.rain),face=normalWorldGeometry.y
  const snow=snowOnTrack(abs(own.x),sky.snow,smoothstep(-.02,.05,positionWorld.y.sub(own.z))).mul(smoothstep(.1,.7,face)).toVar()
  // Crystals of a millimetre or two, and paler and darker veins through the whole stone. It is a metre across before it is made small.
  const inside=positionGeometry.add(own.y.mul(53)).toVar(),point=length(fwidth(positionGeometry)).toVar(),near=smoothstep(.02,.07,point).oneMinus().toVar()
  const crystal=grain3(inside.mul(27)).sub(.5).mul(near).toVar(),vein=grain3(inside.mul(vec3(3.1,8,3.1))).sub(.5)
  const tone=crystal.mul(.5).add(vein.mul(.32)).add(positionGeometry.y.mul(.14)).add(1)
  // The side that looks at the rail has caught its dust, on some stones thickly.
  const u=abs(own.x),towards=way.mul(sign(own.x)).mul(sign(u.sub(.762)).negate()),luck=own.y.mul(91).fract().toVar()
  const caught=smoothstep(-.1,.75,dot(normalWorldGeometry.xz,towards).add(crystal.mul(.5)).add(vein.mul(.5))).mul(smoothstep(.3,.75,luck)).mul(wheelDust(u.sub(.762).mul(.45).add(.762))).toVar()
  const stone=granite(positionWorld.xz,u,own.y.mul(.5).add(.5).mul(open).mul(tone),{fresh:own.w.max(0),stop:own.w.negate().max(0),wet,dust:unwashed(deep)})
  mat.colorNode=mix(mix(stone,mix(vec3(.17,.085,.045),vec3(.035,.03,.026),step(.8,luck)).mul(tone).mul(open),caught.mul(.62)),SNOW,snow)
  mat.roughnessNode=wet.mul(-.5).add(.93)
  return mat
}

/** What only somebody close to a railway can see: each stone by itself, and the springs on the sleepers. */
export class NearTrack {
  /** How deep in a tunnel the stones lie: metres more for each metre along x and z, and at the eye. */
  private readonly plane=triple()
  /** Along the ground across the track, the way in which its stones count from its middle. */
  private readonly way=pair(1,0)
  private readonly paint=stonePaint(this.plane,this.way)
  private readonly steel=lampLit({roughness:.66,metalness:.25})
  private readonly stones:readonly InstancedMesh[]
  private readonly own:readonly InstancedBufferAttribute[]
  private readonly clips:InstancedMesh
  private readonly found=new Float64Array(LISTED*8)
  private heap?:Heap
  private work?:Work<void>
  /** Of each stone of the heap that shows: its place along x and z, its size, and the share of it that shows. */
  private spots=new Float32Array()
  /** How each is turned and how large it is: the nine numbers of `turned`. */
  private turns=new Float32Array()
  private readonly at=new Vector3(Infinity,0,0)
  private readonly held=new Vector3(Infinity,0,0)
  private last?:{x:number;z:number;time:number}
  private speed=0
  /** `oil` tells how much of it drips at a place, as for the stones farther out. */
  constructor(root:Group,private readonly oil:(x:number,z:number)=>number,private readonly depth:Depth){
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
    whenPoured(({laid,...rest})=>{
      const seen=laid.filter(([,,,,,,,,,share])=>share>=.14)
      this.heap={...rest,laid:seen}
      this.spots=Float32Array.from(seen.flatMap(([x,,z,size,,,,,,share])=>[x,z,size,share]))
      this.turns=Float32Array.from(seen.flatMap(([,,,size,a,b,c])=>turned(a,b,c,size)))
      this.at.x=Infinity
    })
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
      this.work=undefined
    }else if(!this.work&&this.heap&&Math.hypot(eye.x-this.at.x,(eye.y??0)-this.at.y,eye.z-this.at.z)>STEP){
      this.at.set(eye.x,eye.y??0,eye.z)
      this.work=this.pour(this.heap,near(REACH+1),this.at.clone())
    }
    // The card keeps the stones of before until all of the new ones lie, so nobody sees the pause.
    for(const end=performance.now()+SLICE;this.work&&performance.now()<end;)if(this.work.next().done)this.work=undefined
  }
  /** A new length of track has been drawn. */
  stale(){this.at.x=this.held.x=Infinity}
  private fasten(lengths:Iterable<Length>){
    const {clips,held}=this,m=new Matrix4()
    let count=0
    place(clips,held.x,held.z)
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
  private *pour({laid,metres,mean}:Heap,lengths:Iterable<Length>,at:Vector3):Work<void>{
    const {stones,own}=this,counts=stones.map(()=>0),y=at.y
    const beside=[...lengths].filter(({track,a})=>y-a.y>-1&&y-a.y<TALL&&!levelled(track,a.x,a.z))
    const x0=Math.floor((at.x-REACH)/metres),x1=Math.floor((at.x+REACH)/metres),z0=Math.floor((at.z-REACH)/metres),z1=Math.floor((at.z+REACH)/metres)
    const {tx=0,tz=1}=beside[0]?.a??{}
    // Trains stand on a whole stretch, so one answer will do for all stones.
    const stained=this.oil(at.x,at.z)
    // First find what lies around the eye, and how many stones up to each distance. There is only room for so many, and the nearest count most.
    const {found,spots,turns}=this,upTo=new Uint32Array(BINS)
    let many=0
    if(beside.length)for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
      const cx=i*metres,cz=j*metres
      if(Math.max(cx-at.x,at.x-cx-metres,0)**2+Math.max(cz-at.z,at.z-cz-metres,0)**2>REACH*REACH)continue
      for(let n=0;n<spots.length;n+=4){
        const x=cx+spots[n],z=cz+spots[n+1],flat=(x-at.x)**2+(z-at.z)**2
        if(flat>REACH*REACH)continue
        const r=spots[n+2]*.42,share=spots[n+3]
        for(let l=0;l<beside.length;l++){
          const {a,n:long,b,track,next,yard}=beside[l],along=(x-a.x)*a.tx+(z-a.z)*a.tz
          if(along<0||along>=long)continue
          const across=(z-a.z)*a.tx-(x-a.x)*a.tz,u=Math.abs(across)
          if(u>(yard?2.42:2.2))continue
          // The gang has swept the sleepers and the foot of the rail.
          const row=((along-next)%.65+.65)%.65,tie=Math.min(row,.65-row)
          if(u<1.3+r*.6&&tie<.125+r||Math.abs(u-.762)<.09+r)continue
          const bed=a.y+(b.y-a.y)*along/long+high(u,yard)-track.layer*.004,d=Math.sqrt(flat+(y-bed)**2)
          // One that shows only a corner is as good in the picture, and farther off so is one that shows half.
          if(d>REACH||share<.14+.08*d||many===LISTED)break
          const o=many++*8
          found[o]=n/4;found[o+1]=l;found[o+2]=x;found[o+3]=z;found[o+4]=across;found[o+5]=bed;found[o+6]=d;found[o+7]=along
          upTo[Math.min(BINS-1,Math.floor(d/REACH*BINS))]++
          break
        }
      }
      yield
    }
    // The kinds are not quite even, so leave some room.
    let reach=REACH,sum=0
    for(let i=0;i<BINS;i++)if((sum+=upTo[i])>MOST*KINDS*.8){reach=REACH*i/BINS;break}
    for(let i=0;i<many;i++){
      if(i%700===699)yield
      const o=i*8,d=found[o+6]
      if(d>reach)continue
      const n=found[o],l=found[o+1],x=found[o+2],z=found[o+3],across=found[o+4],bed=found[o+5],along=found[o+7]
      const [,oy,,size,,,,kind,tone]=laid[n],{a,track,s,yard}=beside[l]
      if(counts[kind]===MOST)continue
      const grown=Math.min(1,(reach-d)/FADE),k=counts[kind]++,t=n*9,to=stones[kind].instanceMatrix.array,q=k*16,mark=own[kind].array
      for(let row=0;row<3;row++)for(let c=0;c<3;c++)to[q+c*4+row]=turns[t+row*3+c]
      to[q+12]=x-at.x
      to[q+13]=bed+oy-mean+LIFT-(1-grown)*size*.8
      to[q+14]=z-at.z
      mark[k*4]=across*(a.tx*tx+a.tz*tz<0?-1:1)
      mark[k*4+1]=tone
      mark[k*4+2]=bed
      mark[k*4+3]=(yard?0:fresh(track,s+along))-stained
    }
    const deep=this.depth(at)
    this.plane.value.set(this.depth({x:at.x+1,y:at.y,z:at.z})-deep,this.depth({x:at.x,y:at.y,z:at.z+1})-deep,deep)
    this.way.value.set(-tz,tx)
    for(const [kind,mesh] of stones.entries()){
      place(mesh,at.x,at.z)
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
