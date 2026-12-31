import {DoubleSide,Group,InstancedBufferAttribute,InstancedMesh,Matrix4,PlaneGeometry,DynamicDrawUsage} from 'three'
import {MeshBasicNodeMaterial,MeshStandardNodeMaterial,type Node} from 'three/webgpu'
import {Discard,Fn,abs,attribute,dot,float,fract,fwidth,max,min,mix,mx_noise_float,smoothstep,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import type {SkyUniforms} from '../../render/weather.js'
import type {House} from './plots.js'

type V4=Node<'vec4'>
/** The most walls with a scaffold and the most puffs of dust at once. */
const WALLS=3000,PUFFS=1800
/** Puffs of one house, seconds that each lives, and metres a second that the wind takes it. */
const EACH=11,LIFE=2.6,WIND=[2.6,.9]
/** Metres from a wall to its scaffold, and how far it stands above the work. */
const OFF=.9,OVER=1.6
/** Metres from the eye beyond which nobody sees either. */
const SEEN=420

/** What surrounds a house while it comes down or goes up: poles and planks before its walls, and dust that the wind carries off. */
export class Works {
  readonly group=new Group()
  private readonly frames:InstancedMesh
  private readonly dust:InstancedMesh
  private readonly size:InstancedBufferAttribute
  private readonly puff:InstancedBufferAttribute
  private readonly at=new Matrix4()
  constructor(u:Pick<SkyUniforms,'skyMid'|'sunlight'|'sunBright'>){
    const wall=new PlaneGeometry(1,1),sheet=new PlaneGeometry(1,1)
    this.size=new InstancedBufferAttribute(new Float32Array(WALLS*4),4)
    this.puff=new InstancedBufferAttribute(new Float32Array(PUFFS*4),4)
    for(const a of [this.size,this.puff])a.setUsage(DynamicDrawUsage)
    wall.setAttribute('span',this.size)
    sheet.setAttribute('puff',this.puff)
    const timber=new MeshStandardNodeMaterial({side:DoubleSide,roughness:.9})
    timber.name='scaffold'
    timber.colorNode=Fn(()=>{
      // Metres along the wall and up from the ground, so that the planks stay where they are while the work moves.
      const span=varying(attribute<'vec4'>('span','vec4') as V4),p=vec2(uv().x.mul(span.x),uv().y.mul(span.y).add(span.z)).toVar(),aa=fwidth(p).toVar()
      const beam=(at:Node<'float'>,every:number,half:number,w:Node<'float'>)=>{
        const d=abs(fract(at.div(every).add(.5)).sub(.5)).mul(every)
        return smoothstep(half,max(w,.012).add(half),d).oneMinus().mul(min(float(1),float(half*2).div(max(w,.001)).add(.35)))
      }
      const pole=beam(p.x,2.4,.06,aa.x),plank=beam(p.y,2.1,.09,aa.y),rail=beam(p.y.sub(1),2.1,.035,aa.y)
      const brace=beam(p.x.add(p.y.mul(1.14)),9.6,.04,aa.x.add(aa.y))
      const there=max(max(pole,plank),max(rail,brace)).toVar()
      Discard(there.lessThan(.45))
      return mix(vec3(.30,.215,.135),vec3(.42,.33,.22),plank)
    })()
    const cloud=new MeshBasicNodeMaterial({transparent:true,depthWrite:false})
    cloud.name='building dust'
    const own=attribute<'vec4'>('puff','vec4') as V4
    const seen=varying(own)
    cloud.colorNode=Fn(()=>{
      const q=uv().sub(.5).mul(2).toVar(),r=q.length()
      const rough=mx_noise_float(vec3(q.mul(1.5).add(seen.y.mul(17)),seen.x.mul(1.4).add(seen.y.mul(9)))).mul(.55).add(mx_noise_float(vec3(q.mul(3.7).add(seen.y.mul(31)),seen.x.mul(2))).mul(.3))
      const thick=smoothstep(.95,.1,r.sub(rough.mul(.5))).mul(seen.z)
      const light=vec3(dot(u.skyMid,vec3(.25,.6,.15))).mul(.6).add(u.sunlight.mul(u.sunBright).mul(q.y.mul(.12).add(.24)))
      return vec4(vec3(.86,.75,.61).mul(light),thick)
    })()
    this.frames=new InstancedMesh(wall,timber,WALLS)
    this.dust=new InstancedMesh(sheet,cloud,PUFFS)
    for(const mesh of [this.frames,this.dust]){
      mesh.frustumCulled=false
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.count=0
      this.group.add(mesh)
    }
    this.frames.castShadow=true
    this.dust.renderOrder=20
    this.group.name='Building sites'
  }
  /** `busy` are the houses that change now, with the height that each has. */
  show(busy:readonly {house:House;cut:number;done:number}[],eye:{x:number;y:number;z:number},t:number){
    const {at}=this,e=at.elements
    let walls=0,puffs=0
    for(const {house,cut,done} of busy){
      const away=Math.hypot(house.x-eye.x,house.z-eye.z)
      if(away>SEEN)continue
      const {ring,base,storey}=house,top=Math.min(cut,house.top)+OVER,low=Math.max(base-1,top-Math.max(2.6,.9)*storey)
      let round=0
      for(let i=0;i<ring.length;i++){const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length];round+=a*d-c*b}
      const out=round>0?1:-1
      if(done>.02&&done<.98)for(let i=0;i<ring.length&&walls<WALLS;i++){
        const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length],dx=c-a,dz=d-b,long=Math.hypot(dx,dz)
        if(long<2.2)continue
        const nx=dz/long*out,nz=-dx/long*out
        e.fill(0)
        e[0]=dx;e[2]=dz;e[5]=top-low;e[8]=nx;e[10]=nz
        e[12]=(a+c)/2+nx*OFF;e[13]=(top+low)/2;e[14]=(b+d)/2+nz*OFF;e[15]=1
        this.frames.setMatrixAt(walls,at)
        this.size.setXYZW(walls++,long,top-low,low-base,0)
      }
      for(let i=0;i<EACH&&puffs<PUFFS;i++){
        const own=(house.own*97+i*.6180339887)%1,turn=t/LIFE+own,n=Math.floor(turn),age=turn-n
        const pick=(own*13.7+n*.7548776662)%1,edge=Math.floor(pick*ring.length),share=(own*29.3+n*.5698402910)%1,[a,b]=ring[edge],[c,d]=ring[(edge+1)%ring.length]
        const s=2.4+7*Math.sqrt(age),x=a+(c-a)*share+WIND[0]*age*LIFE,y=Math.min(cut,house.top)-.6+age*1.9,z=b+(d-b)*share+WIND[1]*age*LIFE
        const gx=eye.x-x,gz=eye.z-z,g=Math.hypot(gx,gz)||1
        e.fill(0)
        e[0]=gz/g*s;e[2]=-gx/g*s;e[5]=s*.85;e[8]=gx/g;e[10]=gz/g
        e[12]=x;e[13]=y;e[14]=z;e[15]=1
        this.dust.setMatrixAt(puffs,at)
        // Nobody drives into a wall of dust: it thins out before the eye.
        this.puff.setXYZW(puffs++,age,own,Math.sin(Math.PI*Math.min(1,age*1.02))*.62*Math.min(1,Math.max(0,(g-3)/9)),0)
      }
    }
    this.frames.count=walls
    this.dust.count=puffs
    for(const a of [this.frames.instanceMatrix,this.dust.instanceMatrix,this.size,this.puff])a.needsUpdate=true
  }
  dispose(){
    this.group.removeFromParent()
    for(const mesh of [this.frames,this.dust]){
      mesh.geometry.dispose()
      ;(mesh.material as MeshBasicNodeMaterial).dispose()
      mesh.dispose()
    }
  }
}
