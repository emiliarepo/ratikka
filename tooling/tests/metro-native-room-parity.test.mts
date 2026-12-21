import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Scene} from 'three'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {activateReleasedEast,nativeStreetPair} from '../web/metro/east-access/contract.js'
import {centralQId} from '../web/metro/central/asematunneli-q-fit.js'
import {createCentralStreetPortals} from '../web/metro/central/street-portals.js'
import {centralCompassNativeOrigin,centralRailwayNativeOrigin} from '../web/metro/central/railway-native-depth.js'
import {lauttaBEntrance,lauttaBStation,lauttisMallNativeOrigin,lauttisUpperWest,lauttisUpperEast} from '../web/metro/west/lauttasaari-b-admission.js'
import {createLauttasaariPublic} from '../web/metro/west/lauttasaari-street.js'
import {kalaNorthA,kalaSouthA} from '../web/metro/kalasatama/street-a.js'
import {disposeUnadmittedNativeStreet,nativeStreetAdmission,type NativeStreetContract,type NativeStreetRendererRole} from '../web/metro/access/native-activation.js'
import {assembleNativeStreetRelease} from '../web/metro/access/native-release-factory.js'
import {mountedNativeStreetEntry,sourceKalaOrigin,sourceKalaStageFit,sourceLauttisWestOrigin} from '../web/metro/access/native-room-owners.js'
import {registerNativeStreetRenderers,ownsNativeStreetRenderer} from '../web/metro/access/native-renderer.js'
import {StreetPortals,type StreetPortal} from '../web/metro/access/street-portal.js'
import {selectedNativeStreetRelease} from '../web/metro/access/native-release-config.js'
import {synchronousCorridorRooms,wholeMapNativeStreetRelease} from '../web/metro/access/whole-map-native-roster.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {sourceSornainenADoor,sourceSornainenDoors} from '../web/metro/access/source-sorn-a.js'
import {canonicalSornainenSill} from '../web/metro/sornainen/a-bank.js'
import {itisAReviewed} from '../web/metro/itakeskus/a-approach-study.js'
import {KEILANIEMI,KEILA_B,KEILA_G} from '../web/metro/keilaniemi/geometry.js'
import {keilaGFits,keilaGThreshold,fitKeilaGWallTile} from '../web/metro/keilaniemi/g-approach.js'
import {isKeilaGNativePassageMouth,sourceKeilaGInward,sourceKeilaGMounted,sourceKeilaGStageFit} from '../web/metro/keilaniemi/g-native-source.js'
import type {Point} from '../web/metro/stations/frame.js'
import {keilaGWaterCut} from '../web/metro/keilaniemi/g-render.js'
import {accessPoints} from '../web/metro/entrances/index.js'
import {passage} from '../web/metro/passage/layout.js'
import {Ground,hydrate} from '../web/core/spatial.js'
import {draftNativeStreetContract} from '../qa/metro-native-contract-draft.mjs'
import {compassIds,exactGeometryGroups,parityMouth,railIds,sourceOwnedKeilaGGroup,sourceOwnedWestEastGroups} from '../qa/metro-native-room-parity.mjs'

const path=process.env.RATIKKA_METRO_PRIVATE_PACK
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const art={vuorikatuCover:false}
const tiers=['high','light'] as const
async function fixture(){
  assert(path)
  const read=(n:string)=>readFileSync(join(path,n==='release.json'?n:'city/'+n))
  const raw=read('release.json'),revision=sha(raw),inventory=JSON.parse(String(raw)) as Record<string,string>
  assert.equal(revision,itisAReviewed.release)
  const appSource=JSON.parse(String(read('metro-world.rc'))).core.appSourceSha256
  const files=await releasedMetroFiles(revision,appSource,async n=>Uint8Array.from(read(n)).buffer)
  assert(files)
  const metro=await activateReleasedEast(files),pair=nativeStreetPair(metro)
  assert(pair)
  const checked=(name:string)=>{
    const bytes=read(name)
    assert.equal(sha(bytes),inventory[name],name)
    return JSON.parse(String(bytes[0]===31?gunzipSync(bytes):bytes))
  }
  return {metro,pair,checked,files}
}
function atDoor(portals:readonly StreetPortal[],key:string){
  const found=portals.find(d=>d.entrance===key)
  assert(found,key)
  return found
}
test('Keila G is a packed sill with its actual retained B island, not a replacement mouth or a separate B island',{skip:!path},async()=>{
  const {metro,pair,checked}=await fixture()
  const native=metro.stations.find(s=>s.id===KEILANIEMI)
  assert(native)
  assert(keilaGFits(metro.stations,pair.world.manifest))
  assert(!keilaGFits(metro.stations,'f'.repeat(64)))
  const points=accessPoints([native],false,false,true),g=points.find(p=>p.entrance===KEILA_G),b=points.find(p=>p.entrance===KEILA_B)
  assert(g&&b)
  assert.deepEqual([g.x,g.y,g.z],keilaGThreshold.point)
  assert(parityMouth(keilaGThreshold).enter&&parityMouth(keilaGThreshold).blockedWrongLevel)
  const ga=passage(native,g,0,false,true),ba=passage(native,b,0,false,true)
  assert.deepEqual(ga.sample(ga.length),ba.sample(ba.length))
  assert(ga.keila&&keilaGWaterCut(ga.keila).includes('discard;'))
  const tile=hydrate(checked('tiles/-34_-4.rc')),fixed=fitKeilaGWallTile(tile)
  assert.equal(tile.h,fixed.h)
  assert.equal(tile.ground,fixed.ground)
  assert.equal(tile.buildings,fixed.buildings)
  assert.equal(fixed.walls?.filter((x,i)=>x!==tile.walls?.[i]).length,1)
})

test('the same Q artwork cannot get ordinary authority from a raw role or borrow J', {skip:!path}, async()=>{
  const {metro,pair}=await fixture()
  const current=createCentralStreetPortals('light',true,true,false,false,false,true,false,true,true,true)
  const scene=new Scene()
  try{
    const q=atDoor(current,centralQId),a=atDoor(current,compassIds.a),j=atDoor(current,railIds.jWest)
    const plan=exactGeometryGroups.filter(group=>group.name.startsWith('central-'))
    const approved=new Map(plan.flatMap(g=>g.leaves).map(d=>[d.entrance,d]))
    const contract:NativeStreetContract={schema:'ratikka:native-street-contract:v1',world:pair.world,
      doors:current.map(p=>({station:p.station,entrance:p.entrance,label:p.label,surfaceKey:p.surfaceKey,
        owner:approved.get(p.entrance)?.owner??{kind:'world'},renderer:approved.get(p.entrance)?.renderer,
        threshold:p.threshold,replaces:p.replaces,supersedes:p.supersedes}))}
    const cast:NativeStreetContract={...contract,doors:contract.doors.map(d=>d.entrance===q.entrance?
      {...d,renderer:'central-q-native-depth' as NativeStreetRendererRole}:d)}
    assert.equal(nativeStreetAdmission(pair,pair,cast,metro.stations),undefined)
    const registry=new StreetPortals(current,new Set(['1000103']),new Set(['12-0']))
    for(const d of registry.components)scene.add(d.group)
    assert.equal(registerNativeStreetRenderers(registry,scene,metro,pair,contract),3)
    assert(!ownsNativeStreetRenderer(registry,scene,metro,q,'central-railway-depth'))
    assert(!ownsNativeStreetRenderer(registry,scene,metro,q,'central-west-depth'))
    assert(ownsNativeStreetRenderer(registry,scene,metro,a,'central-west-depth'))
    assert(ownsNativeStreetRenderer(registry,scene,metro,j,'central-railway-depth'))
    assert.equal(centralRailwayNativeOrigin(scene,current,q.entrance,true),undefined)
    assert.equal(centralCompassNativeOrigin(scene,current,q.entrance,true),undefined)
  }finally{disposeUnadmittedNativeStreet(current)}
})

test('normal source-selected West/Kala share only the exact assigned native room; QA, clones and detached doors do not', {skip:!path}, async()=>{
  const {metro,pair,checked}=await fixture()
  const groups=sourceOwnedWestEastGroups,leaves=groups.flatMap(g=>g.leaves)
  const {contract}=draftNativeStreetContract(pair.world,leaves,groups,metro.stations,art)
  const active=assembleNativeStreetRelease(contract,groups)
  const surfaceKeys=new Set(Object.keys(checked('paths.rc').routes))
  const stationKeys=new Set(metro.stations.map(s=>s.id))
  assert.equal(nativeStreetAdmission(pair,pair,undefined,metro.stations),undefined)
  for(const quality of tiers){
    const scene=new Scene(),foreign=new Scene()
    const doors=active.build(quality,metro.stations,art,contract.doors)
    try{
      const registry=new StreetPortals(doors,stationKeys,surfaceKeys)
      const north=atDoor(doors,kalaNorthA),south=atDoor(doors,kalaSouthA)
      const west=atDoor(doors,lauttisUpperWest),east=atDoor(doors,lauttisUpperEast),ot=atDoor(doors,lauttaBEntrance)
      assert.equal(north.group,south.group)
      assert.equal(north.contact,south.contact)
      assert.equal(west.group,east.group)
      assert.notEqual(west.group,south.group)
      assert.notEqual(west.contact,south.contact)
      assert(!sourceKalaStageFit(registry,scene,metro))
      assert.equal(registerNativeStreetRenderers(registry,scene,metro,pair,contract),3)
      assert(sourceKalaStageFit(registry,scene,metro))
      assert(!sourceKalaStageFit(registry,foreign,metro))
      assert.equal(sourceKalaOrigin(registry,scene,metro,south.entrance,true),undefined)
      assert.equal(sourceLauttisWestOrigin(registry,scene,metro,west.entrance,true),undefined)
      for(const leaf of registry.components)scene.add(leaf.group)
      assert.equal(sourceKalaOrigin(registry,scene,metro,south.entrance,true),south)
      assert.equal(sourceKalaOrigin(registry,scene,metro,north.entrance,true),north)
      assert.equal(sourceKalaOrigin(registry,scene,metro,west.entrance,true),undefined)
      assert.equal(sourceKalaOrigin(registry,scene,{...metro},south.entrance,true),undefined)
      assert.equal(sourceKalaOrigin(registry,scene,metro,south.entrance,false),undefined)
      assert.equal(sourceLauttisWestOrigin(registry,scene,metro,west.entrance,true),west)
      assert(!west.contact.advanceCarrier,'ordinary West must retain the separately tested mall-only role')
      assert(west.seaCut?.().includes('vec2 bBank')&&!west.seaCut?.().includes('vec2 bLift'))
      const station=metro.stations.find(s=>s.id===lauttaBStation)!
      const joined=createLauttasaariPublic(quality,station)
      const leaves=[joined.a.portal,joined.b.portal,...joined.b.mallPortals],privateScene=new Scene()
      try{
        const localRegistry=new StreetPortals(leaves,stationKeys,surfaceKeys)
        for(const leaf of localRegistry.components)privateScene.add(leaf.group)
        const joinedWest=leaves.find(d=>d.entrance===lauttisUpperWest)
        assert(joinedWest&&joinedWest.contact.advanceCarrier)
        assert(joinedWest.seaCut?.().includes('vec2 bBank')&&joinedWest.seaCut?.().includes('vec2 bLift'))
        assert.equal(sourceLauttisWestOrigin(localRegistry,privateScene,metro,lauttisUpperWest,true),undefined)
        assert(!lauttisMallNativeOrigin(privateScene,leaves,lauttisUpperWest,true))
        assert(!sourceKalaStageFit(localRegistry,privateScene,metro))
        assert.throws(()=>new StreetPortals([...doors,...leaves],stationKeys,surfaceKeys),/Invalid or overlapping/)
        assert.equal(sourceLauttisWestOrigin(registry,scene,metro,lauttisUpperWest,true),west)
      }finally{disposeUnadmittedNativeStreet(leaves)}
      for(const other of [east,ot,north,south])assert.equal(sourceLauttisWestOrigin(registry,scene,metro,other.entrance,true),undefined)
      assert.equal(sourceLauttisWestOrigin(registry,scene,metro,west.entrance,false),undefined)
      foreign.add(west.group,south.group)
      assert(!sourceKalaStageFit(registry,scene,metro))
      assert.equal(sourceKalaOrigin(registry,scene,metro,south.entrance,true),undefined)
      assert.equal(sourceLauttisWestOrigin(registry,scene,metro,west.entrance,true),undefined)
    }finally{disposeUnadmittedNativeStreet(doors)}
    // A certificate for only one Kala leaf cannot open a whole lower/
    // upper shaft, even though both meshes look exactly the same.
    const one={...contract,doors:contract.doors.map(d=>d.entrance===kalaNorthA?{...d,renderer:undefined}:d)}
    const p=assembleNativeStreetRelease(one,groups),scene2=new Scene()
    const geometry=p.build(quality,metro.stations,art,one.doors)
    try{
      const reg=new StreetPortals(geometry,stationKeys,surfaceKeys)
      assert.equal(registerNativeStreetRenderers(reg,scene2,metro,pair,one),2)
      assert(!sourceKalaStageFit(reg,scene2,metro))
      for(const d of reg.components)scene2.add(d.group)
      assert(!sourceKalaOrigin(reg,scene2,metro,kalaSouthA,true))
    }finally{disposeUnadmittedNativeStreet(geometry)}
  }
})

for(const quality of tiers)test('ordinary source Keila G retains one real same-Stage G through original Ground while other rooms remain separately scoped: '+quality, {skip:!path}, async()=>{
  const {metro,pair,checked}=await fixture()
  const groups=[...sourceOwnedWestEastGroups,sourceOwnedKeilaGGroup]
  const leaves=groups.flatMap(g=>g.leaves),stationKeys=new Set(metro.stations.map(s=>s.id))
  const paths=checked('paths.rc'),surfaceKeys=new Set(Object.keys(paths.routes))
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
    getContext:()=>new Proxy({
      createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
      createImageData:(w:number,h:number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
      getImageData:(_x:number,_y:number,w:number,h:number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
    }, {get:(target,key)=>Reflect.get(target,key)??(()=>{})}),
  })}})
  let doors:readonly StreetPortal[]=[]
  try{
    const {contract}=draftNativeStreetContract(pair.world,leaves,groups,metro.stations,art)
    doors=assembleNativeStreetRelease(contract,groups).build(quality,metro.stations,art,contract.doors)
    const p=new StreetPortals(doors,stationKeys,surfaceKeys),scene=new Scene(),other=new Scene()
    const g=atDoor(doors,KEILA_G),south=atDoor(doors,kalaSouthA),west=atDoor(doors,lauttisUpperWest)
    assert.deepEqual(p.atStation(KEILANIEMI),[g]); assert.equal(g.label,'G');assert.equal(g.surfaceKey,'15-0')
    assert.deepEqual(g.threshold,keilaGThreshold)
    assert(!doors.some(d=>d.entrance===KEILA_B))
    assert.equal(g.group.children.length,2)
    assert.equal(g.group.children[0].name,'Keilaniemi G original glass pavilion')
    assert.equal(g.group.children[1].name,'Keilaniemi G permanent public passage')
    assert.notEqual(g.group,south.group);assert.notEqual(g.contact,west.contact)
    assert.equal(isKeilaGNativePassageMouth(g),true)
    assert.equal(isKeilaGNativePassageMouth({...g}),false)
    assert.equal(isKeilaGNativePassageMouth(south),false)
    assert.equal(isKeilaGNativePassageMouth(west),false)
    assert(!selectedNativeStreetRelease.contract.doors.some(d=>d.entrance===KEILA_G||d.entrance===lauttisUpperWest))
    assert.equal(registerNativeStreetRenderers(p,scene,metro,pair,contract),0)
    assert.equal(registerNativeStreetRenderers(p,scene,metro,{...pair,revision:'f'.repeat(64)},contract),0)
    assert(!sourceKeilaGStageFit(p,scene,metro))
    assert.equal(registerNativeStreetRenderers(p,scene,metro,pair,contract),4)
    const original=sourceKeilaGStageFit(p,scene,metro)
    assert(original)
    assert.equal(original.portal,g);assert.equal(original.fit.link.b,KEILA_G)
    assert(!sourceKeilaGMounted(p,scene,metro),'preflight is never physical admission')
    assert(!sourceKeilaGStageFit(p,other,metro))
    assert(!sourceKeilaGStageFit(p,scene,{...metro}))
    assert(!sourceKeilaGStageFit(new StreetPortals([{...g}],stationKeys,surfaceKeys),scene,metro))
    for(const d of p.components)scene.add(d.group)
    assert.equal(sourceKeilaGMounted(p,scene,metro),original)
    assert(sourceKalaOrigin(p,scene,metro,kalaSouthA,true)===south)
    assert(sourceLauttisWestOrigin(p,scene,metro,lauttisUpperWest,true)===west)
    assert(!ownsNativeStreetRenderer(p,scene,metro,g,'lauttasaari-b-depth'))
    assert(!ownsNativeStreetRenderer(p,scene,metro,south,'keilaniemi-g-depth'))
    const path=checked('city.json'),gnd=new Ground(path,paths)
    const tile=fitKeilaGWallTile(hydrate(checked('tiles/-34_-4.rc')))
    gnd.tiles.set(tile.key,tile)
    gnd.passageContact=(from,x,z)=>p.pavement(from,x,z)
    const [x,y,z]=g.streetStart!,start=gnd.surface(x,z,y)
    assert.equal(start.kind,'pavement'); assert(!start.blocked && !start.missing && Math.abs(start.y-y)<.0001)
    const {outside,inside}=parityMouth(g.threshold)
    const to={x:inside[0],y:inside[1],z:inside[2],bearing:2.17,pitch:-.08}
    assert(p.crossing(outside,to,true)===g)
    const foot=gnd.surface(to.x,to.z,to.y)
    assert(sourceKeilaGInward(g,outside,to,foot))
    assert(!sourceKeilaGInward({...g},outside,to,foot))
    assert(!sourceKeilaGInward(g,outside,to,{...foot,blocked:true}))
    assert(!sourceKeilaGInward(g,outside,to,{...foot,y:foot.y+.11}))
    assert(!sourceKeilaGInward(g,outside,to,{...foot,kind:'water'}))
    assert(!sourceKeilaGInward(g,inside,{...to,x:outside[0],z:outside[2]},foot))
    assert(!sourceKeilaGInward(g,[outside[0],outside[1]+1,outside[2]],{...to,y:to.y+1},{...foot,y:foot.y+1}))
    assert(!sourceKeilaGInward(g,[outside[0]+3,outside[1],outside[2]],to,foot))
    const {outward,halfWidth}=g.threshold
    const along=(distance:number,across:number):Point=>[
      g.threshold.point[0]+distance*Math.sin(outward)+across*Math.cos(outward),g.threshold.point[1],
      g.threshold.point[2]-distance*Math.cos(outward)+across*Math.sin(outward),
    ]
    const apron=along(.21,0)
    assert.equal(p.pavement(outside,apron[0],apron[2]),undefined,'original Ground owns outside pavement')
    for(const sign of [-1,1]){
      const outsideJamb=along(.025,sign*(halfWidth-.08)),insideJamb=along(-.025,sign*(halfWidth-.08))
      assert.equal(p.pavement(outsideJamb,insideJamb[0],insideJamb[2]),false,'authored jamb blocks instead of growing G')
      assert(!sourceKeilaGInward(g,outsideJamb,{...to,x:insideJamb[0],z:insideJamb[2]},foot))
    }
    const walk={x,y:start.y,z}
    const gX=g.threshold.point[0],gZ=g.threshold.point[2],len=Math.hypot(gX-x,gZ-z)
    // Test the actual compiled Line 15 approach to the sill, not a
    // generated spawn already inside, allowing no position fallback.
    for(let j=0;j<72;j++){
      const next=gnd.move(walk,.048*(gX-x)/len,.048*(gZ-z)/len)
      assert(next,'original approach became obstructed on a real stride '+j)
      Object.assign(walk,next)
    }
    assert(sourceKeilaGInward(g,outside,{...walk,bearing:2.17,pitch:-.08},gnd.surface(walk.x,walk.z,walk.y)))

    other.add(g.group)
    assert(!sourceKeilaGMounted(p,scene,metro));assert(!sourceKeilaGStageFit(p,scene,metro))
  }finally{
    disposeUnadmittedNativeStreet(doors)
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
})

test('ordinary corridor doors share the original scene and require their own mounted crossing',{skip:!path},async()=>{
  const {metro,pair,checked}=await fixture()
  const {contract,build}=synchronousCorridorRooms
  assert.equal(contract.doors.length,59)
  const stationKeys=new Set(metro.stations.map(s=>s.id))
  const surfaceKeys=new Set(Object.keys(checked('paths.rc').routes))
  assert(nativeStreetAdmission(pair,pair,contract,metro.stations))
  assert.equal(nativeStreetAdmission({...pair,appSource:'a'.repeat(64)},pair,contract,metro.stations),undefined)
  for(const tier of tiers){
    const scene=new Scene(),doors=withStationCanvas(()=>build(tier,metro.stations,{vuorikatuCover:true},contract.doors))
    try{
      const registry=new StreetPortals(doors,stationKeys,surfaceKeys,
        new Set(contract.doors.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
        new Set(contract.doors.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
      assert.equal(registerNativeStreetRenderers(registry,scene,metro,pair,contract),59)
      const west=atDoor(doors,lauttisUpperWest)
      assert(!mountedNativeStreetEntry(registry,scene,metro,west.entrance),'not before mounting')
      for(const d of registry.components)scene.add(d.group)
      const on=(id:string)=>mountedNativeStreetEntry(registry,scene,metro,id)
      for(const door of doors){
        const {outside,inside,blockedOppositeSide,blockedWrongLevel,blockedLongStep}=parityMouth(door.threshold)
        const asPose=([x,y,z]:Point)=>({x,y,z,bearing:0,pitch:0})
        assert(blockedOppositeSide&&blockedWrongLevel&&blockedLongStep,door.entrance)
        if(contract.doors.find(d=>d.entrance===door.entrance)?.renderer==='tapiola-h-depth')continue
        assert.equal(!!on(door.entrance),registry.canEnter(door.entrance),door.entrance)
        assert.equal(!!registry.crossing(inside,asPose(outside),false,door.station),registry.canExit(door.entrance),door.entrance)
        if(!registry.canEnter(door.entrance))assert(!registry.crossing(outside,asPose(inside),true),door.entrance)
      }
      assert.equal(on(lauttisUpperWest)?.portal,west)
      assert.equal(on(lauttisUpperWest)?.kind,'original-station-room')
      assert.equal(on(compassIds.a)?.kind,'central')
      assert.equal(on(kalaSouthA)?.kind,'kala')
      assert.equal(west.group,atDoor(doors,lauttisUpperEast).group)
      assert.equal(west.contact,atDoor(doors,lauttaBEntrance).contact)
      for(const id of [lauttaBEntrance,lauttisUpperEast,compassIds.b,compassIds.o,railIds.jWest,railIds.jEast]){
        assert(registry.canEnter(id)&&registry.canExit(id))
        assert(registry.mapPoints([]).some(p=>p.entrance===id))
        assert.equal(on(id)?.portal,atDoor(doors,id))
      }
      assert(!mountedNativeStreetEntry(registry,new Scene(),metro,west.entrance))
      assert(!mountedNativeStreetEntry(registry,scene,{...metro},west.entrance))
    }finally{disposeUnadmittedNativeStreet(doors)}
  }
})

test('prepared official Sörnäinen A and existing roster use one exact city, tiled foothold and the same mounted scene',{skip:!path},async()=>{
  const {metro,pair,checked,files}=await fixture()
  const original=metro.stations,dirs=metro.directions
  const scene=new Scene(),paths=checked('paths.rc'),footing=new Ground(checked('city.json'),paths)
  const surfaceKeys=new Set(Object.keys(paths.routes))
  const {contract,prepare}=wholeMapNativeStreetRelease
  assert(prepare)
  const ready=await prepare({metro,files,scene,footing,surfaceKeys})
  const doors=withStationCanvas(()=>ready.build('light',metro.stations,{vuorikatuCover:true},contract.doors))
  assert.equal(doors.length,65)
  try{
    const registry=new StreetPortals(doors,new Set(metro.stations.map(s=>s.id)),surfaceKeys,
      new Set(contract.doors.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
      new Set(contract.doors.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
    assert.equal(registerNativeStreetRenderers(registry,scene,metro,pair,contract),65)
    const sorn=atDoor(doors,'n12045265830')
    assert(!mountedNativeStreetEntry(registry,scene,metro,sorn.entrance))
    for(const door of registry.components)scene.add(door.group)
    assert.equal(mountedNativeStreetEntry(registry,scene,metro,sorn.entrance)?.kind,'sornainen-a')
    assert.equal(mountedNativeStreetEntry(registry,scene,metro,sorn.entrance)?.portal,sorn)
    assert(!mountedNativeStreetEntry(registry,new Scene(),metro,sorn.entrance))
    assert(!mountedNativeStreetEntry(registry,scene,{...metro},sorn.entrance))
    assert(ready.tileBytes('4_-11')&&!ready.tileBytes('4_-12'))
    const tile=hydrate(checked('tiles/4_-11.rc'))
    assert.notEqual(await registry.fitTile(tile),tile)
    assert.notEqual(metro.stations,original);assert.notEqual(metro.directions,dirs)
    assert(metro.stations.every((x,i)=>x.id==='1000108'||x===original[i]))
    assert(metro.directions.every((x,i)=>x.stops===dirs[i].stops&&x.trips===dirs[i].trips))
    const kulo=registry.atStation('1000108')[0]
    assert.equal(mountedNativeStreetEntry(registry,scene,metro,kulo.entrance)?.kind,'kulosaari-a')
  }finally{disposeUnadmittedNativeStreet(doors);ready.dispose()}
  assert.equal(metro.stations,original);assert.equal(metro.directions,dirs)
})

test('Sörnäinen canonical real sill allows one cross-engine ulp but rejects physical drift, width changes and NaN',()=>{
  const pin=sourceSornainenADoor.threshold
  const p={...pin,point:[pin.point[0],pin.point[1]+4e-15,pin.point[2]] as Point,
    outward:pin.outward+Number.EPSILON}
  assert.equal(canonicalSornainenSill(p,pin),pin)
  assert.throws(()=>canonicalSornainenSill({...p,outward:p.outward+.002},pin),/physical sill drifted/)
  assert.throws(()=>canonicalSornainenSill({...p,point:[p.point[0],p.point[1]+.0001,p.point[2]]},pin),/physical sill drifted/)
  assert.throws(()=>canonicalSornainenSill({...p,halfWidth:1.2400001},pin),/physical sill drifted/)
  assert.throws(()=>canonicalSornainenSill({...p,outward:NaN},pin),/physical sill drifted/)
})
for(const wrong of [false,true])test('one prepared Stage handles '+(wrong?'real drift with just Sörnäinen held':'browser-like floating-point drift without losing a real doorway'),{skip:!path},async()=>{
  const {metro,pair,checked,files}=await fixture()
  const scene=new Scene(),paths=checked('paths.rc'),footing=new Ground(checked('city.json'),paths)
  const surfaceKeys=new Set(Object.keys(paths.routes))
  const {contract,prepare}=wholeMapNativeStreetRelease
  assert(prepare)
  const orig=Math.atan2,sorn=sourceSornainenADoor
  let injections=0
  Math.atan2=(y,x)=>{
    const actual=orig(y,x)
    if(Math.abs(actual-sorn.threshold.outward)<1e-14){injections++;return actual+(wrong?.001:Number.EPSILON)}
    return actual
  }
  let ready:Awaited<ReturnType<NonNullable<typeof prepare>>>
  try{ready=await prepare({metro,files,scene,footing,surfaceKeys})}
  finally{Math.atan2=orig}
  assert(injections>0)
  const doors=withStationCanvas(()=>ready.build('light',metro.stations,{vuorikatuCover:true},contract.doors))
  assert.deepEqual([...ready.unavailable.keys()],wrong?sourceSornainenDoors.map(d=>d.entrance):[])
  try{
    const active=contract.doors.filter(d=>!ready.unavailable.has(d.entrance))
    const registry=new StreetPortals(doors,new Set(metro.stations.map(s=>s.id)),surfaceKeys,
      new Set(active.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
      new Set(active.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
    assert.equal(registerNativeStreetRenderers(registry,scene,metro,pair,contract,ready.unavailable),wrong?59:64)
    for(const d of registry.components)scene.add(d.group)
    assert.equal(registry.canEnter(sorn.entrance),!wrong)
    if(!wrong)assert.equal(doors.find(d=>d.entrance===sorn.entrance)?.threshold,sorn.threshold)
    else assert.match(ready.unavailable.get(sorn.entrance)??'',/physical sill drifted/)
    assert.equal(mountedNativeStreetEntry(registry,scene,metro,lauttisUpperWest)?.kind,'original-station-room')
    assert.equal(mountedNativeStreetEntry(registry,scene,metro,compassIds.a)?.kind,'central')
    assert(registry.canEnter(compassIds.o)&&registry.canExit(compassIds.o))
    for(const door of sourceSornainenDoors){
      assert.equal(registry.canEnter(door.entrance),!wrong)
      assert.equal(!!mountedNativeStreetEntry(registry,scene,metro,door.entrance),!wrong)
    }
  }finally{disposeUnadmittedNativeStreet(doors);ready.dispose()}
})
