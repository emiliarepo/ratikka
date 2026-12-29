import {DynamicDrawUsage,InstancedMesh,Matrix4,Mesh,Sphere,Vector3,type BufferGeometry,type Object3D} from 'three'
import type {Work} from '../../core/works.js'
import type {Solid} from './solids.js'
import {xyz,type Batch,type Ink,type LinePose,type Vertex} from '../../render/mesh.js'

/** Half the width of a person. */
const BODY=.2
/** People step over what ends below their knees, and walk under what begins above their head. */
const KNEE=.3,HEAD=1.7
/** Metres above and below a place within which walls are read. */
const ABOVE=2.5
/** Floors, ramps and roofs lie flatter than this, and people walk on or under them. */
const UPRIGHT=.6
/** Triangles read between two pauses. */
const BATCH=1500

/** A drawn block seen from above, with its middle height at both ends. */
interface Block {x:number,z:number,tx:number,tz:number,half:number,side:number,from:number,to:number,up:number}

/** Draws on a batch, and stops people at what it drew. Whoever draws a wall, a post or a fence here
 * writes no collision for it, so the two cannot differ. */
export class DrawnSolids {
  private blocks:Block[]=[]
  constructor(private readonly batch:Batch){}
  axis(p:LinePose,x:number,y:number,z:number,width:number,height:number,depth:number,color:Ink){
    this.batch.axis(p,x,y,z,width,height,depth,color)
    const [u,h,v]=xyz(p,x,y,z)
    this.blocks.push({x:u,z:v,tx:p.tx,tz:p.tz,half:depth/2,side:width/2,from:h,to:h,up:height/2})
  }
  beam(a:Vertex,b:Vertex,w:number,h:number,color:Ink){
    this.batch.beam(a,b,w,h,color)
    const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz),x=(a[0]+b[0])/2,z=(a[2]+b[2])/2
    // A post that leans. A slab can also be wider than long, and keeps its shape.
    if(l<w&&l<=Math.abs(b[1]-a[1])){
      const y=(a[1]+b[1])/2
      this.blocks.push({x,z,tx:1,tz:0,half:(l+w)/2,side:(l+w)/2,from:y,to:y,up:Math.abs(b[1]-a[1])/2})
    }else this.blocks.push({x,z,tx:dx/l,tz:dz/l,half:l/2,side:w/2,from:a[1],to:b[1],up:h/2*Math.hypot(1,(b[1]-a[1])/l)})
  }
  post(a:Vertex,r:number,height:number,color:Ink,topR=r,n=8){
    this.batch.post(a,r,height,color,topR,n)
    const y=a[1]+height/2,side=Math.max(r,topR)
    this.blocks.push({x:a[0],z:a[2],tx:1,tz:0,half:side,side,from:y,to:y,up:height/2})
  }
  /** Take everything that `draw` draws here as one thing, such as the slats and legs of a bench. People then do not
   * catch on its parts. The first part gives the direction. */
  whole(draw:()=>void){
    const before=this.blocks
    this.blocks=[]
    draw()
    const parts=this.blocks
    this.blocks=before
    if(!parts.length)return
    const {x,z,tx,tz}=parts[0],s:number[]=[],r:number[]=[],h:number[]=[]
    for(const b of parts){
      const dx=b.x-x,dz=b.z-z,turn=Math.abs(b.tx*tx+b.tz*tz),over=Math.abs(b.tz*tx-b.tx*tz)
      const along=dx*tx+dz*tz,across=dz*tx-dx*tz,half=b.half*turn+b.side*over,side=b.side*turn+b.half*over
      s.push(along-half,along+half);r.push(across-side,across+side)
      h.push(Math.min(b.from,b.to)-b.up,Math.max(b.from,b.to)+b.up)
    }
    const low=Math.min(...h),high=Math.max(...h),along=(Math.min(...s)+Math.max(...s))/2,across=(Math.min(...r)+Math.max(...r))/2
    before.push({x:x+along*tx-across*tz,z:z+along*tz+across*tx,tx,tz,half:Math.max(...s)-along,side:Math.max(...r)-across,
      from:(low+high)/2,to:(low+high)/2,up:(high-low)/2})
  }
  /** Round shapes that enclose the blocks, so that a player slides round them before they stop. */
  rounded():Solid[]{
    return this.blocks.map(({x,z,tx,tz,half,side,from,to,up})=>{
      const long=half>=side,l=long?half:side,w=long?side:half,reach=l-w,k=long?reach:0,j=long?0:reach
      return {x,y:Math.min(from,to)-up,z,r:Math.hypot(w+BODY,w+BODY)-BODY,dx:tx*k-tz*j,dz:tz*k+tx*j}
    })
  }
  /** Whether a person with their feet at this height would stand in something. */
  meets(x:number,z:number,y:number){
    return this.blocks.some(b=>{
      const dx=x-b.x,dz=z-b.z,s=dx*b.tx+dz*b.tz
      if(Math.abs(dz*b.tx-dx*b.tz)>=b.side+BODY)return false
      const past=Math.abs(s)-BODY-b.half
      if(past>=0){
        if(b.from===b.to)return false
        // A sloping beam ends square to its length. Beyond the centre of its end,
        // only the wedge between the end face and the long face can stop a walker.
        const slope=(b.to-b.from)*Math.sign(s)/(2*b.half),end=s>0?b.to:b.from
        const cap=end-past/slope,edge=end+past*slope-Math.sign(slope)*b.up
        return slope>0?Math.max(y+KNEE,edge)<Math.min(y+HEAD,cap):Math.max(y+KNEE,cap)<Math.min(y+HEAD,edge)
      }
      const t=Math.max(0,Math.min(1,.5+s/(2*b.half||1))),h=b.from+t*(b.to-b.from)
      return h+b.up>y+KNEE&&h-b.up<y+HEAD
    })
  }
  /** Whether a step goes into something. A person who already stands in it can always leave. */
  stops([x,y,z]:Vertex,u:number,v:number){return this.meets(u,v,y)&&!this.meets(x,z,y)}
}

/** Metres of a cell in which upright faces are looked up. */
const CELL=1
const cell=(x:number,z:number)=>Math.floor(x/CELL)+65536*Math.floor(z/CELL)

/** Whether all corners of a triangle lie further than this to one side of a value, along one axis. */
const beyond=(t:Float32Array,i:number,at:number,reach:number)=>
  t[i]>at+reach&&t[i+3]>at+reach&&t[i+6]>at+reach||t[i]<at-reach&&t[i+3]<at-reach&&t[i+6]<at-reach

/** How far a place is from the part of an upright triangle between two heights, seen from above. */
function apart(t:Float32Array,i:number,low:number,high:number,x:number,z:number){
  let best=Infinity,inside=0,first=true,u0=0,v0=0,u1=0,v1=0
  const side=(a:number,b:number,c:number,d:number)=>{
    const dx=c-a,dz=d-b,l=dx*dx+dz*dz,s=l?Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/l)):0
    best=Math.min(best,Math.hypot(x-a-s*dx,z-b-s*dz))
  }
  const corner=(u:number,v:number)=>{
    if(first){u0=u;v0=v;first=false}
    else{
      side(u1,v1,u,v)
      if((v1>z)!==(v>z)&&x<(u-u1)*(z-v1)/(v-v1)+u1)inside^=1
    }
    u1=u;v1=v
  }
  for(let k=0;k<3;k++){
    const a=i+3*k,b=i+3*((k+1)%3),y=t[a+1],h=t[b+1]
    if(y>=low&&y<=high)corner(t[a],t[a+2])
    const cut=(level:number)=>{
      if((y<level)===(h<level))return
      const f=(level-y)/(h-y)
      corner(t[a]+f*(t[b]-t[a]),t[a+2]+f*(t[b+2]-t[a+2]))
    }
    if(h>y){cut(low);cut(high)}
    else{cut(high);cut(low)}
  }
  if(!first)corner(u0,v0)
  return inside?0:best
}

/** Whether a step goes from one side of an upright triangle to the other, through the part that a person can meet. */
function crossed(t:Float32Array,i:number,y:number,x:number,z:number,u:number,v:number){
  const ax=t[i+3]-t[i],ay=t[i+4]-t[i+1],az=t[i+5]-t[i+2],bx=t[i+6]-t[i],by=t[i+7]-t[i+1],bz=t[i+8]-t[i+2]
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,level=(y+(KNEE+HEAD)/2-t[i+1])*ny
  const from=(x-t[i])*nx+(z-t[i+2])*nz+level,to=(u-t[i])*nx+(v-t[i+2])*nz+level
  if(from>0===to>0)return false
  const f=from/(from-to)
  return apart(t,i,y+KNEE,y+HEAD,x+f*(u-x),z+f*(v-z))<.01
}

/** The upright faces of finished models near one place. They stop people as DrawnSolids do, for models whose walls come
 * from many drawing calls. */
export class MeshSolids {
  private constructor(private readonly faces:Float32Array,private readonly cells:ReadonlyMap<number,readonly number[]>){}
  /** Reads the models in small steps. Models that are hidden now count too, because the city hides what is far from the
   * camera. */
  static *read(models:Iterable<Object3D>,[x,y,z]:Vertex,reach:number):Work<MeshSolids>{
    const cells=new Map<number,number[]>(),faces:number[]=[],ball=new Sphere(),centre=new Vector3(x,y,z)
    const a=new Vector3(),b=new Vector3(),c=new Vector3(),u=new Vector3(),v=new Vector3(),place=new Matrix4()
    let left=BATCH
    const away=(sphere:Sphere|null,at:Matrix4)=>!!sphere&&ball.copy(sphere).applyMatrix4(at).distanceToPoint(centre)>reach*1.5
    function* add(geometry:BufferGeometry,at:Matrix4):Work{
      const p=geometry.getAttribute('position'),index=geometry.index
      if(!p)return
      if(!geometry.boundingSphere){
        geometry.computeBoundingSphere()
        yield
      }
      if(away(geometry.boundingSphere,at))return
      const e=at.elements,height=(i:number)=>e[1]*p.getX(i)+e[5]*p.getY(i)+e[9]*p.getZ(i)+e[13]
      for(let i=0,n=index?.count??p.count;i+2<n;i+=3){
        if(!--left){left=BATCH;yield}
        const j=index?index.getX(i):i,k=index?index.getX(i+1):i+1,l=index?index.getX(i+2):i+2
        const ya=height(j),yb=height(k),yc=height(l)
        if(Math.max(ya,yb,yc)<y-ABOVE||Math.min(ya,yb,yc)>y+ABOVE+HEAD)continue
        a.fromBufferAttribute(p,j).applyMatrix4(at)
        b.fromBufferAttribute(p,k).applyMatrix4(at)
        c.fromBufferAttribute(p,l).applyMatrix4(at)
        const x0=Math.max(x-reach,Math.min(a.x,b.x,c.x)-BODY),x1=Math.min(x+reach,Math.max(a.x,b.x,c.x)+BODY)
        const z0=Math.max(z-reach,Math.min(a.z,b.z,c.z)-BODY),z1=Math.min(z+reach,Math.max(a.z,b.z,c.z)+BODY)
        if(x0>x1||z0>z1)continue
        const normal=u.subVectors(b,a).cross(v.subVectors(c,a)),area=normal.length()
        if(area<1e-7||Math.abs(normal.y)>UPRIGHT*area)continue
        for(let s=Math.floor(x0/CELL);s<=Math.floor(x1/CELL);s++)for(let t=Math.floor(z0/CELL);t<=Math.floor(z1/CELL);t++){
          const key=s+65536*t,row=cells.get(key)
          if(row)row.push(faces.length)
          else cells.set(key,[faces.length])
        }
        faces.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
      }
    }
    for(const model of models){
      const meshes:Mesh[]=[]
      model.updateWorldMatrix(true,true)
      model.traverse(o=>{if(o instanceof Mesh)meshes.push(o)})
      yield
      for(const mesh of meshes){
        if(!(mesh instanceof InstancedMesh)){
          yield* add(mesh.geometry,mesh.matrixWorld)
          continue
        }
        // The steps of escalators move all the time.
        if(mesh.instanceMatrix.usage===DynamicDrawUsage)continue
        if(!mesh.boundingSphere)mesh.computeBoundingSphere()
        if(away(mesh.boundingSphere,mesh.matrixWorld))continue
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,place)
          yield* add(mesh.geometry,place.premultiply(mesh.matrixWorld))
        }
      }
    }
    return new MeshSolids(Float32Array.from(faces),cells)
  }
  /** Whether a step goes into something, or deeper into it. A person who stands too close can always step
   * away, but not to the other side. */
  stops([x,y,z]:Vertex,u:number,v:number){
    const {faces}=this,row=this.cells.get(cell(u,v))
    if(row)for(const i of row){
      if(beyond(faces,i,u,BODY)||beyond(faces,i+2,v,BODY)||beyond(faces,i+1,y+(KNEE+HEAD)/2,(HEAD-KNEE)/2))continue
      const gap=apart(faces,i,y+KNEE,y+HEAD,u,v)
      if(gap<BODY&&(gap<apart(faces,i,y+KNEE,y+HEAD,x,z)-1e-6||crossed(faces,i,y,x,z,u,v)))return true
    }
    return false
  }
}
