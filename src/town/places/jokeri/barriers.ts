import {finite,list,record} from '../../../core/rc.js'
import {radius,maxStep} from '../../buildings/walls.js'
import {crossingRows,rows,vertex} from '../../bridges/raised/packed.js'
import type {Vertex} from '../../../render/mesh.js'

type Panel=[Vertex,Vertex,number]
type Edge={x:number,z:number,y:number,u:number,v:number,length:number,slope:number,base:number}
function panel(value:unknown):value is Panel{
  return list(value)&&vertex(value[0])&&vertex(value[1])&&finite(value[2])
}

const cell=(x:number)=>Math.floor(x/8)
const key=(i:number,k:number)=>i+4096*k
function hits(e:Edge,s:number,across:number,feet:number){
  const q=Math.max(0,Math.min(e.length,s))
  return feet+1.8>e.base&&feet<e.y+q*e.slope-.001&&(s-q)**2+across**2<radius**2
}
const halo=radius+maxStep+.001

// Index the actual quads in Vallila's panels, including portal returns.
// Never close a ring across a mouth or an omitted span (e.g. a stair).
export function tunnelBarriers(paths:unknown){
  const grid=new Map<number,Edge[]>()
  for(const d of crossingRows(paths)){
    if(!record(d)||d.lining===undefined)continue
    if(!rows(d.walls,panel))throw Error('Bad tunnel walls')
    for(const [[x,y,z],[b,h,c],base] of d.walls){
      const length=Math.hypot(b-x,c-z)
      // A corrupt coordinate must not create an unbounded bin loop.
      if(![x,z,b,c].every(n=>Number.isSafeInteger(Math.floor(n)))||length>192)
        throw Error('Invalid tunnel panel extent')
      if(!length)continue
      const edge={x,y,z,base,length,u:(b-x)/length,v:(c-z)/length,slope:(h-y)/length}
      for(let i=cell(Math.min(x,b)-halo);i<=cell(Math.max(x,b)+halo);i++){
        for(let k=cell(Math.min(z,c)-halo);k<=cell(Math.max(z,c)+halo);k++){
          const id=key(i,k),bucket=grid.get(id)
          if(bucket)bucket.push(edge)
          else grid.set(id,[edge])
        }
      }
    }
  }
  // Ground subdivides every move to maxStep. A disc cannot pass through a
  // face between samples. Test the closest approach to both ends as well
  // so even a glancing pass round a jamb respects the walking radius.
  return (x:number,z:number,y:number,dx=0,dz=0,dy=0)=>{
    const edges=grid.get(key(cell(x),cell(z)))
    if(!edges)return false
    for(const e of edges){
      const a=x-e.x,b=z-e.z
      const along=a*e.u+b*e.v,across=a*e.v-b*e.u
      const du=dx*e.u+dz*e.v,dv=dx*e.v-dz*e.u
      if(hits(e,along+du,across+dv,y+dy))return true
      const length2=dx*dx+dz*dz
      if(!length2)continue
      for(let end=0;end<2;end++){
        const t=((end*e.length-along)*du-across*dv)/length2
        if(t>0&&t<1&&hits(e,along+t*du,across+t*dv,y+t*dy))return true
      }
    }
    return false
  }
}
