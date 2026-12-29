import {Batch,porcelain,xyz,type Ink,type LinePose} from '../../../render/mesh.js'
import {finite,list} from '../../../core/rc.js'
import {complete,type Work} from '../../../core/works.js'
import type {BufferGeometry,Mesh,MeshPhongMaterial} from 'three'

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

const finish=porcelain()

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

function head(m:Batch,a:RailFrame,b:RailFrame,side:number,near:boolean){
  // Keep the 1000 mm inside faces and the crown identical at both LODs.
  const strip=(l:number,r:number,h:number,c:Ink,k=h)=>m.stripe(a,b,side*l,side*r,h,c,k)
  const band=(l:Offset,r:Offset,h:number,c:Ink,k=h)=>{
    const at=(p:RailFrame,fn:Offset,y:number)=>xyz(p,side*fn(p),y)
    m.quad(at(a,l,h),at(a,r,k),at(b,r,k),at(b,l,h),c)
  }
  strip(.413,.612,-.012,0x473e38)
  if(near){
    strip(.413,.468,-.011,0x64564c)
    strip(.468,.5,-.009,0x211d1e)
    strip(.413,.413,-.012,0x5e4d44,-.072)
    strip(.612,.612,-.072,0x5b4b42,-.012)
  }
  strip(.5,.51,-.008,0x7e736d,.001)
  if(a.blade<1||b.blade<1){
    band(p=>.51,p=>.51+.049*p.blade,.0015,0xc0c6c6)
    band(p=>.51+.049*p.blade,p=>.51+.057*p.blade,.001,0x8c9393,-.008)
  }else{
    strip(.51,.559,.001,0xb7bdbe)
    if(near)strip(.559,.567,.001,0x8c9393,-.008)
  }
  if(a.wing||b.wing){
    band(p=>.612,p=>.612+.078*p.wing,-.011,0x403936)
    band(p=>.612+.008*p.wing,p=>.612+.048*p.wing,-.002,0x807d76)
  }
  if(a.check||b.check){
    band(p=>.413-.095*p.check,p=>.413,-.011,0x393434)
    band(p=>.413-.086*p.check,p=>.413-.046*p.check,-.002,0x95948d)
  }
}

export const sideRails=(tile:{rails:unknown},level:number)=>complete(railSteps(tile,level))
/** The same in steps. */
export function* railSteps(tile:{rails:unknown},level:number):Work<Mesh<BufferGeometry,MeshPhongMaterial>|null>{
  if(level>1)return null
  const {rails}=tile
  if(!list(rails))throw new Error('Bad RC tile rails')
  if(!rails.length)return null
  const mesh=new Batch()
  for(const row of rails){
    if(!packedRail(row))throw new Error('Bad RC tile rail span')
    const [,points]=row
    for(const side of [-1,1]){
      let a=frame(points,0,side)
      for(let i=1;i<points.length;i++){
        const b=frame(points,i,side)
        head(mesh,a,b,side,level===0)
        a=b
      }
    }
    yield
  }
  return yield* mesh.meshing(finish,'junctions')
}
