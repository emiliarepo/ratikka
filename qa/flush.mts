// Find places where two colours of one model lie less than a real gap apart and both show.
// They fight for the same pixels: the ring of a Metro door button sat exactly in its door leaf.
//   node qa/flush.mjs            every vehicle
//   node qa/flush.mjs m300 artic
import {pathToFileURL} from 'node:url'
import {Color,InstancedMesh,Mesh,Ray,Triangle,Vector3,type Material,type Object3D} from 'three'
import {createMetroTrain} from '../web/vehicles/m300/index.js'
import {createTram as createArtic} from '../web/vehicles/artic/index.js'
import {createTram as createSparakoff} from '../web/vehicles/sparakoff/index.js'
import {createTrain} from '../web/vehicles/commuter/index.js'
import {createValmet} from '../web/vehicles/valmet/index.js'
import {createX34} from '../web/vehicles/x34/index.js'
import type {MetroStock} from '../web/vehicles/metro-stock.js'

type Corners=readonly [Vector3,Vector3,Vector3]
type Face={p:Corners,n:Vector3,d:number,min:Vector3,max:Vector3,material:Material,ink?:readonly [Color,Color,Color]}
export type Spot={at:Vector3,normal:Vector3,gapM:number,areaM2:number,colors:string}

const CELL=.25,INDOORS=3
const key=(x:number,y:number,z:number)=>x+','+y+','+z
const cell=(v:number)=>Math.floor(v/CELL)

function facesOf(root:Object3D){
  const faces:Face[]=[]
  root.updateWorldMatrix(true,true)
  root.traverseVisible(o=>{
    if(!(o instanceof Mesh)||o instanceof InstancedMesh)return
    const mesh:Mesh=o,material=Array.isArray(mesh.material)?mesh.material[0]:mesh.material
    if(!material.visible||material.transparent||!material.depthWrite)return
    const {index,drawRange}=mesh.geometry
    const pos=mesh.geometry.getAttribute('position'),color=mesh.geometry.getAttribute('color')
    const end=Math.min((index??pos).count,drawRange.start+drawRange.count)
    // Metro doors move by morphs.
    const corner=(k:number)=>mesh.getVertexPosition(k,new Vector3()).applyMatrix4(mesh.matrixWorld)
    const ink=(k:number)=>new Color(color.getX(k),color.getY(k),color.getZ(k))
    for(let k=drawRange.start;k+2<end;k+=3){
      const [i,j,l]=index?[index.getX(k),index.getX(k+1),index.getX(k+2)]:[k,k+1,k+2]
      const p:Corners=[corner(i),corner(j),corner(l)]
      const n=Triangle.getNormal(...p,new Vector3())
      if(!n.lengthSq())continue
      faces.push({p,n,d:n.dot(p[0]),material,ink:color?[ink(i),ink(j),ink(l)]:undefined,
        min:p[0].clone().min(p[1]).min(p[2]),max:p[0].clone().max(p[1]).max(p[2])})
    }
  })
  return faces
}

function shared(a:Face,b:Face){
  let poly:Vector3[]=[...b.p]
  for(let i=0;i<3&&poly.length>2;i++){
    const inward=a.n.clone().cross(a.p[(i+1)%3].clone().sub(a.p[i]))
    const d=poly.map(p=>inward.dot(p.clone().sub(a.p[i])))
    poly=poly.flatMap((p,j)=>{
      const k=(j+1)%poly.length
      const cut=(d[j]>=0)!==(d[k]>=0)?[p.clone().lerp(poly[k],d[j]/(d[j]-d[k]))]:[]
      return d[j]>=0?[p,...cut]:cut
    })
  }
  if(poly.length<3)return
  let areaM2=0
  for(let i=2;i<poly.length;i++)areaM2+=poly[i-1].clone().sub(poly[0]).cross(poly[i].clone().sub(poly[0])).length()/2
  return {areaM2,at:poly.reduce((sum,p)=>sum.add(p),new Vector3()).divideScalar(poly.length)}
}

function colorAt({p,ink}:Face,at:Vector3){
  const w=ink&&Triangle.getBarycoord(at,...p,new Vector3())
  if(!w)return
  const [a,b,c]=ink
  return new Color(a.r*w.x+b.r*w.y+c.r*w.z,a.g*w.x+b.g*w.y+c.g*w.z,a.b*w.x+b.b*w.y+c.b*w.z)
}

/** Every spot where two colours show less than `gapM` apart, summed over cells of 25 cm. */
export function flush(root:Object3D,gapM=.0011):Spot[]{
  const faces=facesOf(root),cells=new Map<string,Face[]>(),planes=new Map<string,Face[]>()
  for(const f of faces){
    const facing=f.n.toArray().map(v=>Math.round(v*50)||0).join()
    const plane=planes.get(facing)
    if(plane)plane.push(f)
    else planes.set(facing,[f])
    for(let x=cell(f.min.x);x<=cell(f.max.x);x++)for(let y=cell(f.min.y);y<=cell(f.max.y);y++)for(let z=cell(f.min.z);z<=cell(f.max.z);z++){
      const k=key(x,y,z),list=cells.get(k)
      if(list)list.push(f)
      else cells.set(k,[f])
    }
  }
  const hit=new Vector3()
  // Open space ahead, or the front of something at a distance. The back of a face means that the spot is inside a solid.
  function shows(at:Vector3,n:Vector3,gap:number){
    const ray=new Ray(at.clone().addScaledVector(n,gap+2e-5),n),seen=new Set<Face>()
    let near=INDOORS,front=true
    for(let t=0;t<near+CELL;t+=CELL/2){
      const p=ray.at(t,new Vector3())
      for(const f of cells.get(key(cell(p.x),cell(p.y),cell(p.z)))??[]){
        if(seen.has(f))continue
        seen.add(f)
        if(!ray.intersectTriangle(...f.p,false,hit))continue
        const away=hit.distanceTo(ray.origin)
        if(away<near-1e-6){
          near=away
          front=f.n.dot(n)<0
        }else if(away<near+1e-6)front||=f.n.dot(n)<0
      }
    }
    return front&&near>.05
  }
  const spots=new Map<string,Spot>()
  for(const plane of planes.values()){
    plane.sort((a,b)=>a.d-b.d)
    for(const [i,a] of plane.entries())for(let j=i+1;j<plane.length;j++){
      const b=plane[j]
      // Faces that are not quite parallel can be close at one end only, so look a little further than the gap.
      if(b.d-a.d>gapM+.02)break
      if(b.min.x>a.max.x||a.min.x>b.max.x)if(Math.abs(a.n.x)<.999)continue
      if(b.min.y>a.max.y||a.min.y>b.max.y)if(Math.abs(a.n.y)<.999)continue
      if(b.min.z>a.max.z||a.min.z>b.max.z)if(Math.abs(a.n.z)<.999)continue
      if(a.n.dot(b.n)<.99999)continue
      const gap=Math.max(...b.p.map(p=>Math.abs(a.n.dot(p)-a.d)))
      if(gap>gapM)continue
      const both=shared(a,b)
      if(!both||both.areaM2<1e-5)continue
      const {at,areaM2}=both,one=colorAt(a,at),two=colorAt(b,at)
      if(a.material===b.material&&one&&two&&Math.max(Math.abs(one.r-two.r),Math.abs(one.g-two.g),Math.abs(one.b-two.b))<.012)continue
      // Nobody sees the underside of a door or a step.
      if(a.n.y<-.9&&at.y<1.2)continue
      if(!shows(at,a.n,gap))continue
      const colors=[one?.getHexString()??a.material.name,two?.getHexString()??b.material.name].sort().join(' on ')
      const k=[cell(at.x),cell(at.y),cell(at.z),a.n.toArray().map(Math.round)].join()
      const spot=spots.get(k)
      if(spot){
        spot.areaM2+=areaM2
        spot.gapM=Math.min(spot.gapM,gap)
      }else spots.set(k,{at,normal:a.n,gapM:gap,areaM2,colors})
    }
  }
  return [...spots.values()].sort((a,b)=>b.areaM2-a.areaM2)
}

const straight={pose:(s:number)=>({x:s,y:0,z:0,tx:1,tz:0})}
type Vehicle={roots:readonly Object3D[],open:(doors:number)=>void}
function metro(stock:MetroStock):Vehicle{
  const train=createMetroTrain({stock})
  return {roots:[train.group],open:doors=>{train.update(straight,0,doors)}}
}
const tram=(car:{sections:readonly {group:Object3D}[],update:(frame:{doors:number,doorSide:1})=>unknown}):Vehicle=>
  ({roots:car.sections.map(s=>s.group),open:doors=>{car.update({doors,doorSide:1})}})
const vehicles:Record<string,()=>Vehicle>={
  m300:()=>metro('M300'),m200:()=>metro('M200'),m100:()=>metro('M100'),
  artic:()=>tram(createArtic()),valmet:()=>tram(createValmet()),x34:()=>tram(createX34()),
  sparakoff:()=>{const car=createSparakoff();return {roots:[car.group],open(){}}},
  sm5:()=>{const car=createTrain({stock:'sm5'});return {roots:[car.group],open:doors=>{car.update({doors,side:1})}}},
}
export const vehicleNames=Object.keys(vehicles)

/** The vehicles are drawn without a page, so their pictures go to a canvas that only listens. */
export function offPage<A>(draw:()=>A,fillText:(text:string,x:number,y:number,width?:number)=>void=()=>{}){
  const gradient=()=>({addColorStop(){}})
  const context=new Proxy({measureText:()=>({width:100}),fillText,createLinearGradient:gradient,createRadialGradient:gradient},{
    get:(target,k)=>Reflect.get(target,k)??(()=>{}),
  })
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  try{return draw()}
  finally{Reflect.deleteProperty(globalThis,'document')}
}
export const flushOn=(name:string)=>offPage(()=>{
  // One side opens and the other stays shut. An open door shows edges that a shut one hides.
  const {roots,open}=vehicles[name](),worst=new Map<string,Spot>()
  for(const doors of [.5,1]){
    open(doors)
    for(const spot of roots.flatMap(root=>flush(root))){
      const k=[...spot.at.toArray(),...spot.normal.toArray()].map(v=>v.toFixed(2)).join()
      if((worst.get(k)?.areaM2??0)<spot.areaM2)worst.set(k,spot)
    }
  }
  return [...worst.values()].sort((a,b)=>b.areaM2-a.areaM2)
})

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const names=process.argv.slice(2)
  for(const name of names.length?names:vehicleNames){
    const spots=flushOn(name)
    console.log(`${name}: ${spots.length} spots`)
    for(const {at,normal,gapM,areaM2,colors} of spots.slice(0,20))
      console.log(`  ${(areaM2*1e4).toFixed(1)} cm2, ${(gapM*1000).toFixed(2)} mm apart, ${colors}, at ${at.toArray().map(v=>v.toFixed(2))}, facing ${normal.toArray().map(v=>v.toFixed(1))}`)
  }
}
