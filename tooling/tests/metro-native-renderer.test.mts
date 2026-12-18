import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {Scene} from 'three'
import {activateReleasedEast,nativeStreetPair} from '../web/metro/east-access/contract.js'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {registerNativeStreetRenderers,ownsNativeStreetRenderer} from '../web/metro/access/native-renderer.js'
import {createCentralStreetPortals} from '../web/metro/central/street-portals.js'
import {centralRailwayNativeOrigin} from '../web/metro/central/railway-native-depth.js'
import {selectedNativeStreetRelease} from '../web/metro/access/native-release-config.js'
import {disposeUnadmittedNativeStreet,type NativeStreetContract,type NativeStreetDoor,
  type NativeStreetRendererRole} from '../web/metro/access/native-activation.js'

const archive=process.env.RATIKKA_METRO_PRIVATE_PACK
const station='1000103',west='n315279614',east='n315279616'
const role='central-railway-depth'
const ordinary={hostname:'127.0.0.1',search:''}
const rawQa={hostname:'127.0.0.1',search:'?qa&central-street&central-east-k&central-east-l&central-east-j&central-railway-native-depth'}
const packedId='n189437356'
const physical=new Set([packedId,'n2261292458','n1003278927','n315285956','n189440704',west,east])

async function fixture(){
  assert(archive)
  const manifest=readFileSync(join(archive,'release.json'))
  const revision=createHash('sha256').update(manifest).digest('hex')
  assert.equal(revision,'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
  const read=(name:string)=>name==='release.json'?manifest:readFileSync(join(archive,'city',name))
  const appSource=JSON.parse(read('metro-world.rc').toString()).core.appSourceSha256
  const files=await releasedMetroFiles(revision,appSource,async name=>Uint8Array.from(read(name)).buffer)
  assert(files)
  const data=await activateReleasedEast(files)
  const pair=nativeStreetPair(data)!
  assert.equal(pair.revision,revision)
  const doors=createCentralStreetPortals('high',true,true,false,false,false,true,false,true,true)
  assert.deepEqual(new Set(doors.map(d=>d.entrance)),physical)
  const rows:NativeStreetDoor[]=doors.map(d=>({
    entrance:d.entrance,station:d.station,label:d.label,surfaceKey:d.surfaceKey,threshold:d.threshold,
    ...(d.replaces?{replaces:d.replaces}:{}),...(d.supersedes?{supersedes:d.supersedes}:{}),
    ...(d.label==='J'?{renderer:role as NativeStreetRendererRole}:{}),
    owner:d.entrance===packedId?{kind:'packed',packedId}:{kind:'world'},
  }))
  const contract:NativeStreetContract={schema:'ratikka:native-street-contract:v1',world:pair.world,doors:rows}
  return {doors,data,pair,contract,scene:new Scene(),
    portals:new StreetPortals(doors,new Set([station]),new Set(['12-0']))}
}

test('real J leaves obtain the reviewed native renderer only on original Stage, after actual mount',{skip:!archive},async()=>{
  const {doors,data,pair,contract,scene,portals}=await fixture()
  try{
    const a=doors.find(d=>d.entrance===west)!,b=doors.find(d=>d.entrance===east)!
    assert(!selectedNativeStreetRelease.contract.doors.some(d=>d.entrance===west||d.entrance===east))
    assert.equal(registerNativeStreetRenderers(portals,scene,data,ordinary,pair,contract),2)
    assert.equal(ownsNativeStreetRenderer(portals,scene,data,a,role),false)
    for(const d of portals.components)scene.add(d.group)
    for(const leaf of [a,b]){
      assert.equal(centralRailwayNativeOrigin(scene,doors,leaf.entrance,true),leaf)
      assert.equal(centralRailwayNativeOrigin(scene,doors,leaf.entrance,false),undefined)
      assert(ownsNativeStreetRenderer(portals,scene,data,leaf,role))
      assert.equal(ownsNativeStreetRenderer(portals,scene,data,leaf,'central-west-depth'),false)
      assert.equal(ownsNativeStreetRenderer(portals,scene,{...data},leaf,role),false)
      assert.equal(ownsNativeStreetRenderer(portals,new Scene(),data,leaf,role),false)
      assert.equal(ownsNativeStreetRenderer(portals,scene,data,{...leaf},role),false)
    }
    const clone=new StreetPortals(doors,new Set([station]),new Set(['12-0']))
    assert.equal(ownsNativeStreetRenderer(clone,scene,data,a,role),false)
    assert.equal(ownsNativeStreetRenderer(portals,scene,data,doors.find(d=>d.label==='K'),role),false)
    assert.throws(()=>registerNativeStreetRenderers(portals,scene,data,ordinary,pair,contract),/cannot be rebound/)
    const other=new Scene()
    other.add(a.group)
    assert.equal(ownsNativeStreetRenderer(portals,scene,data,a,role),false)
  }finally{disposeUnadmittedNativeStreet(doors)}
})

test('private flags and reused archive identities cannot mint public renderer ownership',{skip:!archive},async()=>{
  const {doors,data,pair,contract,scene,portals}=await fixture()
  try{
    assert.equal(registerNativeStreetRenderers(portals,scene,data,rawQa,pair,contract),0)
    assert.equal(registerNativeStreetRenderers(portals,scene,data,{...rawQa,hostname:'ratikka.emiliarepo.dev'},pair,contract),0)
    assert.equal(registerNativeStreetRenderers(portals,scene,data,ordinary,{...pair,revision:'f'.repeat(64)},contract),0)
    assert.equal(registerNativeStreetRenderers(portals,scene,{...data},ordinary,pair,contract),0)
    assert.equal(registerNativeStreetRenderers(portals,scene,data,ordinary,
      {...pair,appSource:'f'.repeat(64)},selectedNativeStreetRelease.contract),0)
    const unknown:NativeStreetContract={...contract,doors:contract.doors.map(d=>d.label==='J'?
      {...d,renderer:'qa' as NativeStreetRendererRole}:d)}
    assert.equal(registerNativeStreetRenderers(portals,scene,data,ordinary,pair,unknown),0)
    for(const d of portals.components)scene.add(d.group)
    assert.equal(ownsNativeStreetRenderer(portals,scene,data,doors.find(d=>d.entrance===west),role),false)
  }finally{disposeUnadmittedNativeStreet(doors)}
})
