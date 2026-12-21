import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {InstancedMesh,Mesh,Scene,type BufferGeometry,type Group} from 'three'
import {Ground} from '../web/core/spatial.js'
import {record} from '../web/core/rc.js'
import {cityFiles} from '../web/metro/east-access/release.js'
import {activateReleasedEast,decodeEastAsset,nativeStreetPair} from '../web/metro/east-access/contract.js'
import {nativeStreetAdmission,disposeUnadmittedNativeStreet} from '../web/metro/access/native-activation.js'
import {wholeMapNativeStreetRelease} from '../web/metro/access/whole-map-native-roster.js'
import {registerNativeStreetRenderers} from '../web/metro/access/native-renderer.js'
import {sourceKalaStageFit} from '../web/metro/access/native-room-owners.js'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {archivedFiles,westernTracks} from '../web/metro/west-extension.js'
import {prepareEast} from '../web/metro/east-extension.js'
import {withStationCanvas} from '../tests/fixtures/metro-geometry.mjs'

const root=process.argv[2]
assert(root,'Pass the regional V3 directory containing release.json and city/')
const appSource='d808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'
const revision='2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'
const staged=createHash('sha256').update(readFileSync(join(root,'release.json'))).digest('hex')
const release=await cityFiles(staged,appSource,
  async name=>Uint8Array.from(readFileSync(join(root,name==='release.json'?'':'city',name))).buffer)
assert(release.regional)
const terrain=release.regional,files=await archivedFiles(terrain.checked)
const paths=await decodeEastAsset(await terrain.checked('paths.rc'))
assert(record(paths)&&record(paths.routes))
const surfaceKeys=new Set(Object.keys(paths.routes))
const stamp={revision,appSource},location={hostname:'localhost',search:''}
const quality=process.argv[3]==='high'?'high':'light'
const clock=28800
globalThis.document=withStationCanvas(()=>document)

Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true})})

async function roster(defer:boolean){
  const scene=new Scene(),metro=await activateReleasedEast(files)
  const {contract,prepare}=wholeMapNativeStreetRelease
  const admission=nativeStreetAdmission(location,stamp,nativeStreetPair(metro),contract,metro.stations)
  assert(admission.mode==='public'&&prepare)
  const footing=new Ground(terrain.city,paths)
  const ready=await prepare({metro,terrain,files,scene,footing,surfaceKeys})
  const args=[quality,metro.stations,{vuorikatuCover:true},admission.doors] as const
  assert(ready.buildCooperatively)
  const native=defer?await ready.buildCooperatively(async()=>{},...args):ready.build(...args)
  assert.deepEqual([...ready.unavailable],[])
  const west=await westernTracks(metro,await terrain.checked('matinkyla.json'),await terrain.checked('kivenlahti.json'))
  const {scenery,tracks}=await prepareEast({...metro,...west},'both',footing.meta,terrain.checked,defer)
  const doors=[...native,...scenery.doors]
  const registry=new StreetPortals(doors,new Set(tracks.stations.map(s=>s.id)),surfaceKeys)
  assert(registerNativeStreetRenderers(registry,scene,metro,location,stamp,contract,ready.unavailable,scenery.doors)>0)
  assert(sourceKalaStageFit(registry,scene,metro))
  for(const d of registry.components){scene.add(d.group);d.update(clock)}
  return {registry,obstacles:scenery.obstacles,dispose(){disposeUnadmittedNativeStreet(doors);ready.dispose()}}
}

// Count unique geometry buffers reachable through the mounted components.
// Textures, JS heap, transient allocations and GPU memory are outside this count.
function geometry(groups:Group[]){
  const buffers=new Set<ArrayBufferLike>(),meshes=new Set<BufferGeometry>()
  let vertices=0
  for(const group of groups)group.traverse(o=>{
    if(!(o instanceof Mesh))return
    const g:BufferGeometry=o.geometry
    meshes.add(g)
    vertices+=g.getAttribute('position').count
    for(const a of Object.values(g.attributes))buffers.add(a.array.buffer)
    if(g.index)buffers.add(g.index.array.buffer)
    if(o instanceof InstancedMesh)buffers.add(o.instanceMatrix.array.buffer)
  })
  return {meshes,vertices,bytes:[...buffers].reduce((n,b)=>n+b.byteLength,0)}
}
function layout(group:Group){
  const hash=createHash('sha256')
  group.updateMatrixWorld(true)
  group.traverse(o=>{
    if(!(o instanceof Mesh))return
    const g:BufferGeometry=o.geometry
    hash.update(JSON.stringify(o.matrixWorld.elements))
    for(const a of [...Object.values(g.attributes),g.index,o instanceof InstancedMesh?o.instanceMatrix:null])
      if(a)hash.update(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength))
  })
  return hash.digest('hex')
}

const eager=await roster(false),mobile=await roster(true)
const {registry}=mobile
const groups=registry.components.map(d=>d.group)
const before=geometry(eager.registry.components.map(d=>d.group)).bytes,cold=geometry(groups).bytes
assert.equal(registry.doors.length,82)
assert.deepEqual(mobile.obstacles,eager.obstacles)
assert.deepEqual(registry.doors.map(d=>d.entrance),eager.registry.doors.map(d=>d.entrance))
const visits=registry.components.filter(d=>d.residency)
assert.equal(visits.length,10)
let maxVisit=cold
for(const d of visits){
  const expected=eager.registry.doors.find(p=>p.entrance===d.entrance)!
  const {group,contact,threshold:{point}}=d
  const [x,,z]=point
  const away={x:50000,z:50000}
  const initial=geometry([group])
  assert(initial.bytes<geometry([expected.group]).bytes)
  const state=()=>[d.terrainCut(),d.seaCut?.(),d.contains(point),contact.floor(point,x,z),contact.canSave?.(point)]
  const baseline=state()
  assert.deepEqual(baseline,[expected.terrainCut(),expected.seaCut?.(),expected.contains(point),
    expected.contact.floor(point,x,z),expected.contact.canSave?.(point)])
  registry.updateInteriors({x,z},clock)
  const first=geometry([group]),hash=layout(group)
  assert.equal(first.vertices,geometry([expected.group]).vertices,d.entrance)
  assert(first.bytes>initial.bytes)
  // REDI splits the shared floor and masonry batches on mobile, changing buffer order.
  if(d.station!=='1000107')assert.equal(hash,layout(expected.group),d.entrance)
  maxVisit=Math.max(maxVisit,geometry(groups).bytes)
  const released=new Set<BufferGeometry>()
  for(const g of first.meshes)if(!initial.meshes.has(g))g.addEventListener('dispose',()=>released.add(g))
  registry.updateInteriors(away,clock)
  assert.equal(released.size,first.meshes.size-initial.meshes.size)
  assert.equal(geometry(groups).bytes,cold)
  assert.deepEqual(state(),baseline)
  registry.updateInteriors({x,z},clock)
  assert.equal(layout(group),hash,d.entrance)
  assert.equal(d.contact,contact)
  assert.deepEqual(state(),baseline)
  registry.updateInteriors(away,clock)
  assert.equal(geometry(groups).bytes,cold)
  console.log(d.station,d.entrance,first.bytes-initial.bytes)
}
assert(cold<before)
console.log({quality,doors:registry.doors.length,before,cold,saved:before-cold,maxVisit,after:geometry(groups).bytes})
mobile.dispose()
eager.dispose()
