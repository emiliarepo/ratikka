import {Group,InstancedMesh,Matrix4,Mesh,Vector3,type BufferGeometry,type Object3D} from 'three'
import type {Work} from '../../../core/works.js'
import {Batch,type Point} from '../platforms/frame.js'

export interface Hanger {
  /** The middle of its foot on top of what it carries. */
  foot:Point
  width:number
}
/** No ceiling of a hall is further above its screens. */
const longest=7
/** A rod may move this far along its screen to clear a lamp. */
const slides=[0,.1,-.1,.2,-.2,.3,-.3,.4,-.4]
/** A rod asks here, and just beside it to learn whether that is a ceiling or only a lamp. */
const beside=[[0,0],[.1,0],[-.1,0],[0,.1],[0,-.1]] as const
/** Triangles between two steps, a small part of a millisecond. */
const share=600

/** The rods from a screen up to what is really drawn above it. `along` runs along the screen. */
export class Rods {
  private readonly tries:{rod:number;at:Point;base:number;places:Point[]}[]
  /** For each room, the lowest height it draws over each place. */
  private readonly rooms=new Map<Object3D,Float64Array>()
  private readonly tops:({at:Point;height:number}|undefined)[]=[]
  private drawn?:()=>void
  readonly low:number
  readonly high:number
  readonly middle:Vector3
  readonly reach:number
  readonly places:readonly Point[]
  constructor(private readonly host:Group,private readonly world:(p:Point)=>Point,along:readonly [number,number],
    private readonly hangers:readonly Hanger[],private readonly color:number){
    this.tries=hangers.flatMap(({foot:[x,y,z]},rod)=>slides.map(slide=>{
      const at:Point=[x+along[0]*slide,y,z+along[1]*slide]
      return {rod,at,base:world(at)[1],places:beside.map(([d,e])=>world([at[0]+d,y,at[2]+e]))}
    }))
    const places=this.places=this.tries.flatMap(t=>t.places),mean=(i:number)=>places.reduce((sum,p)=>sum+p[i],0)/places.length
    this.low=Math.min(...places.map(p=>p[1]))+.02
    this.high=this.low+longest
    this.middle=new Vector3(mean(0),this.low+longest/2,mean(2))
    this.reach=Math.max(...places.map(([x,,z])=>Math.hypot(x-this.middle.x,longest/2,z-this.middle.z)))
  }
  /** Take what a room draws overhead. The rods stay as they are where nothing was found. */
  take(room:Object3D,heights:Float64Array){
    const old=this.rooms.get(room)
    if(old?.every((h,i)=>h===heights[i]))return
    this.rooms.set(room,heights)
    const over=(place:number)=>{
      let lowest=Infinity
      for(const room of this.rooms.values())lowest=Math.min(lowest,room[place])
      return lowest
    }
    let changed=false
    for(const rod of this.hangers.keys()){
      let best:{at:Point;height:number;spread:number}|undefined
      for(const [i,t] of this.tries.entries()){
        if(t.rod!==rod)continue
        const [top,...sides]=beside.map((_,k)=>over(i*beside.length+k))
        if(top===Infinity)continue
        // A lamp or a narrow strip gives way beside the rod. A ceiling or a beam does not.
        const spread=Math.max(...sides.map(side=>Math.abs(side-top)))
        if(!best||spread<best.spread-.05)best={at:t.at,height:top-t.base,spread}
        if(spread<.15)break
      }
      const was=this.tops[rod]
      if(!best||best.height===was?.height&&best.at===was.at)continue
      this.tops[rod]=best
      changed=true
    }
    if(!changed)return
    this.drawn?.()
    const batch=new Batch(this.world)
    for(const [i,top] of this.tops.entries())
      if(top)batch.box(...top.at,this.hangers[i].width,top.height+.01,this.hangers[i].width,this.color)
    const drawing=new Group(),free=batch.finish(drawing)
    this.host.add(drawing)
    this.drawn=()=>{free();drawing.removeFromParent()}
  }
  dispose(){this.drawn?.()}
}

/** Its numbers, or nothing when the page no longer keeps them. */
function numbers({attributes,index}:BufferGeometry){
  const position=attributes.position?.array as ArrayLike<number>|undefined,corners=index?.array as ArrayLike<number>|undefined
  if(!position?.length||index&&!corners?.length)return
  return {position,corners,count:corners?corners.length:position.length/3}
}

/** Look in a room for what is drawn above these screens, and hang them from it. `screens` themselves do not count, nor do their rods. */
export function* hang(room:Object3D,all:readonly Rods[],screens:ReadonlySet<Object3D>):Work{
  room.updateWorldMatrix(true,true)
  const meshes:Mesh[]=[],rest=[room]
  for(let o=rest.pop();o;o=rest.pop()){
    if(screens.has(o))continue
    if(o instanceof Mesh)meshes.push(o)
    rest.push(...o.children)
  }
  const found=new Map<Rods,Float64Array>(),missing=new Set<Rods>()
  const place=new Matrix4(),still=new Matrix4(),centre=new Vector3()
  const [a,b,c]=[new Vector3(),new Vector3(),new Vector3()]
  let work=0
  yield
  for(const mesh of meshes){
    const geometry=mesh.geometry as BufferGeometry
    if(!geometry.attributes.position)continue
    if(!geometry.boundingSphere){
      if(!numbers(geometry))continue
      yield
      geometry.computeBoundingSphere()
      yield
    }
    const {center,radius}=geometry.boundingSphere!,copies=mesh instanceof InstancedMesh?mesh.count:1
    for(let n=0;n<copies;n++){
      place.copy(mesh.matrixWorld)
      if(mesh instanceof InstancedMesh){
        mesh.getMatrixAt(n,place)
        place.premultiply(mesh.matrixWorld)
      }
      centre.copy(center).applyMatrix4(place)
      const size=radius*place.getMaxScaleOnAxis(),near=all.filter(r=>centre.distanceTo(r.middle)<size+r.reach)
      if((work+=40)>share){work=0;yield}
      if(!near.length)continue
      const list=numbers(geometry)
      if(!list){
        for(const rods of near)missing.add(rods)
        break
      }
      const {position,corners,count}=list,moved=!place.equals(still)
      // The first look at a packed list unpacks it, as sending it to the graphics chip would.
      yield
      const seen=near.map(rods=>{
        let heights=found.get(rods)
        if(!heights)found.set(rods,heights=new Float64Array(rods.places.length).fill(Infinity))
        const {x,z}=rods.middle,reach=Math.sqrt(Math.max(0,rods.reach**2-(longest/2)**2))+.01
        return {rods,heights,l:x-reach,r:x+reach,back:z-reach,front:z+reach}
      })
      const read=(v:Vector3,i:number)=>{
        const at=3*(corners?corners[i]:i)
        v.set(position[at],position[at+1],position[at+2])
        if(moved)v.applyMatrix4(place)
      }
      for(let i=0;i<count;i+=3){
        if((work+=1)>share){work=0;yield}
        read(a,i);read(b,i+1);read(c,i+2)
        const l=Math.min(a.x,b.x,c.x),r=Math.max(a.x,b.x,c.x),back=Math.min(a.z,b.z,c.z),front=Math.max(a.z,b.z,c.z)
        for(const s of seen){
          if(r<s.l||l>s.r||front<s.back||back>s.front)continue
          const {low,high,places}=s.rods
          if(Math.max(a.y,b.y,c.y)<low||Math.min(a.y,b.y,c.y)>high)continue
          const turn=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)
          if(Math.abs(turn)<=1e-6)continue
          work+=places.length/6
          for(let k=0;k<places.length;k++){
            const x=places[k][0],z=places[k][2]
            if(x<l||x>r||z<back||z>front)continue
            const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/turn,v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/turn
            if(u< -1e-4||v< -1e-4||u+v>1.0001)continue
            const y=u*a.y+v*b.y+(1-u-v)*c.y
            if(y>low&&y<=high&&y<s.heights[k])s.heights[k]=y
          }
        }
      }
    }
  }
  for(const [rods,heights] of found){
    if(missing.has(rods))continue
    yield
    rods.take(room,heights)
  }
}
