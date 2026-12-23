import {pathToFileURL} from 'node:url'
import {BackSide,DoubleSide,InstancedMesh,Matrix4,Mesh,Raycaster,Triangle,Vector3,type Material,type Object3D} from 'three'
import {createValmet} from '../web/vehicles/valmet/index.js'
import {createTuomiokirkko} from '../web/town/landmarks/tuomiokirkko/index.js'
import {createEliel} from '../web/town/landmarks/eliel/index.js'
import {createAsema} from '../web/town/landmarks/asema/index.js'
import {createRedi} from '../web/town/landmarks/redi/index.js'
import {createLaajasalo} from '../web/town/landmarks/laajasalo/index.js'
import {createArabiaCentre,createArabiaFactory} from '../web/town/landmarks/arabianranta/index.js'
import {createSaari} from '../web/town/landmarks/saari/index.js'
import {createTripla} from '../web/town/landmarks/tripla/index.js'
import {createKallio} from '../web/town/landmarks/kallio/index.js'
import {createAteneum} from '../web/town/landmarks/ateneum/index.js'
import {createTeatteri} from '../web/town/landmarks/teatteri/index.js'

const limits={planeM:1e-8,nearM:.001,minAreaM2:1e-10,normalCos:1-1e-10}
type Face={draw:number,instance:number,index:number,p:Vector3[],n:Vector3,min:Vector3,max:Vector3}
type Hit={areaM2:number,gapM:number,point:Vector3,a:Face,b:Face}
type Bucket={pairs:number,pairAreaM2:number,largest:Hit[]}

function faces(root:Object3D){
  const triangles:Face[]=[],draws:{name:string,material:Material,instances:number}[]=[],meshes:Mesh[]=[]
  root.updateWorldMatrix(true,true)
  root.traverseVisible(o=>{
    if(!(o instanceof Mesh))return
    const mesh:Mesh=o
    meshes.push(mesh)
    const g=mesh.geometry,pos=g.getAttribute('position'),index=g.index
    const groups=Array.isArray(mesh.material)?g.groups:[{start:0,count:Infinity,materialIndex:0}]
    const instances=mesh instanceof InstancedMesh?mesh.count:1
    for(const group of groups){
      const material=Array.isArray(mesh.material)?mesh.material[group.materialIndex??0]:mesh.material
      if(!material.visible)continue
      const draw=draws.push({name:o.name,material,instances})-1
      for(let instance=0;instance<instances;instance++){
        const matrix=new Matrix4()
        if(mesh instanceof InstancedMesh)mesh.getMatrixAt(instance,matrix)
        matrix.premultiply(mesh.matrixWorld)
        const reflected=matrix.determinant()<0
        const end=Math.min(group.start+group.count,g.drawRange.start+g.drawRange.count,(index??pos).count)
        for(let k=Math.max(group.start,g.drawRange.start);k+2<end;k+=3){
          const p=[k,k+1,k+2].map(j=>new Vector3().fromBufferAttribute(pos,index?index.getX(j):j).applyMatrix4(matrix))
          const [a,b,c]=p,n=Triangle.getNormal(a,b,c,new Vector3())
          if(!Number.isFinite(n.lengthSq())||p.some(v=>!v.toArray().every(Number.isFinite)))throw Error('Invalid triangle in '+o.name)
          if(!n.lengthSq())continue
          if(reflected)n.negate()
          triangles.push({draw,instance,index:k/3,p,n,min:a.clone().min(b).min(c),max:a.clone().max(b).max(c)})
        }
      }
    }
  })
  return {triangles,draws,meshes}
}

// Clip B to the three inward half-planes of A. Dot the area vector
// with A's normal to measure the projection in square metres.
function intersection(a:Face,b:Face,gapM:number):Hit|undefined{
  let poly=b.p
  for(let i=0;i<3;i++){
    const origin=a.p[i],edge=a.p[(i+1)%3].clone().sub(origin)
    const inward=a.n.clone().cross(edge)
    if(inward.dot(a.p[(i+2)%3].clone().sub(origin))<0)inward.negate()
    const d=poly.map(p=>inward.dot(p.clone().sub(origin))),next:Vector3[]=[]
    for(let j=0;j<poly.length;j++){
      const k=(j+1)%poly.length
      if(d[j]>=0)next.push(poly[j])
      if((d[j]>=0)!==(d[k]>=0))next.push(poly[j].clone().lerp(poly[k],d[j]/(d[j]-d[k])))
    }
    if(next.length<3)return
    poly=next
  }
  let areaM2=0
  for(let i=2;i<poly.length;i++){
    const cross=poly[i-1].clone().sub(poly[0]).cross(poly[i].clone().sub(poly[0]))
    areaM2+=Math.abs(a.n.dot(cross))/2
  }
  if(areaM2<=limits.minAreaM2)return
  const point=poly.reduce((sum,v)=>sum.add(v),new Vector3()).divideScalar(poly.length)
  return {a,b,areaM2,gapM,point}
}

export function audit(root:Object3D){
  const {triangles,draws,meshes}=faces(root)
  const buckets=new Map<string,Bucket>()
  triangles.sort((a,b)=>a.min.x-b.min.x)
  const e=limits.nearM
  // Nearly all pairs end at their boxes, so those are in one plain list. Sweep along the axis on which the
  // triangles are shortest: a long floor overlaps everything above it on the others.
  const total=[0,0,0]
  for(const {min,max} of triangles){
    total[0]+=max.x-min.x
    total[1]+=max.y-min.y
    total[2]+=max.z-min.z
  }
  const spans=(['x','y','z'] as const).map((axis,k)=>total[k]/(triangles.reduce((far,f)=>Math.max(far,f.max[axis]),-Infinity)-
    triangles.reduce((far,f)=>Math.min(far,f.min[axis]),Infinity)||1e-9))
  const s=spans.indexOf(Math.min(...spans)),u=(s+1)%3,v=(s+2)%3
  const rank=triangles.map((f,i)=>[f.min.getComponent(s),i]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(([,i])=>i)
  const boxes=new Float64Array(triangles.length*6)
  for(const [i,r] of rank.entries()){
    const {min,max}=triangles[r]
    boxes.set([min.getComponent(s),min.getComponent(u),min.getComponent(v),max.getComponent(s),max.getComponent(u),max.getComponent(v)],i*6)
  }
  for(const [i,first] of rank.entries()){
    const [,u0,v0,s1,u1,v1]=[...boxes.subarray(i*6,i*6+6)]
    for(let j=i+1,k=j*6;j<rank.length;j++,k+=6){
      if(boxes[k]>s1+e)break
      if(u1+e<boxes[k+1]||boxes[k+4]+e<u0||v1+e<boxes[k+2]||boxes[k+5]+e<v0)continue
      const a=triangles[Math.min(first,rank[j])],b=triangles[Math.max(first,rank[j])]
      const dot=a.n.dot(b.n)
      if(Math.abs(dot)<limits.normalCos)continue
      const gapM=Math.max(...b.p.map(p=>Math.abs(a.n.dot(p.clone().sub(a.p[0])))),
        ...a.p.map(p=>Math.abs(b.n.dot(p.clone().sub(b.p[0])))))
      if(gapM>e)continue
      const hit=intersection(a,b,gapM)
      if(!hit)continue
      const key=[gapM<=limits.planeM?'coincident':'near',a.draw!==b.draw?'cross':a.instance!==b.instance?'instances':'within',dot<0?'opposite':'same'].join('/')
      const bucket:Bucket=buckets.get(key)??{pairs:0,pairAreaM2:0,largest:[]}
      bucket.pairs++
      bucket.pairAreaM2+=hit.areaM2
      bucket.largest.push(hit)
      bucket.largest.sort((x,y)=>y.areaM2-x.areaM2)
      if(bucket.largest.length>5)bucket.largest.pop()
      buckets.set(key,bucket)
    }
  }
  function example({a,b,areaM2,gapM,point}:Hit){
    const openNormals=[]
    for(const sign of [1,-1]){
      const direction=a.n.clone().multiplyScalar(sign)
      if(![a,b].every(f=>{
        const {side}=draws[f.draw].material
        return side===DoubleSide||(side===BackSide? -1:1)*direction.dot(f.n)>0
      }))continue
      const ray=new Raycaster(point.clone().addScaledVector(direction,1000),direction.clone().negate(),0,1000-limits.nearM)
      if(!ray.intersectObjects(meshes,false).some(h=>{
        const mesh=h.object
        if(!(mesh instanceof Mesh))return false
        const m:Material|Material[]=mesh.material
        const mat=Array.isArray(m)?m[h.face?.materialIndex??0]:m
        return mat.visible&&!mat.transparent&&mat.depthWrite
      }))openNormals.push(direction.toArray())
    }
    return {areaM2,gapM,point:point.toArray(),openNormals,faces:[a,b].map(f=>[f.draw,f.index,f.instance])}
  }
  return {triangles:triangles.length,draws:draws.map(({name,material:m,instances})=>({name,instances,type:m.type,side:m.side,
    transparent:m.transparent,depthWrite:m.depthWrite,polygonOffset:m.polygonOffset})),
    overlaps:Object.fromEntries(Array.from(buckets,([key,b])=>[key,{...b,largest:b.largest.map(example)}]))}
}

function withCanvas(build:()=>Object3D){
  const context=new Proxy({measureText:()=>({width:100})}, {get:(target,key)=>Reflect.get(target,key)??(()=>{})})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  try{return build()}
  finally{Reflect.deleteProperty(globalThis,'document')}
}
const sites=new Map<string,()=>Object3D>([
  ['eliel',()=>withCanvas(()=>createEliel([]).group)],
  ['valmet',()=>withCanvas(()=>createValmet().sections[0].group)],['cathedral',()=>createTuomiokirkko(2).group],['asema',()=>createAsema().group],
  ['laajasalo',()=>createLaajasalo(2).group],['arabia',()=>createArabiaFactory(2).group],['arabia-centre',()=>createArabiaCentre(2).group],
  ['redi',()=>createRedi().group],['saari',()=>createSaari(2).group],['tripla',()=>createTripla().group],
  ['kallio',()=>createKallio().group],['ateneum',()=>withCanvas(()=>createAteneum().group)],['teatteri',()=>withCanvas(()=>createTeatteri().group)],
])
export const auditedSites=[...sites.keys()]
export function auditSite(name:string){
  const build=sites.get(name)
  if(!build)throw Error('Unknown site '+name)
  return audit(build())
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2)
  const results=Object.fromEntries((args.length?args:[...sites.keys()]).map(name=>[name,auditSite(name)]))
  console.log(JSON.stringify({version:1,limits,sites:results},null,2))
}
