import {BufferAttribute,BufferGeometry,DataTexture,DoubleSide,LinearFilter,LinearMipmapLinearFilter,Mesh,MeshBasicMaterial,RepeatWrapping,type Color,type Group} from 'three'
import type {Node} from 'three/webgpu'
import {attribute,cameraPosition,float,fract,fwidth,mix,modelWorldMatrix,normalize,positionLocal,positionWorld,smoothstep,texture,uv,vec2,vec3,vec4} from 'three/tsl'
import {dress,painted} from '../../../render/dress.js'
import type {Point} from '../platforms/frame.js'

type F=Node<'float'>
/** Lamps hang this far apart along the steps, this high over them and this far to each side. */
const STEP=2.6,HEIGHT=3.5,OUT=1.15

function grain(){
  const n=128,pixels=new Uint8Array(n*n*4)
  let seed=41
  const next=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32
  for(let y=0;y<n;y++){
    // Each scratch runs a long way, and grows and fades along it.
    const base=95+next()*120,a=next()*6.28,b=next()*6.28
    for(let x=0;x<n;x++){
      const i=(y*n+x)*4,c=base+22*Math.sin(x/n*6.2832+a)+14*Math.sin(x/n*18.85+b)
      pixels[i]=pixels[i+1]=pixels[i+2]=c
      pixels[i+3]=255
    }
  }
  const map=new DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=LinearMipmapLinearFilter
  map.magFilter=LinearFilter
  map.anisotropy=8
  map.needsUpdate=true
  return map
}

function brushed(){
  const along=normalize(modelWorldMatrix.mul(vec4(attribute<'vec3'>('brush','vec3'),0)).xyz)
  const place=uv(),z=positionLocal.z
  // Steel brushed lengthwise spreads a lamp across the brushing only. Each lamp shows as a band where the
  // line of sight leaves the steel as steeply along the brushing as it came.
  const c=normalize(positionWorld.sub(cameraPosition)).dot(along).clamp(-.985,.985).toVar(),slant=c.div(c.mul(c).oneMinus().sqrt()).toVar()
  const band=(out:number)=>{
    const far=vec2(float(HEIGHT).sub(place.y),z.sub(out)).length(),u=place.x.add(far.mul(slant)).toVar()
    const w=slant.abs().mul(.045).add(.27).toVar(),soft=w.max(fwidth(u)).toVar()
    const d=fract(u.div(STEP)).sub(.5).mul(STEP).div(soft)
    // Bands too fine for the picture run together to their mean.
    return mix(d.mul(d).negate().exp().mul(w.div(soft)),w.mul(1.77/STEP),smoothstep(STEP*.2,STEP*.45,soft)) as F
  }
  const fine=texture(grain(),vec2(place.x.mul(.16),place.y.add(z).mul(1.7))).r
  const lamps=band(-OUT).add(band(OUT)).mul(.56)
  const steel=painted.mul(fine.mul(.3).add(.2)).add(painted.mul(vec3(1,.955,.87)).mul(lamps).mul(fine.mul(.35).add(.78)))
  return dress(new MeshBasicMaterial({vertexColors:true,side:DoubleSide,fog:false}),{colorNode:steel})
}
let shared:MeshBasicMaterial|undefined

/** Sheets beside moving steps that mirror what is over the steps: brushed steel, or what `material` says. */
export class SteelSheets {
  private readonly p:number[]=[]
  private readonly c:number[]=[]
  private readonly uv:number[]=[]
  private readonly brush:number[]=[]
  private readonly face:number[]=[]
  private readonly i:number[]=[]
  constructor(private readonly material?:MeshBasicMaterial){}
  /** From `a` to `b` along the steps, then back again higher or further out. The heights are over the steps. */
  sheet(corners:readonly [Point,Point,Point,Point],from:number,to:number,low:number,high:number,light:readonly [low:number,high:number]|readonly [number,number,number,number],tint?:Color){
    const [a,b,d]=corners,length=Math.hypot(b[0]-a[0],b[1]-a[1])||1,j=this.p.length/3
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-b[0],d[1]-b[1],d[2]-b[2]]
    const face=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],size=Math.hypot(...face)||1
    for(const [k,at] of corners.entries()){
      const l=light.length===4?light[k]:light[k<2?0:1]
      this.p.push(...at)
      this.face.push(face[0]/size,face[1]/size,face[2]/size)
      if(tint)this.c.push(tint.r*l,tint.g*l,tint.b*l)
      else this.c.push(l*.98,l*.985,l)
      this.uv.push(k===0||k===3?from:to,k<2?low:high)
      this.brush.push((b[0]-a[0])/length,(b[1]-a[1])/length,0)
    }
    this.i.push(j,j+1,j+2,j,j+2,j+3)
  }
  hang(group:Group){
    const geometry=new BufferGeometry()
    for(const [name,list,size] of [['position',this.p,3],['color',this.c,3],['uv',this.uv,2],['brush',this.brush,3],...(this.material?[['face',this.face,3] as const]:[])] as const)
      geometry.setAttribute(name,new BufferAttribute(new Float32Array(list),size))
    geometry.setIndex(this.i)
    geometry.computeBoundingSphere()
    const mesh=new Mesh(geometry,this.material??(shared??=brushed()))
    mesh.name='Escalator steel'
    group.add(mesh)
    return ()=>geometry.dispose()
  }
}
