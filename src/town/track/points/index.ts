import {Batch,xyz,type Ink,type LinePose} from '../../../render/mesh.js'
import {JOINT,railFinish,railHead} from '../groove/index.js'
import {finite,list} from '../../../core/rc.js'
import {initialLevel} from '../../../render/levels.js'
import {complete,type Work} from '../../../core/works.js'
import type {BufferGeometry,Material,Mesh} from 'three'

type RailSample=readonly [x:number,y:number,z:number,tx?:number|null,tz?:number|null,
  minus?:number|null,plus?:number|null,blade?:number,left?:number,right?:number]
type RailFrame=LinePose & {blade:number,wing:number,check:number}
type PackedRail=readonly [id:string,points:readonly RailSample[]]

function railSample(value:unknown):value is RailSample{
  if(!list(value)||!finite(value[0])||!finite(value[1])||!finite(value[2]))return false
  if(value[3]!=null&&(!finite(value[3])||!finite(value[4])))return false
  return (value[4]==null||finite(value[4]))&&
    (value[5]==null||finite(value[5]))&&(value[6]==null||finite(value[6]))&&
    (value[7]===undefined||finite(value[7]))&&(value[8]===undefined||finite(value[8]))&&
    (value[9]===undefined||finite(value[9]))
}

export function packedRail(value:unknown):value is PackedRail{
  if(!list(value)||typeof value[0]!=='string'||!list(value[1])||!value[1].length)return false
  for(const sample of value[1])if(!railSample(sample))return false
  return true
}

/** Hardly a tram takes a branch without a line, so it is brown all over. The blades lie in the way of all. */
const BRANCH=.05,BLADE=.7

// The first three fields are also sufficient to read an older city.
function frame(points:readonly RailSample[],i:number,side:number):RailFrame{
  const [x,y,z,tx,tz,minus,plus,blade=1,left=0,right=0]=points[i]
  const p={x,y:(side<0?minus:plus)??y,z,blade,wing:side<0?left:right,check:side<0?right:left}
  if(tx!=null&&tz!=null)return {...p,tx,tz}
  const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
  const d=Math.hypot(b[0]-a[0],b[2]-a[2])||1
  return {...p,tx:(b[0]-a[0])/d,tz:(b[2]-a[2])/d}
}

type Offset=(frame:RailFrame)=>number

function head(m:Batch,a:RailFrame,b:RailFrame,side:number,from:number,to:number,near:boolean){
  const band=(l:Offset,r:Offset,h:number,c:Ink)=>{
    const at=(p:RailFrame,fn:Offset)=>xyz(p,side*fn(p),h)
    m.quad(at(a,l),at(a,r),at(b,r),at(b,l),c)
  }
  railHead(m,a,b,side,from,to,a.blade<1||b.blade<1?BLADE:BRANCH,near)
  const {inner,outer,top,head}=JOINT
  if(a.wing||b.wing){
    band(()=>outer,p=>outer+.078*p.wing,top,0x403936)
    band(p=>outer+.008*p.wing,p=>outer+.048*p.wing,head,initialLevel.compact?0x5b544c:0x463a31)
  }
  if(a.check||b.check){
    band(p=>inner-.095*p.check,()=>inner,top,0x393434)
    band(p=>inner-.086*p.check,p=>inner-.046*p.check,head,initialLevel.compact?0x6d675e:0x4f4238)
  }
}

export const sideRails=(tile:{rails:unknown},level:number)=>complete(railSteps(tile,level))
/** The same in steps. */
export function* railSteps(tile:{rails:unknown},level:number):Work<Mesh<BufferGeometry,Material>|null>{
  if(level>1)return null
  const {rails}=tile
  if(!list(rails))throw new Error('Bad RC tile rails')
  if(!rails.length)return null
  const mesh=new Batch()
  for(const row of rails){
    if(!packedRail(row))throw new Error('Bad RC tile rail span')
    const [,points]=row
    for(const side of [-1,1]){
      // Where the grain of the steel begins, so that no two rails of a junction are alike.
      let a=frame(points,0,side),s=Math.abs(a.x*7+a.z*13)%4000+side*18
      for(let i=1;i<points.length;i++){
        const b=frame(points,i,side),next=s+Math.hypot(b.x-a.x,b.z-a.z)
        head(mesh,a,b,side,s,next,level===0)
        a=b
        s=next
      }
    }
    yield
  }
  return yield* mesh.meshing(railFinish().material,'junctions')
}
