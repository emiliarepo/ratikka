import {slimBlock} from '../../../render/slim.js'
import {BoxGeometry,Color,InstancedMesh,Matrix4,Vector3,type Material} from 'three'
import {initialLevel} from '../../../render/levels.js'
import {packCopies} from '../../../render/packed.js'

type RimPoint=readonly [x:number, y:number, z:number, ...detail:number[]]
type Rim=readonly RimPoint[]
type Segment={a:RimPoint,b:RimPoint,sections:number,last:boolean}
const up=new Vector3(0,1,0),fallback=new Vector3(0,0,1)
const steel=new Color(0x677577),cap=new Color(0x878d87)
const rails:readonly [number,number,Color][]=[
  [.078,.164,new Color(0xc0b8a8)],[.24,.058,steel],[1.025,.046,steel],[1.145,.068,cap],
]

/** The box that all share is this wide. Its longest side is Y. */
const WIDE=.16

// One box and one draw per crossing. Keep the four long rails parallel to
// the gradient, and the balusters plumb, including on the steeper approaches.
export function railings(rims:readonly Rim[],mat:Material,way:string){
  const spans:Segment[]=[]
  let count=0
  for(const rim of rims){
    const first=spans.length
    for(let i=1;i<rim.length;i++){
      const a=rim[i-1],b=rim[i]
      if(!a[3])continue
      const length=Math.hypot(a[0]-b[0],a[2]-b[2])
      if(length<.045)continue
      const sections=Math.max(1,Math.round(length/2.3))
      count+=sections*11+rails.length
      spans.push({a,b,sections,last:false})
    }
    // A following panel supplies the post at the join, including the seam of a closed ring.
    for(let i=first;i<spans.length;i++){
      const {b}=spans[i],next=spans[i+1]??spans[first]
      if(Math.hypot(b[0]-next.a[0],b[1]-next.a[1],b[2]-next.a[2])<.045)continue
      spans[i].last=true
      count++
    }
  }
  if(!count)return null
  const mesh=new InstancedMesh(slimBlock(new BoxGeometry(WIDE,1,WIDE),.03),mat,count)
  mesh.name='railings '+way
  mesh.receiveShadow=true
  let cursor=0
  const transform=new Matrix4(),origin=new Vector3(),end=new Vector3(),point=new Vector3()
  const scale=new Vector3(),direction=new Vector3(),right=new Vector3(),above=new Vector3()
  const place=(color:Color)=>{
    mesh.setMatrixAt(cursor,transform)
    mesh.setColorAt(cursor++,color)
  }
  for(const {a,b,sections,last} of spans){
    origin.fromArray(a)
    end.fromArray(b)
    for(let i=0;i<sections*11+Number(last);i++){
      point.lerpVectors(origin,end,i/(11*sections))
      const post=i%11===0
      const low=post?.05:.237,high=post?1.144:1.02
      transform.makeScale((post?.064:.019)/WIDE,high-low,(post?.068:.021)/WIDE)
      transform.setPosition(point.x,point.y+(low+high)*.5,point.z)
      place(post?steel:cap)
    }
    direction.subVectors(end,origin)
    const length=direction.length()
    direction.normalize()
    right.crossVectors(direction,Math.abs(direction.y)>.995?fallback:up).normalize()
    above.crossVectors(right,direction).normalize()
    point.lerpVectors(origin,end,.5)
    direction.multiplyScalar(length)
    for(const [h,w,color] of rails){
      transform.makeBasis(right,direction,above).scale(scale.set(w/WIDE,1,w/WIDE))
      transform.setPosition(point.x,point.y+h,point.z)
      place(color)
    }
  }
  if(initialLevel.compact)packCopies(mesh)
  mesh.computeBoundingSphere()
  mesh.userData.dispose=()=>{mesh.dispose();mesh.geometry.dispose()}
  return mesh
}
