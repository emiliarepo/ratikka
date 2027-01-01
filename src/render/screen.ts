import * as T from 'three'
import {blocksOf,BLOCK} from './blocks.js'
import {frustumOf} from './depth.js'

/** Directions around the eye, about a third of a degree each. */
const BINS=1024,STEP=Math.PI*2/BINS
/** A house only counts for what stands beyond the first of these that it is within. */
const RINGS=[8,14,20,28,38,50,65,85,110,140,180,230,300]
const COS=Float64Array.from({length:BINS+1},(_,i)=>Math.cos(i*STEP)),SIN=Float64Array.from({length:BINS+1},(_,i)=>Math.sin(i*STEP))
const turn=(x:number,z:number)=>{
  const a=Math.atan2(z,x)/STEP
  return a<0?a+BINS:a
}

/** Middle and half size. */
export type Box={x:number;y:number;z:number;rx:number;ry:number;rz:number}

/** What the houses around one eye hide. For every direction and distance it
 * keeps the slopes between which each line of sight has met a house. */
export class Horizon{
  private readonly low=new Float32Array(BINS*RINGS.length)
  private readonly high=new Float32Array(BINS*RINGS.length)
  private x=0
  private y=0
  private z=0

  start(x:number,y:number,z:number){
    this.x=x;this.y=y;this.z=z
    this.low.fill(1)
    this.high.fill(-1)
  }

  /** Count blocks as solid from the side the eye sees first. Those outside the sides of the view are skipped. */
  add(blocks:ArrayLike<number>,sides:readonly T.Plane[]=[]){
    const {x,y,z,low,high}=this,reach=RINGS[RINGS.length-1]
    for(let i=0;i<blocks.length;i+=BLOCK){
      const cx=blocks[i]-x,cz=blocks[i+1]-z,ux=blocks[i+2],uz=blocks[i+3],hu=blocks[i+4],hw=blocks[i+5]
      // The eye as the block sees it: along its length and across.
      const a=cx*ux+cz*uz,b=cz*ux-cx*uz,du=Math.abs(a)-hu,dw=Math.abs(b)-hw
      if(du<1&&dw<1||du>reach||dw>reach)continue
      const h=(blocks[i+7]-blocks[i+6])/2,round=Math.sqrt(hu*hu+hw*hw+h*h)
      if(sides.some(({normal:n,constant})=>n.x*blocks[i]+n.y*(blocks[i+6]+h)+n.z*blocks[i+1]+constant<-round))continue
      const middle=turn(cx,cz)
      let left=0,right=0
      for(let c=0;c<4;c++){
        const pu=c&1?hu:-hu,pw=c&2?hw:-hw
        let d=turn(cx+pu*ux-pw*uz,cz+pu*uz+pw*ux)-middle
        if(d>BINS/2)d-=BINS
        else if(d<-BINS/2)d+=BINS
        if(d<left)left=d
        if(d>right)right=d
      }
      const last=Math.floor(middle+right),bottom=blocks[i+6]-y,top=blocks[i+7]-y
      let k=Math.ceil(middle+left)
      if(k>=last)continue
      /** How far the first side is in direction k. */
      const at=(k:number)=>{
        const c=COS[(k+BINS)%BINS],s=SIN[(k+BINS)%BINS],pu=c*ux+s*uz,pw=s*ux-c*uz
        return Math.max(du>0?du/Math.abs(pu):0,dw>0?dw/Math.abs(pw):0)
      }
      for(let d0=at(k);k<last;k++){
        const d1=at(k+1),far=Math.max(d0,d1),near=Math.min(d0,d1)
        d0=d1
        if(!(far<=reach))continue
        let ring=0
        while(RINGS[ring]<far)ring++
        const n=ring*BINS+(k+BINS)%BINS,lo=bottom/(bottom>0?near:far),hi=top/(top>0?far:near)
        if(hi<=lo)continue
        if(lo<=high[n]&&hi>=low[n]){
          if(lo<low[n])low[n]=lo
          if(hi>high[n])high[n]=hi
        }else if(hi>high[n]){low[n]=lo;high[n]=hi}
      }
    }
  }

  /** Each distance also has everything nearer in front of it. */
  finish(){
    const {low,high}=this
    for(let n=BINS;n<low.length;n++){
      const m=n-BINS
      if(low[m]<=high[n]&&high[m]>=low[n]){
        if(low[m]<low[n])low[n]=low[m]
        if(high[m]>high[n])high[n]=high[m]
      }else if(high[m]>high[n]){low[n]=low[m];high[n]=high[m]}
    }
  }

  hides(box:Box){
    const {low,high}=this
    const {rx,rz}=box,x=box.x-this.x,z=box.z-this.z,ox=x<0?-x:x,oz=z<0?-z:z
    const gx=ox>rx?ox-rx:0,gz=oz>rz?oz-rz:0,near=Math.sqrt(gx*gx+gz*gz)
    // Boxes without a size are not numbers.
    if(!(near>=RINGS[0]))return false
    let ring=0
    while(ring+1<RINGS.length&&RINGS[ring+1]<=near)ring++
    const far=Math.sqrt((ox+rx)*(ox+rx)+(oz+rz)*(oz+rz))
    const y0=box.y-box.ry-this.y,y1=box.y+box.ry-this.y
    const lo=y0/(y0<0?near:far),hi=y1/(y1>0?near:far)
    const at=ring*BINS,middle=turn(x,z),m=at+Math.floor(middle)%BINS
    if(low[m]>lo||high[m]<hi)return false
    let left=0,right=0
    for(let i=0;i<4;i++){
      let d=turn(i&1?x-rx:x+rx,i&2?z-rz:z+rz)-middle
      if(d>BINS/2)d-=BINS
      else if(d<-BINS/2)d+=BINS
      if(d<left)left=d
      if(d>right)right=d
    }
    for(let k=Math.floor(middle+left);k<=middle+right;k++){
      const n=at+(k+BINS)%BINS
      if(low[n]>lo||high[n]<hi)return false
    }
    return true
  }
}

class Row implements Box{
  x=0;y=0;z=0;rx=0;ry=0;rz=0
  readonly at=new Float64Array(16)
  shape:T.Box3|null=null
  version=0
  count=0
  moves=false
  /** Drawn at least once, so its material and buffers are ready. A bit for the picture, `AHEAD`, and one for the views all around, `AROUND`. */
  warm=0
  constructor(readonly mesh:T.Mesh){}
}

const versionOf=(o:T.Mesh)=>{
  const {position}=o.geometry.attributes
  const v=position instanceof T.BufferAttribute?position.version:0
  return o instanceof T.InstancedMesh?v+o.instanceMatrix.version*65536:v
}

/** Bends and swings that shaders add beyond the shape's own box. */
const ROOM=1
const AHEAD=1,AROUND=2

/** Leave out of the picture what stands wholly behind the houses. Everything is
 * worked out for the frame being drawn, from the houses that frame draws, and
 * again from the place of each camera in `around`. Other reflections
 * and shadows look from elsewhere and still get it all. */
export function createScreen(scene:T.Scene,camera:T.PerspectiveCamera,on=true){
  const horizon=new Horizon(),frustum=new T.Frustum(),view=new T.Matrix4()
  const solids=new WeakMap<T.Object3D,number[]>(),later:(()=>void)[]=[]
  const known=new WeakMap<T.Object3D,Row>()
  let houses:T.Object3D|null=null,drawn=(_house:T.Mesh)=>true
  let rows:Row[]=[],next:Row[]=[]
  const open:T.Object3D[]=[]
  const hidden:T.Object3D[]=[],masks:number[]=[],around=new Set<T.Camera>()
  const state={on},person={x:0,y:0,z:0,rx:1.5,ry:2,rz:1.5}
  /** The horizon is that of the picture, and not of one of the views all around. */
  let own=false
  /** What the last picture left out, if nothing else was drawn since. */
  const last:T.Object3D[]=[]
  let kept=false

  function restore(){
    for(let i=0;i<hidden.length;i++)hidden[i].layers.mask=masks[i]
    hidden.length=masks.length=0
  }
  function place(row:Row){
    const {mesh}=row,e=mesh.matrixWorld.elements,shape=mesh instanceof T.InstancedMesh?mesh.boundingBox:mesh.geometry.boundingBox
    row.shape=shape
    row.version=versionOf(mesh)
    row.count=mesh instanceof T.InstancedMesh?mesh.count:0
    row.at.set(e)
    // Without a box it is drawn. One number that is none would not do: the others still tell of the last shape.
    row.x=row.z=NaN
    if(!shape||shape.isEmpty())return
    const {min,max}=shape,{geometry}=mesh,own=geometry.boundingSphere
    let x=(min.x+max.x)/2,y=(min.y+max.y)/2,z=(min.z+max.z)/2,u=max.x-x,v=max.y-y,w=max.z-z
    // A sphere wider than the box means that the shader places the shape.
    const {min:p,max:q}=geometry.boundingBox??shape
    const placed=geometry instanceof T.InstancedBufferGeometry||!!own&&own.radius>Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)*.5005+.01
    if(placed){
      if(!own||mesh instanceof T.InstancedMesh)return
      ;({x,y,z}=own.center)
      u=v=w=own.radius
    }
    row.x=e[0]*x+e[4]*y+e[8]*z+e[12]
    row.y=e[1]*x+e[5]*y+e[9]*z+e[13]
    row.z=e[2]*x+e[6]*y+e[10]*z+e[14]
    row.rx=Math.abs(e[0])*u+Math.abs(e[4])*v+Math.abs(e[8])*w+ROOM
    row.ry=Math.abs(e[1])*u+Math.abs(e[5])*v+Math.abs(e[9])*w+ROOM
    row.rz=Math.abs(e[2])*u+Math.abs(e[6])*v+Math.abs(e[10])*w+ROOM
  }
  function same(row:Row){
    const {mesh,at}=row,e=mesh.matrixWorld.elements
    for(let i=0;i<16;i++)if(at[i]!==e[i])return false
    const shape=mesh instanceof T.InstancedMesh?mesh.boundingBox:mesh.geometry.boundingBox
    return row.shape===shape&&row.version===versionOf(mesh)&&(!(mesh instanceof T.InstancedMesh)||row.count===mesh.count)
  }
  /** Walk a little of the scene each frame. What is not yet known is drawn. */
  function survey(budget:number){
    if(!open.length){
      ;[rows,next]=[next,rows]
      next.length=0
      open.push(...scene.children)
    }
    while(budget-->0){
      const o=open.pop()
      if(!o)break
      if(!o.visible)continue
      for(const child of o.children)open.push(child)
      if(!(o instanceof T.Mesh)||!o.frustumCulled||o instanceof T.SkinnedMesh||o instanceof T.BatchedMesh)continue
      const instanced=o instanceof T.InstancedMesh
      if(instanced&&o.instanceMatrix.usage!==T.StaticDrawUsage)continue
      let row=known.get(o)
      if(!row){
        if(instanced){if(!o.boundingBox)o.computeBoundingBox()}
        else if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
        known.set(o,row=new Row(o))
        place(row)
      }
      next.push(row)
    }
  }
  function leave(mesh:T.Object3D){
    hidden.push(mesh)
    masks.push(mesh.layers.mask)
    mesh.layers.mask=0
  }
  /** `same` when the last picture had the same eye and nothing has moved since. */
  function hide(eye:T.Camera,again=false){
    restore()
    const kind=eye===camera?AHEAD:AROUND
    if(again&&kept&&kind===AHEAD){
      for(const mesh of last)if(mesh.layers.mask)leave(mesh)
      own=true
      return
    }
    own=kept=false
    if(!state.on)return
    if(kind===AHEAD)for(const began=performance.now();later.length&&performance.now()-began<.3;)later.shift()!()
    // A deep station is drawn without the streets.
    if(!houses?.visible||!scene.children.includes(houses))return
    if(kind===AHEAD)survey(150)
    const e=eye.matrixWorld.elements,x=e[12],y=e[13],z=e[14]
    frustumOf(frustum,view.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse),eye)
    const sides=frustum.planes.slice(0,2)
    horizon.start(x,y,z)
    for(const house of houses.children){
      const shape=solids.get(house)
      if(shape&&house.visible&&house.layers.test(eye.layers)&&house instanceof T.Mesh&&drawn(house))horizon.add(shape,sides)
    }
    horizon.finish()
    own=kind===AHEAD
    // The two sides of the view. The view leaves out the rest on its own.
    const [{normal:a,constant:ca},{normal:b,constant:cb}]=sides
    const ax=Math.abs(a.x),ay=Math.abs(a.y),az=Math.abs(a.z),bx=Math.abs(b.x),by=Math.abs(b.y),bz=Math.abs(b.z)
    for(const row of rows){
      if(row.moves&&!same(row))place(row)
      if(a.x*row.x+a.y*row.y+a.z*row.z+ca<-ax*row.rx-ay*row.ry-az*row.rz||
        b.x*row.x+b.y*row.y+b.z*row.z+cb<-bx*row.rx-by*row.ry-bz*row.rz)continue
      if(!horizon.hides(row))continue
      if(!same(row)){
        row.moves=true
        place(row)
        if(!horizon.hides(row))continue
      }
      const {mesh}=row
      if(!mesh.frustumCulled||!mesh.layers.mask)continue
      if(!(row.warm&kind)){
        // Its first drawing prepares it, so that it can come into view without a wait.
        if(frustum.intersectsObject(mesh))row.warm|=kind
        continue
      }
      leave(mesh)
    }
    if(!own)return
    kept=true
    last.length=0
    last.push(...hidden)
  }
  scene.onBeforeRender=(display,_scene,eye)=>{if(eye===camera||around.has(eye))hide(eye,(display as {same?:boolean}).same)}
  scene.onAfterRender=restore
  return {
    state,
    /** What the picture being drawn leaves out, for checks. */
    hidden:hidden as readonly T.Object3D[],
    /** The group whose children are the houses. */
    behind(group:T.Object3D){houses=group},
    /** Cameras that draw the street all around for what mirrors it. Houses hide things from them too. */
    around,
    /** Tell which houses are really in the picture. One that still waits for its shader hides nothing. */
    trust(test:(house:T.Mesh)=>boolean){drawn=test},
    /** The shapes that one tile's houses are drawn from, in centimetres from its middle. Measured a few at a time. */
    keep(house:T.Object3D,shapes:readonly ArrayLike<number>[],x:number,z:number){
      if(!state.on)return
      const blocks:number[]=[]
      solids.set(house,blocks)
      for(const shape of shapes)later.push(()=>{if(house.parent)blocks.push(...blocksOf(shape,x,z))})
    },
    /** Whether houses hid somebody who stands here from the last picture, with a step to spare. */
    covers(x:number,y:number,z:number){return own&&horizon.hides(Object.assign(person,{x,y:y+1,z}))},
    /** Shadows come after the picture's list is made, and need everything. */
    restore,
  }
}

export type Screen=ReturnType<typeof createScreen>
