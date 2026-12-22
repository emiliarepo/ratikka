import {Vector3} from 'three'
import {civic,type Fabric} from '../civic/fabric.js'
import {lerp3,type Point} from '../../../render/mesh.js'
import {faces,vertices} from './survey.js'

export const replacedIds:readonly string[]=['b740121']
export const anchor={x:-520,z:-240,radius:75}
const zinc=0x6f7980,aluminium=0xa9b0b3,brass=0x65544c
const glass=[0x607a85,0x67818b,0x5c7581,0x6a838a,0x58707b]
const seam=0x4c555a

function vertex(i:number):Point{
  return [vertices[3*i]*.01,vertices[3*i+1]*.01,vertices[3*i+2]*.01]
}

// Cut a convex planar panel without replacing or extending the surveyed wall.
function clip(polygon:readonly Point[],value:(p:Point)=>number){
  const out:Point[]=[]
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length],u=value(a),v=value(b)
    if(u>=0)out.push(a)
    if((u<0&&v>0)||(u>0&&v<0))out.push(lerp3(a,b,u/(u-v)))
  }
  return out
}

function tri(shell:Fabric,lit:Fabric,detail:boolean,p:readonly [Point,Point,Point]){
  const n=new Vector3().fromArray(p[1]).sub(new Vector3().fromArray(p[0]))
    .cross(new Vector3().fromArray(p[2]).sub(new Vector3().fromArray(p[0]))).normalize()
  const z=(p[0][2]+p[1][2]+p[2][2])/3
  const y=Math.max(...p.map(v=>v[1]))
  const wall=Math.abs(n.y)<.22
  const north=wall&&n.x<-.55&&n.z<-.5&&z<-36
  const south=wall&&n.z>.93&&z>53
  const reglit=wall&&n.x<-.57&&n.z>-.2&&!south
  shell.triangle(...p,(north||south)?brass:wall?(n.y>.06?zinc:aluminium):zinc)
  if(!wall)return
  const line=(v:Point)=>-n.z*v[0]+n.x*v[2]
  const at=(a:Point,offset:number):Point=>[a[0]+n.x*offset,a[1]+n.y*offset,a[2]+n.z*offset]
  function paint(m:Fabric,c:number,polygon:readonly Point[],offset:number){
    for(let i=1;i+1<polygon.length;i++){
      const a=at(polygon[0],offset),b=at(polygon[i],offset),c1=at(polygon[i+1],offset)
      const u=new Vector3().fromArray(b).sub(new Vector3().fromArray(a))
      if(u.cross(new Vector3().fromArray(c1).sub(new Vector3().fromArray(a))).lengthSq()>1e-10)
        m.triangle(a,b,c1,c)
    }
  }
  if(detail&&!north&&!south){
    // Wide brushed aluminium panels taper at the sloped roof and end cleanly
    // at surveyed edges, without covering the glazed sections.
    for(const level of [12.4,16.3,20.15,24.3]){
      const course=clip(clip(p,v=>v[1]-level),v=>level+.026-v[1])
      paint(shell,0x899296,course,.009)
    }
  }
  if(!north&&!south&&!reglit)return
  const spans:readonly (readonly [number,number])[]=north?[[7.0,11.4],[12.4,17.4],[19.1,26.8]]:
    south?[[5.9,10.8],[13,17.2]]:
    y>23&&p.every(v=>v[1]>15)?[[22.6,26.5]]:[[7.4,11.65]]
  for(const [low,high] of spans){
    let bounds=clip(clip(p,v=>v[1]-low),v=>high-v[1])
    if(north){
      // Solid brass border around the recessed end glazing. The photographed
      // lower group stops short of the wider right-hand staircase lights.
      bounds=clip(clip(bounds,v=>v[0]+(low>18?29.8:28)),v=>(low>18?-14.1:-14.9)-v[0])
    }
    if(bounds.length<3)continue
    paint(shell,seam,bounds,.012)
    const inner=clip(clip(bounds,v=>v[1]-low-.085),v=>high-.085-v[1])
    if(!inner.length)continue
    const width=north||south?(detail?1.32:2.64):(detail?.57:1.71)
    const positions=inner.map(line),f=Math.floor(Math.min(...positions)/width),l=Math.floor(Math.max(...positions)/width)
    for(let j=f;j<=l;j++){
      const a=j*width+.024,b=(j+1)*width-.024
      const pane=clip(clip(inner,v=>line(v)-a),v=>b-line(v))
      paint(lit,glass[((j%glass.length)+glass.length)%glass.length],pane,.024)
    }
  }
}

export function createKiasma(quality:number){
  return civic('Kiasma',anchor.x,anchor.z,1,0,quality,(shell,lit,detail)=>{
    for(let i=0;i<faces.length;i+=3)
      tri(shell,lit,detail,[vertex(faces[i]),vertex(faces[i+1]),vertex(faces[i+2])])
  })
}
