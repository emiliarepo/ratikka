import {BufferAttribute,BufferGeometry,DoubleSide,DynamicDrawUsage,Mesh,Vector3,type Object3D} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {Fn,cameraPosition,dot,fwidth,mix,normalize,normalLocal,normalWorld,positionLocal,positionWorld,sin,smoothstep,varying,vec3,vec4} from 'three/tsl'
import {blizzard} from '../render/blizzard.js'
import {steady} from '../render/gpu/nodes.js'
import {initialLevel} from '../render/levels.js'
import {skyIn,tones} from '../render/rainlight/shaders.js'

/** Puts a place on the glass of a windscreen, `off` metres in front of it, into the given vector. */
export type Glass=(at:Vector3,x:number,y:number,off:number)=>Vector3
/** A bar from `x`, `y` along `u`, `v` over the glass. At `t` from 0 to 1 it is `wide` and `thick` and its middle is `off` metres from the glass. */
interface Bar {x:number;y:number;u:number;v:number;rows:number;wide:(t:number)=>number;thick:(t:number)=>number;off:(t:number)=>number}
/** Eight points around a bar with broken edges, across and away from the glass. The normals lean over the edges, so that these catch the light. */
const ring=[[1,.4],[.4,1],[-.4,1],[-1,.4],[-1,-.4],[-.4,-1],[.4,-1],[1,-.4]] as const
const SIDES=16
const here=new Vector3(),ahead=new Vector3(),along=new Vector3(),across=new Vector3(),out=new Vector3()

/** The arms, joints and blades of the wipers of a vehicle. All shapes bend with its glass. A phone draws `strip`s, and other devices solid shapes. */
export class Wipers{
  readonly flat=initialLevel.compact
  readonly mesh:Mesh<BufferGeometry,MeshBasicNodeMaterial>
  private readonly geometry=new BufferGeometry()
  private readonly index:number[]=[]
  private count=0
  constructor(private readonly glass:Glass,points:number){
    for(const name of this.flat?['position']:['position','normal'])this.geometry.setAttribute(name,new BufferAttribute(new Float32Array(points*3),3).setUsage(DynamicDrawUsage))
    this.mesh=new Mesh(this.geometry,this.flat?plain():rubber())
  }
  /** Draw all of them anew. */
  draw(shapes:()=>void){
    const {position,normal}:Partial<Record<string,BufferAttribute>>=this.geometry.attributes as Record<string,BufferAttribute>
    this.count=0
    shapes()
    if(!this.geometry.index){
      if(this.count!==position.count)throw Error(`Wipers have ${this.count} points`)
      this.geometry.setIndex(this.index)
    }
    position.needsUpdate=true
    if(normal)normal.needsUpdate=true
  }
  /** Where the glass is, which way a bar runs there and which way is across and out. */
  private stand(x:number,y:number,u:number,v:number,off:number){
    const step=.01/Math.hypot(u,v)
    this.glass(here,x,y,off)
    this.glass(ahead,x+u*step,y+v*step,off)
    along.subVectors(ahead,here).normalize()
    this.glass(ahead,x+v*step,y-u*step,off)
    across.subVectors(ahead,here).normalize()
    out.crossVectors(along,across).normalize()
  }
  private point(a:number,b:number,c:number,na:number,nb:number,nc:number){
    const {position,normal}=this.geometry.attributes,i=this.count++,k=1/Math.hypot(na,nb,nc)
    position.setXYZ(i,here.x+across.x*a+out.x*b+along.x*c,here.y+across.y*a+out.y*b+along.y*c,here.z+across.z*a+out.z*b+along.z*c)
    normal.setXYZ(i,(across.x*na+out.x*nb+along.x*nc)*k,(across.y*na+out.y*nb+along.y*nc)*k,(across.z*na+out.z*nb+along.z*nc)*k)
  }
  /** Join the last ring of `n` points with the one before. */
  private join(n:number){
    if(this.geometry.index)return
    const b=this.count-n,a=b-n
    for(let i=0;i<n;i++){
      const k=(i+1)%n
      this.index.push(a+i,a+k,b+i,b+i,a+k,b+k)
    }
  }
  /** A flat strip of half the width `w`, two points a row. */
  strip(x:number,y:number,u:number,v:number,w:number,off:number,rows:number){
    const {position}=this.geometry.attributes,k=w/Math.hypot(u,v)
    for(let j=0;j<=rows;j++){
      if(j&&!this.geometry.index)this.index.push(this.count-2,this.count-1,this.count,this.count,this.count-1,this.count+1)
      const a=x+u*j/rows,b=y+v*j/rows
      for(const side of [-1,1]){
        this.glass(here,a+side*v*k,b-side*u*k,off)
        position.setXYZ(this.count++,here.x,here.y,here.z)
      }
    }
  }
  bar({x,y,u,v,rows,wide,thick,off}:Bar){
    for(let j=-1;j<=rows+1;j++){
      const end=j<0?-1:j>rows?1:0,t=Math.min(rows,Math.max(0,j))/rows,w=wide(t)/2,h=thick(t)/2,c=Math.min(w,h)*.45
      this.stand(x+u*t,y+v*t,u,v,off(t))
      for(const [a,b] of ring)this.point(end?0:Math.sign(a)*(w-(Math.abs(a)<1?c:0)),end?0:Math.sign(b)*(h-(Math.abs(b)<1?c:0)),0,end?0:a,end?0:b,end)
      if(j>=0)this.join(8)
    }
  }
  /** Something turned that stands on the glass: pairs of a radius and a height, from the glass out. */
  turned(x:number,y:number,profile:readonly (readonly [radius:number,off:number])[]){
    this.stand(x,y,0,1,0)
    for(const [j,[r,h]] of profile.entries()){
      const [r0,h0]=profile[Math.max(0,j-1)],[r1,h1]=profile[Math.min(profile.length-1,j+1)],up=r0-r1,flat=h1-h0
      for(let i=0;i<SIDES;i++){
        const a=-i*2*Math.PI/SIDES,s=Math.sin(a),c=Math.cos(a)
        this.point(r*c,h,r*s,flat*c,up||1e-6,flat*s)
      }
      if(j)this.join(SIDES)
    }
  }
  /** A blade upright on the glass between `low` and `high`: a lip of rubber, held by claws that hang from a spine. */
  blade(x:number,low:number,high:number){
    const l=high-low,same=(n:number)=>()=>n
    this.bar({x,y:low,u:0,v:l,rows:10,wide:same(.0035),thick:same(.011),off:same(.0065)})
    this.bar({x,y:low+.004,u:0,v:l-.008,rows:10,wide:same(.0095),thick:same(.0045),off:same(.0135)})
    // Each claw is a little bow that rests on the rubber with both ends.
    for(const t of [.14,.38,.62,.86])this.bar({x,y:low+l*(t-.115),u:0,v:l*.23,rows:6,wide:t=>.013-.005*Math.abs(2*t-1),thick:same(.005),off:t=>.0165+.011*(1-(2*t-1)**2)})
    this.bar({x,y:low+l*.14,u:0,v:l*.72,rows:8,wide:t=>.017-.007*Math.abs(2*t-1),thick:same(.0085),off:t=>.029+.006*(1-(2*t-1)**2)})
  }
  dispose(){
    this.geometry.dispose()
    this.mesh.material.dispose()
  }
}
/** Points of each shape above, to size the lists. */
export const barPoints=(rows:number)=>(rows+3)*8,turnedPoints=(rings:number)=>rings*SIDES,bladePoints=2*barPoints(10)+4*barPoints(6)+barPoints(8)

// Black rubber takes its light from the street, so it is not grey at night.
function plain(){
  const material=steady(new MeshBasicNodeMaterial({side:DoubleSide}))
  material.fragmentNode=vec4(skyIn.mul(.02),1)
  return material
}
/** Gives the parts of a wiper that hang on arms of their own the look of the others. */
export function blacken(parts:readonly Object3D[]){
  const material=rubber()
  for(const part of parts)part.traverse(o=>{
    if(!(o instanceof Mesh))return
    const mesh:Mesh=o
    mesh.material=material
    mesh.renderOrder=0
    // The car knows only the materials that all of it shares.
    mesh.geometry.addEventListener('dispose',()=>{material.dispose()})
  })
}
/** Black steel and rubber. It has only the light of the street, and the sky along its edges. In a snowstorm slush freezes on in lumps, which make
 * every bar thicker and white: black arms that cross before a white street would flash. */
function rubber(){
  const material=steady(new MeshBasicNodeMaterial({transparent:true}))
  const lumps=varying(sin(positionLocal.y.mul(41).add(positionLocal.x.mul(3))).mul(sin(positionLocal.y.mul(97).add(1.7))).mul(.5).add(.5)),caked=blizzard.hard.mul(smoothstep(.004,.05,blizzard.deep))
  material.positionNode=positionLocal.add(normalLocal.mul(caked.mul(lumps.mul(.0055).add(.0025))))
  material.fragmentNode=Fn(()=>{
    const n=normalize(normalWorld).toVar(),view=normalize(cameraPosition.sub(positionWorld)).toVar(),face=dot(n,view).toVar()
    const edge=face.clamp(0,1).oneMinus().pow(4),up=n.y.max(0)
    // Four samples in a pixel leave steps where black crosses a lamp. A round edge turns away from the eye, and there it fades.
    const slush=skyIn.mul(vec3(.4,.405,.41)).mul(n.y.mul(.18).add(lumps.mul(.2)).add(.74))
    return vec4(mix(skyIn.mul(up.mul(.02).add(.007)).add(tones.skyMid.mul(edge).mul(.06)),slush,caked.mul(lumps.mul(.25).add(.72))),face.div(fwidth(face).mul(1.5).max(1e-4)).clamp(0,1))
  })()
  return material
}
