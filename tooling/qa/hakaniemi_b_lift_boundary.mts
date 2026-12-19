import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {Ground,hydrate} from '../web/core/spatial.js'
import {createBores} from '../web/metro/bore/index.js'
import type {Direction} from "../web/metro/bore/alignment.js"
import {createHakaniemiNorthGeometry} from '../web/metro/east/hakaniemi-north-geometry.js'
import {fitHakaniemiNorthShell,hakaniemiNorthLifts} from '../web/metro/east/hakaniemi-north-fit.js'
import {createStations,type Station} from '../web/metro/stations/index.js'
import type {Point} from '../web/metro/stations/frame.js'

const root=process.argv[2]
assert(root,'usage: node qa/hakaniemi_b_lift_boundary.mjs /path/to/exact/archive')
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const release=readFileSync(resolve(root,'release.json')),pin=hash(release)
assert.equal(pin,'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
const inventory=JSON.parse(release.toString()) as Record<string,string>
function read(name:string){
  const bytes=readFileSync(resolve(root,'city',name))
  assert.equal(hash(bytes),inventory[name],name)
  return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
}
const data=read('metro.rc') as {stations:Station[];directions:Direction[];week:string}
assert.equal(data.week,'2026-12-14')
const station=data.stations.find(s=>s.id==='1000105')!
assert.equal(station.platform[0][1],-21)
assert.deepEqual(station.entrances.map(e=>e.label),['A','D'])
const fitted=process.argv.includes('--fitted')
const ground=new Ground(read('city.json'),read('paths.rc'))
const shell=new Group(),material=new MeshBasicMaterial({side:DoubleSide})
for(const key of ['0_-7','1_-7']){
  const raw=hydrate(read('tiles/'+key+'.rc')),tile=await fitHakaniemiNorthShell(raw,fitted)
  ground.tiles.set(tile.key,tile)
  for(const b of tile.buildings){
    const tri=b.renderTri??b.tri
    const positions=Float32Array.from(tri,(n,i)=>n*.01+(i%3===0?tile.x+96:i%3===2?tile.z+96:0))
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(positions,3))
    const m=new Mesh(g,material)
    m.name=b.id
    shell.add(m)
  }
}
// Only raster artwork is replaced; all arch, station, room and tunnel
// geometry uses the exact game factories with the released tapes.
const noop=()=>{}
const draw=new Proxy({createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),
  createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),
  measureText:()=>({width:12})},{get:(a,k)=>Reflect.get(a,k)??noop})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>draw})},configurable:true})
const hall=createHakaniemiNorthGeometry('high',fitted)
const deck=createStations([station],'high',false,data.stations)
const bores=createBores(data.directions,data.stations,'high')
const world=new Group()
world.add(shell,hall.group,deck.group,bores.group)
world.updateMatrixWorld(true)
const round=(n:number)=>+n.toFixed(4)
const moveY=(p:Point,h:number):Point=>[p[0],p[1]+h,p[2]]
function cast(a:Point,b:Point,objects:readonly Group[]){
  const p=new Vector3(...a),q=new Vector3(...b),d=q.clone().sub(p).normalize()
  return new Raycaster(p,d,.004,p.distanceTo(q)-.004).intersectObjects([...objects],true)
    .map(i=>({at:i.point.toArray().map(round),distance:round(i.distance),mesh:i.object.name||i.object.parent?.name}))
    .filter((p,i,l)=>i===0||(Math.abs(p.distance-l[i-1].distance)>.002||p.mesh!==l[i-1].mesh)).slice(0,8)
}
function body(name:string,a:Point,b:Point,groups:readonly Group[]){
  const len=Math.hypot(b[0]-a[0],b[2]-a[2]),dx=(b[0]-a[0])/len,dz=(b[2]-a[2])/len
  return {name,a,b,rays:[-.24,0,.24].flatMap(w=>[.34,1.04,1.67].map(h=>{
    const f=(p:Point):Point=>[p[0]-w*dz,p[1]+h,p[2]+w*dx]
    return {w,h,hit:cast(f(a),f(b),groups)}
  }))}
}
const y0=5.92,y1=.660,y3=-21
const upperRoute:Point[]=[[217.17,y0,-1273.04],[217.26,y0,-1274.41],[218.82,y0,-1275.27],
  [220.22,y0,-1277.378],[220.134,y0,-1278.938]]
const transfer:Point[]=[[220.134,y1,-1278.938],[220.108,y1,-1280.442],[222.406,y1,-1281.744],
  [222.543,y1,-1279.037]]
const lower:Point[]=[[222.543,y3,-1279.037],[222.696,y3,-1276.073],[224.522,y3,-1276.15],
  [224.83,y3,-1273.05],[225.0,y3,-1268.5],[225.3,y3,-1266.8]]
const sample=(p:Point)=>{
  const [x,y,z]=p,g=ground.surface(x,z,y)
  const native=cast(moveY(p,3.05),moveY(p,-.22),[deck.group,bores.group])
  return {p,ground:[round(g.y),g.kind,g.blocked],authoredFloor:hall.contact.floor(p,x,z),
    nearbyNativeFloor:native,room:hall.contains(p)}
}
const paths=[{name:'B upper vestibule (not a second street entrance)',p:upperRoute,groups:[shell,hall.group]},
  {name:'Same K1 transfer to western deep shaft',p:transfer,groups:[hall.group]},
  {name:'Direct lower transverse gallery to the old island',p:lower,groups:[deck.group,bores.group]}]
const sections=paths.map(({name,p,groups})=>({name,support:p.map(sample),body:p.slice(1).map((to,i)=>body(name,p[i],to,groups))}))
const shaftTests=hakaniemiNorthLifts.map(q=>({id:q.id,from:q.from,to:q.to,
  top:sample([q.x,q.from,q.z]),bottom:sample([q.x,q.to,q.z]),
  topDoor:cast([q.x,q.from+1.6,q.z+(q.travel==='street-hall'?2:-2)],[q.x,q.from+1.6,q.z],[shell,hall.group]),
  shellFloors:cast([q.x,q.from+2.5,q.z],[q.x,q.to-.15,q.z],[shell,hall.group,deck.group,bores.group])}))
const rails=data.directions.map(t=>({id:t.id,closest:lower.slice(0,-1).map(p=>{
  const s=t.points.reduce((u,v)=>Math.hypot(p[0]-v[1],p[2]-v[3])<Math.hypot(p[0]-u[1],p[2]-u[3])?v:u)
  return {point:p,centre:[s[1],s[2],s[3]],axisDistance:round(Math.hypot(p[0]-s[1],p[2]-s[3]))}
})}))
console.log(JSON.stringify({pin,fitted,shaCity:inventory['city.json'],operatingWeek:data.week,sections,shaftTests,rails},null,2))
hall.dispose();deck.dispose();bores.dispose()
for(const o of shell.children)if(o instanceof Mesh)o.geometry.dispose()
material.dispose()
