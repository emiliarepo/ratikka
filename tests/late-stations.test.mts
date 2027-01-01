import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {Mesh,Scene,type BufferAttribute,type Group,type InterleavedBufferAttribute} from 'three'
import {record} from '../web/core/rc.js'
import {complete} from '../web/core/works.js'
import {Ground,SIZE} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {readHoles} from '../web/town/ground/holes.js'
import {cityFiles} from '../web/stations/metro/admission/release.js'
import {activateReleasedEast,nativeStreetPair} from '../web/stations/metro/admission/contract.js'
import {bindNativeStreetDoors,nativeStreetAdmission,type NativeStreetDoor} from '../web/stations/metro/admission/native-activation.js'
import {extendNativeStreetRenderers,registerNativeStreetRenderers,stagedNativeStreetRenderer} from '../web/stations/metro/admission/native-renderer.js'
import {stationsAhead,wholeMapNativeStreetRelease} from '../web/stations/metro/admission/whole-map-native-roster.js'
import {StreetPortals,type StreetPortal} from '../web/stations/parts/access/street-portal.js'
import {comingDoors} from '../web/stations/metro/admission/coming-doors.js'
import {mountedNativeStreetEntry} from '../web/stations/metro/admission/native-room-owners.js'
import {stationsAt,stationsBeside,stationsWithin} from '../web/scene/beside.js'
import {archivedFiles} from '../web/scene/west-extension.js'
import {buffer,read,readTile,release} from './fixtures/baseline.mjs'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'

const KULOSAARI='1000108',CENTRAL='1000103',UNIVERSITY='1000104',TAPIOLA='2000103'
const appSource='d808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7'
const revision='2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'
// The signs of Keilaniemi are painted on a canvas.
globalThis.document=withStationCanvas(()=>document)
const everywhere=[-1e5,-1e5,1e5,1e5] as const

async function roster(wanted?:(station:string)=>boolean){
  const {regional:terrain}=await cityFiles(release!,appSource,buffer)
  assert.ok(terrain)
  const files=await archivedFiles(terrain.checked),paths=read('paths.rc'),scene=new Scene()
  assert.ok(record(paths)&&record(paths.routes))
  const surfaceKeys=new Set(Object.keys(paths.routes)),metro=await activateReleasedEast(files)
  const {contract,prepare}=wholeMapNativeStreetRelease,stamp={revision,appSource}
  const doors=nativeStreetAdmission(stamp,nativeStreetPair(metro),contract,metro.stations)
  assert.ok(doors&&prepare)
  const ground=new Ground(terrain.city,paths,section)
  const ready=await prepare({metro,terrain,files,scene,footing:ground,surfaceKeys,wanted})
  const first=await ready.buildCooperatively!(async()=>{},'light',metro.stations,{vuorikatuCover:true},doors)
  assert.deepEqual([...ready.unavailable],[])
  return {ready,first,doors,metro,scene,stamp,contract,surfaceKeys,ground}
}
/** Everything that is drawn of a station. */
function drawn(group:Group){
  const sum=createHash('sha256')
  group.updateMatrixWorld(true)
  group.traverse(o=>{
    sum.update(o.name+o.visible+o.matrixWorld.elements.join())
    if(!(o instanceof Mesh))return
    const {attributes,index}=o.geometry as {attributes:Record<string,BufferAttribute|InterleavedBufferAttribute>;index:BufferAttribute|null}
    for(const key of Object.keys(attributes).sort()){
      const {array}=attributes[key]
      sum.update(key).update(new Uint8Array(array.buffer,array.byteOffset,array.byteLength))
    }
    if(index)sum.update(new Uint8Array(index.array.buffer,index.array.byteOffset,index.array.byteLength))
  })
  return sum.digest('hex')
}
const ids=(doors:readonly NativeStreetDoor[],entry:string)=>new Set(doors.filter(d=>d.entry===entry).map(d=>d.entrance))
const sorted=(doors:readonly StreetPortal[])=>[...doors].sort((a,b)=>a.entrance<b.entrance?-1:1)
const curved=(text:string)=>complete(readHoles(text,everywhere)).rest

test('a station that is built later is the same one',{skip:!release},async()=>{
  const all=await roster(),some=await roster(station=>station===CENTRAL||station===UNIVERSITY)
  assert.deepEqual([...all.ready.waiting!],[])
  assert.deepEqual(new Set(some.first.map(d=>d.station)),new Set([CENTRAL,UNIVERSITY,KULOSAARI]))
  const {ready,metro,scene,doors,stamp,contract,surfaceKeys}=some,late=doors.filter(d=>ready.waiting!.has(d.station))
  const allowed=new Set(metro.stations.map(s=>s.id))
  const portals=new StreetPortals(bindNativeStreetDoors(doors.filter(d=>!ready.waiting!.has(d.station)),some.first),allowed,surfaceKeys)
  assert.ok(registerNativeStreetRenderers(portals,scene,metro,stamp,contract,new Map(late.map(d=>[d.entrance,'not built yet']))))
  for(const pick of [()=>['1000106'],()=>ready.waiting!]){
    const stations=new Set(pick()),made=await ready.later!(async()=>{},stations)
    assert.deepEqual([...ready.unavailable],[])
    assert.deepEqual(new Set(made.map(d=>d.station)),stations)
    extendNativeStreetRenderers(portals,made)
    assert.ok(portals.add(made).length)
  }
  assert.deepEqual([...ready.waiting!],[])
  const whole=sorted(all.first),grown=sorted(portals.doors)
  assert.deepEqual(grown.map(d=>d.entrance),whole.map(d=>d.entrance))
  for(const [i,door] of whole.entries()){
    assert.equal(drawn(grown[i].group),drawn(door.group),door.station+' '+door.label)
    assert.equal(grown[i].seaCut?.(),door.seaCut?.())
    const role=doors.find(d=>d.entrance===door.entrance)!.renderer
    if(role)assert.ok(stagedNativeStreetRenderer(portals,scene,metro,grown[i],role))
  }
  assert.throws(()=>portals.add([grown[0]]),/overlapping/)
  // The map shows the same ways in before and after.
  const open=new StreetPortals(all.first,allowed,surfaceKeys,ids(doors,'exit-only'),ids(doors,'geometry-only'))
  all.scene.add(...open.components.map(d=>d.group))
  registerNativeStreetRenderers(open,all.scene,all.metro,stamp,contract)
  const shown=open.mapPoints([]).filter(p=>p.station!==KULOSAARI&&(p.station===TAPIOLA||mountedNativeStreetEntry(open,all.scene,all.metro,p.entrance)))
  const order=(a:{entrance:string},b:{entrance:string})=>a.entrance<b.entrance?-1:1
  assert.deepEqual(comingDoors(doors.filter(d=>d.station!==KULOSAARI)).sort(order),shown.sort(order))
})

test('the city knows enough of a station that is not built yet',{skip:!release},async()=>{
  const {first,doors,ground}=await roster(),components=new StreetPortals(first,new Set(first.map(d=>d.station)),new Set(first.map(d=>d.surfaceKey))).components
  for(const station of new Set(first.map(d=>d.station))){
    if(station===KULOSAARI)continue
    const own=components.filter(d=>d.station===station),ahead=stationsAhead[station]
    assert.deepEqual(new Set(ahead?.parts),new Set(own.flatMap(d=>d.parts??[])),station)
    assert.equal(curved(ahead?.sea?.()??''),curved(own.map(d=>d.seaCut?.()??'').join('')),station)
  }
  // A tile asks only the stations close to it.
  for(const key of ground.keys){
    const [i,k]=key.split('_').map(Number),x=i*SIZE,z=k*SIZE,near=stationsAt({x,z},SIZE,doors)
    for(const d of components)if(!near.has(d.station)){
      assert.equal(d.terrainCut(x,z,SIZE),'',d.station+' '+d.label+' cuts tile '+key)
      assert.equal(d.nearTerrainFragment?.(x,z,SIZE)??'','',d.station+' '+d.label+' changes tile '+key)
    }
    const around=doors.filter(({threshold:{point:[a,,b]}})=>Math.hypot(a-x-SIZE/2,b-z-SIZE/2)<480).map(d=>d.station)
    const others=components.filter(d=>d.fitTile&&around.includes(d.station)&&!near.has(d.station))
    if(!others.length)continue
    const tile=readTile(key)
    for(const d of others)assert.equal(await d.fitTile!(tile),tile,d.station+' '+d.label+' fits tile '+key)
  }
})

test('a trip builds the stations beside its line in both directions',()=>{
  const door=(station:string,x:number,z:number)=>({station,threshold:{point:[x,0,z] as const}})
  const straight=(z:number)=>({length:1000,pose:(s:number)=>({x:s,z})}) as unknown as Parameters<typeof stationsBeside>[1][string]
  const doors=[door('near',500,600),door('end',1600,0),door('far',500,700),door('back',500,1500)]
  assert.deepEqual(stationsBeside('12-0',{'12-0':straight(0)},doors),new Set(['near','end']))
  assert.deepEqual(stationsBeside('12-0',{'12-0':straight(0),'12-1':straight(900)},doors),new Set(['near','end','far','back']))
  assert.deepEqual(stationsBeside('99-0',{},doors),new Set())
  assert.deepEqual(stationsWithin({x:500,z:1000},450,doors),['far','near'])
})
