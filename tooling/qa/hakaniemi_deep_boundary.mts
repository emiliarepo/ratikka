import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Box3,Mesh,Raycaster,Vector3} from 'three'
import {createM300} from '../web/metro/m300/index.js'
import {createBores} from '../web/metro/bore/index.js'
import {createStations,type Station} from '../web/metro/stations/index.js'
import type {Direction} from '../web/metro/bore/alignment.js'
import type {Point} from '../web/metro/stations/frame.js'

const root=process.argv[2]
assert(root,'usage: node qa/hakaniemi_deep_boundary.mjs /exact/compact/archive')
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex'),read=(p:string)=>readFileSync(resolve(root,p))
const mf=read('release.json')
const pin=hash(mf)
assert.equal(pin,'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
const files=JSON.parse(mf.toString()) as Record<string,string>
const bytes=read('city/metro.rc')
assert.equal(hash(bytes),files['metro.rc'])
const d=JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString()) as {
  week:string;stations:Station[];directions:Direction[];train:{width:number;height:number}}
const station=d.stations.find(s=>s.id==='1000105')!
assert(station&&station.platform.every(p=>p[1]===-21))
const noop=()=>{}
const canvas=new Proxy({createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),
  createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),
  measureText:()=>({width:12})},{get:(o,k)=>Reflect.get(o,k)??noop})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>canvas})},configurable:true})
const deck=createStations([station],'high',false,d.stations)
const bore=createBores(d.directions,d.stations,'high')
const groups=[deck.group,bore.group]
for(const g of groups)g.updateMatrixWorld(true)
const f=(v:number)=>+v.toFixed(4)
const inCandidateCut=({x,y,z}:Vector3)=>x>222.62&&x<226.88&&z>-1270.11&&z<-1267.79&&y>-20.955&&y<-17.70
function cast(a:Point,b:Point,cut=false){
  const p=new Vector3(...a),q=new Vector3(...b),delta=q.clone().sub(p)
  const ray=new Raycaster(p,delta.clone().normalize(),.005,delta.length()-.005)
  return groups.flatMap((g,i)=>ray.intersectObject(g,true)
    .filter(hit=>!(i===0&&cut&&inCandidateCut(hit.point))) .map(h=>({kind:i?'bore':'deck',at:h.point.toArray().map(f)})))
}
const height=-21
const segments:readonly [Point,Point][]=[
  [[222.543,height,-1277.93],[222.69,height,-1276.04]],
  [[224.369,height,-1277.99],[224.522,height,-1276.13]],
  [[220.9,height,-1276.0],[228.12,height,-1276.30]],
  [[224.51,height,-1276.14],[224.82,height,-1274.1]],
  [[224.82,height,-1274.10],[224.87,height,-1270.29]],
  [[224.87,height,-1270.29],[224.89,height,-1268.48]],
  [[224.89,height,-1268.48],[225.05,height,-1265.7]],
]
const physicalSegments=segments.map(([a,b])=>{
  const [dx,dz]=[b[0]-a[0],b[2]-a[2]],m=Math.hypot(dx,dz)
  const samples=[-.29,0,.29].flatMap(w=>[.32,1.06,1.68,2.13].map(h=>{
    const offset=(p:Point):Point=>[p[0]-w*dz/m,p[1]+h,p[2]+w*dx/m]
    return {w,h,raw:cast(offset(a),offset(b)),withCandidateStationCut:cast(offset(a),offset(b),true)}
  }))
  const foot=(p:Point)=>cast([p[0],p[1]+.25,p[2]],[p[0],p[1]-.25,p[2]])
  return {a,b,samples,nativeFoot:[foot(a),foot(b)]}
})
const nominalBoxes=[
  {name:'western deep shaft',min:[221.68,-21.10,-1280.13],max:[223.405,3.08,-1277.94]},
  {name:'eastern deep shaft',min:[223.50,-21.10,-1280.21],max:[225.24,3.08,-1277.99]},
  {name:'mapped transverse gallery',min:[220.74,-21.10,-1278.16],max:[228.55,-18.04,-1274.94]},
  {name:'packed island central extension',min:[222.66,-21.10,-1275.04],max:[226.84,-17.71,-1269.100]},
]
const boxRows=nominalBoxes.map(r=>({...r,box:new Box3(new Vector3(...r.min),new Vector3(...r.max))}))
const lowerRail=d.directions.map(direction=>{
  const samples=direction.points
  const pose=(s:number)=>{
    const i=samples.findIndex(p=>p[0]>=s)
    assert(i>0)
    const [a,x,y,z]=samples[i-1],[b,u,v,w]=samples[i],t=(s-a)/(b-a),len=Math.hypot(u-x,w-z)
    return {x:x+(u-x)*t,y:y+(v-y)*t,z:z+(w-z)*t,tx:(u-x)/len,tz:(w-z)/len}
  }
  const local=samples.filter(([,x,y,z])=>x>208&&x<242&&y<-20&&z>-1290&&z<-1258)
  assert(local.length>10)
  const at=local.reduce((p,q)=>Math.abs(p[3]+1276.2)<Math.abs(q[3]+1276.2)?p:q)[0]
  const m=createM300({detail:'far'})
  let min=Infinity,count=0
  const intersections:Record<string,{s:number;lo:number[];hi:number[]}>={}
  const sample=Array.from({length:151},(_,i)=>at-150+2*i)
  for(const s of sample){
    m.update({pose},s);m.group.updateMatrixWorld(true)
    m.group.traverse(o=>{
      if(!(o instanceof Mesh)||!o.visible)return
      const box=(o.geometry.boundingBox??(o.geometry.computeBoundingBox(),o.geometry.boundingBox))?.clone().applyMatrix4(o.matrixWorld)
      if(!box||box.min.z>-1269.0||box.max.z<-1281.0||box.min.y>-17.6||box.max.y<-21.10)return
      count++
      for(const q of boxRows){
        if(q.box.max.z<box.min.z||q.box.min.z>box.max.z||q.box.max.y<box.min.y||q.box.min.y>box.max.y)continue
        min=Math.min(min,Math.max(q.box.min.x-box.max.x,box.min.x-q.box.max.x))
        if(q.box.intersectsBox(box))intersections[q.name]??={s:f(s),lo:box.min.toArray().map(f),hi:box.max.toArray().map(f)}
      }
    })
  }
  m.dispose()
  assert(count>150,'sample the actual native alignment')
  assert.deepEqual(intersections,{})
  assert(min>.345,'stock outer mesh clearance to all added volume')
  return {direction:direction.id,samples:sample.length,drawMeshesInRange:count,wallClearance:f(min),intersections}
})
console.log(JSON.stringify({pin,archiveMetro:files['metro.rc'],week:d.week,rawStation:station,nominalBoxes,
  physicalSegments,lowerRail},null,2))
deck.dispose();bore.dispose()
