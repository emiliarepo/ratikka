import {MetroClient} from '../web/metro/client.js'
import {MetroJourney} from '../web/metro/journey.js'
import {metroService} from '../web/metro/service.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Scene} from 'three'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {activateReleasedEast,eastAccess,nativeStreetPair} from '../web/metro/east-access/contract.js'
import {centralQId} from '../web/metro/central/asematunneli-q-fit.js'
import {createCentralStreetPortals} from '../web/metro/central/street-portals.js'
import {centralCompassNativeOrigin,centralRailwayNativeOrigin} from '../web/metro/central/railway-native-depth.js'
import {lauttaBEntrance,lauttaBStation,lauttaBNativeOrigin,lauttisJointNativeOrigin,lauttisMallNativeOrigin,lauttisUpperWest,lauttisUpperEast} from '../web/metro/west/lauttasaari-b-admission.js'
import {createLauttasaariStreet} from '../web/metro/west/lauttasaari-street.js'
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
import {doors as itis,ITAKESKUS} from '../web/metro/itakeskus/layout.js'
import {itisAReviewed} from '../web/metro/itakeskus/a-approach-study.js'
import {itisARouteDecision,observedItisADeck,validateItisAOwnership} from '../web/metro/itakeskus/a-dispatch.js'
import {isItisBRoute,isItisCRoute} from '../web/metro/itakeskus/a-preview.js'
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
const at={hostname:'127.0.0.1',search:''},art={vuorikatuCover:false}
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
test('complete room producers compose without QA, keep exact physical ownership and never select the shipping app',{skip:!path},async()=>{
  const {metro,pair,checked}=await fixture()
  const groups=exactGeometryGroups,leaves=groups.flatMap(g=>g.leaves)
  const {reviewState,contract}=draftNativeStreetContract(pair.world,leaves,groups,metro.stations,art)
  const roadmap=checked('paths.rc') as {routes:Record<string,unknown>}
  assert.equal(reviewState,'draft-only')
  assert.equal(nativeStreetAdmission(at,{...pair,appSource:'f'.repeat(64)},pair,selectedNativeStreetRelease.contract,metro.stations).mode,'none')
  assert.equal(nativeStreetAdmission(at,pair,pair,undefined,metro.stations).mode,'none')
  const q=assembleNativeStreetRelease(contract,groups)
  assert.throws(()=>assembleNativeStreetRelease(contract,groups.slice(1)),/omit reviewed/)
  assert.throws(()=>assembleNativeStreetRelease(contract,[...groups,groups[0]]),/Duplicate/)
  assert.throws(()=>q.build('high',metro.stations,art,[...q.contract.doors]),/Wrong native/)
  for(const quality of tiers){
    const scene=new Scene(),doors=q.build(quality,metro.stations,art,contract.doors)
    try {
      const p=new StreetPortals(doors,new Set(metro.stations.map(s=>s.id)),new Set(Object.keys(roadmap.routes)))
      const a=atDoor(doors,compassIds.a),b=atDoor(doors,compassIds.b)
      const j=atDoor(doors,railIds.jWest),j2=atDoor(doors,railIds.jEast)
      assert.equal(registerNativeStreetRenderers(p,scene,metro,at,pair,contract),3)
      assert(!ownsNativeStreetRenderer(p,scene,metro,a,'central-west-depth'))
      for(const d of p.components)scene.add(d.group)
      for(const group of groups){
        const concrete=group.entrances.map(id=>atDoor(doors,id))
        for(const d of concrete){
          const siblings=concrete.filter(other=>other.group===d.group&&other.contact===d.contact).map(x=>x.entrance)
          const expected=group.connectedComponents.find(g=>g.includes(d.entrance))
          assert.deepEqual(new Set(siblings),new Set(expected),d.entrance)
          const sweep=parityMouth(d.threshold)
          assert(sweep.enter&&sweep.leave&&sweep.blockedOppositeSide&&sweep.blockedWrongLevel&&sweep.blockedLongStep,d.entrance)
          // The K/L support pockets have a different fitted handoff. Their
          // presence is a shared-room dependency, not this walking witness.
          if(d.entrance===railIds.k||d.entrance===railIds.l)continue
          for(const [from,to] of [[sweep.outside,sweep.inside],[sweep.inside,sweep.outside]] as const){
            const y=d.contact.floor(from,to[0],to[2])
            assert(y!==undefined&&Math.abs(y-to[1])<.09&&(Number.isFinite(y)),d.entrance)
            assert(!d.contact.obstructed(from,[to[0],y,to[2]]),d.entrance+' obstructed')
          }
        }
      }
      assert.equal(centralCompassNativeOrigin(scene,doors,a.entrance,true),a)
      assert.equal(centralCompassNativeOrigin(scene,doors,b.entrance,true),undefined)
      for(const d of [j,j2])assert.equal(centralRailwayNativeOrigin(scene,doors,d.entrance,true),d)
      assert.equal(centralRailwayNativeOrigin(scene,doors.filter(d=>d!==j2),j.entrance,true),undefined)
      assert(ownsNativeStreetRenderer(p,scene,metro,a,'central-west-depth'))
      assert(!ownsNativeStreetRenderer(p,scene,metro,b,'central-west-depth'))
      assert(!ownsNativeStreetRenderer(p,scene,metro,{...a},'central-west-depth'))
      assert(!ownsNativeStreetRenderer(p,scene,metro,atDoor(doors,railIds.k),'central-railway-depth'))
      assert(ownsNativeStreetRenderer(p,scene,metro,j,'central-railway-depth'))
      assert(ownsNativeStreetRenderer(p,scene,metro,j2,'central-railway-depth'))
      const kala=atDoor(doors,kalaSouthA)
      assert.equal(kala.contact,atDoor(doors,kalaNorthA).contact)
      assert(kala.platformDeckAt&&kala.contact.advanceSupport)
      for(const x of [lauttisUpperWest,lauttisUpperEast])assert(lauttisMallNativeOrigin(scene,doors,x,true))
      assert(!lauttaBNativeOrigin(scene,atDoor(doors,lauttaBEntrance),true),'standalone incline never borrows mall profile')
      assert(!lauttisMallNativeOrigin(scene,doors.filter(d=>d.entrance!==lauttaBEntrance),lauttisUpperWest,true))
      assert(!lauttisMallNativeOrigin(scene,doors,lauttaBEntrance,true),'shared artwork cannot invent inward B')
      const lautta=metro.stations.find(s=>s.id===lauttaBStation)!
      const separate=createLauttasaariStreet(quality,lautta,false,true,false)
      try{
        assert.throws(()=>new StreetPortals([...doors,separate.b.portal],new Set(metro.stations.map(s=>s.id)),new Set(Object.keys(roadmap.routes))),/Invalid or overlapping/)
      }finally{disposeUnadmittedNativeStreet([separate.a.portal,separate.b.portal])}
      // The K1 version can enlarge the A gallery, so its factory presence is
      // checked at the threshold, never counted as an ordinary cross-room lap.
      const coupled=createCentralStreetPortals(quality,true,true,false,false,false,true,false,true,true)
      try{
        for(const real of [a,b,j,j2])assert.deepEqual(atDoor(coupled,real.entrance).threshold,real.threshold)
      }finally{disposeUnadmittedNativeStreet(coupled)}
    }finally{disposeUnadmittedNativeStreet(doors)}
  }
})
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
for(const quality of tiers)test('B/C keep exact intended directional banks on one original Itis Stage atlas: '+quality,{skip:!path},async()=>{
  const {metro}=await fixture(),east=eastAccess(metro)
  assert(east&&east.production)
  const [b,c]=[east.routes.find(isItisBRoute),east.routes.find(isItisCRoute)]
  assert(b&&c)
  assert.equal(b.deck,0)
  assert.equal(c.deck,1)
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
    getContext:()=>new Proxy({
      createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
      createImageData:(w:number,h:number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
      getImageData:(_x:number,_y:number,w:number,h:number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
    }, {get:(target,key)=>Reflect.get(target,key)??(()=>{})})
  })}})
  let atlas:ReturnType<typeof east.scene>|undefined
  try{
    const stageAtlas=east.scene(quality),scene=new Scene()
    atlas=stageAtlas
    scene.add(stageAtlas.group)
    const contact=stageAtlas.walker(ITAKESKUS,b)
    assert(contact)
    assert.equal(contact,stageAtlas.walker(ITAKESKUS,c))
    for(const [letter,route,deck] of [['B',b,0],['C',c,1]] as const){
      const portal:Parameters<typeof validateItisAOwnership>[3]={station:ITAKESKUS,entrance:itis[letter].id,group:stageAtlas.itisArtwork,contact,
        threshold:{point:route.street,outward:route.outward,halfWidth:.97}}
      const mount=validateItisAOwnership(itisAReviewed,scene,stageAtlas.itisArtwork,portal,letter)
      assert(mount)
      const gate=parityMouth(portal.threshold)
      const decision=itisARouteDecision({mount,target:portal,motion:[gate.outside,gate.inside]})
      assert('phase' in decision&&decision.phase==='enter')
      const other=letter==='C'?'B':'C'
      assert.equal(validateItisAOwnership(itisAReviewed,scene,stageAtlas.itisArtwork,portal,other),undefined)
      assert.equal(itisARouteDecision({mount,target:{station:ITAKESKUS,entrance:itis[other].id},motion:[gate.outside,gate.inside]}).kind,'untouched')
      const outside=stageAtlas.street.surface(route.outside[0],route.outside[2],route.outside[1])
      assert(outside&&!outside.blocked)
      assert.equal(observedItisADeck(route.landing,(direction,p)=>stageAtlas.platform(ITAKESKUS,direction,p)),deck)
      assert.equal(itisARouteDecision({mount,target:portal,motion:[gate.inside,gate.outside]}).kind,'untouched')
    }
  }finally{
    atlas?.dispose()
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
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
    assert.equal(nativeStreetAdmission(at,pair,pair,cast,metro.stations).mode,'none')
    const registry=new StreetPortals(current,new Set(['1000103']),new Set(['12-0']))
    const flags={...at,search:'?qa&central-street&central-kaivotalo&central-tram-island&central-east-k&central-east-l&central-east-j&central-q-native-depth'}
    for(const d of registry.components)scene.add(d.group)
    assert.equal(registerNativeStreetRenderers(registry,scene,metro,flags,pair,contract),0)
    assert.equal(registerNativeStreetRenderers(registry,scene,metro,at,pair,contract),3)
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
  assert.equal(nativeStreetAdmission(at,pair,pair,undefined,metro.stations).mode,'none')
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
      const q={...at,search:'?qa&kalasatama-south-lift&lauttis-upper-qa'}
      assert.equal(registerNativeStreetRenderers(registry,scene,metro,q,pair,contract),0)
      assert(!sourceKalaStageFit(registry,scene,metro))
      assert.equal(registerNativeStreetRenderers(registry,scene,metro,at,pair,contract),3)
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
      assert(!lauttisJointNativeOrigin(scene,doors,west.entrance,true),'public source identity is not the joined QA role')
      const station=metro.stations.find(s=>s.id===lauttaBStation)!
      const joined=createLauttasaariStreet(quality,station,true,true,true)
      const leaves=[joined.a.portal,joined.b.portal,...joined.b.mallPortals],privateScene=new Scene()
      try{
        const localRegistry=new StreetPortals(leaves,stationKeys,surfaceKeys)
        const url={...at,search:'?qa&lauttasaari-street&lauttis-joint-b-qa&lauttis-continue-qa'}
        assert.equal(registerNativeStreetRenderers(localRegistry,privateScene,metro,url,pair,contract),0)
        for(const leaf of localRegistry.components)privateScene.add(leaf.group)
        const joinedWest=leaves.find(d=>d.entrance===lauttisUpperWest)
        assert(joinedWest&&joinedWest.contact.advanceCarrier)
        assert(joinedWest.seaCut?.().includes('vec2 bBank')&&joinedWest.seaCut?.().includes('vec2 bLift'))
        for(const id of [lauttaBEntrance,lauttisUpperWest,lauttisUpperEast])
          assert(lauttisJointNativeOrigin(privateScene,leaves,id,true),id)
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
      assert.equal(registerNativeStreetRenderers(reg,scene2,metro,at,pair,one),2)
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
    assert.equal(registerNativeStreetRenderers(p,scene,metro,{...at,search:'?qa&keilaniemi-g-street'},pair,contract),0)
    assert.equal(registerNativeStreetRenderers(p,scene,metro,{hostname:'ratikka.emiliarepo.dev',search:'?qa&keilaniemi-g-street'},pair,contract),0)
    assert.equal(registerNativeStreetRenderers(p,scene,metro,at,{...pair,revision:'f'.repeat(64)},contract),0)
    assert(!sourceKeilaGStageFit(p,scene,metro))
    assert.equal(registerNativeStreetRenderers(p,scene,metro,at,pair,contract),4)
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

    // Exercise the real client transitions on genuine Ground steps. Only
    // the constructor/renderer side effects are stubbed; the actual
    // surface dispatcher, PassageWalk and post-step handoff all execute.
    const service=metroService(metro),index=service.routes[0].stations.findIndex(s=>s.id===KEILANIEMI)
    const j=new MetroJourney(service,[]),station=j.service.routes[0].stations[index]
    const points=accessPoints([station],false,false,true),point=points.find(p=>p.entrance===KEILA_G)!
    const realPassage=passage(station,point,0,false,true)
    const traveler={x,y:start.y,z,bearing:g.streetStartBearing!,pitch:-.048}
    const game={clock:302400,walking:true,walker:traveler,pace:2.2,view:'walk',velocity:{x:.04,z:0}}
    const store={calls:0,pose:{...traveler}}
    interface TestClient {
      begin(...args:unknown[]):void
      surface():void
      layout(point:typeof points[number],deck:0|1):typeof realPassage
      passageAt(point:typeof points[number],inbound:boolean):void
      stepAccess(x:number,z:number,y:number):void
      nativeKeilaG:boolean
      streetSession:boolean
    }
    const mockStage={scene,lens:{bird:false,free:false},camera:{position:{}},ctx:{night:0},
      streetAccess:{portals:p},city:{ground:gnd},emerge(){throw Error('never emerge during physical G')}}
    const client=Object.assign(Object.create(MetroClient.prototype),{
      app:{stage:mockStage,game,playing:true,hidden:false,settings:{}},
      points, data:metro, defaultService:service, sourceKeilaG:g, fitKeilaG:true,
      entrances:{update(){}}, sign:{hidden:false,disabled:false,textContent:''},
      eastRoutes:()=>[],mapLink:()=>undefined,hall:{clear(){},draw(){throw Error('never draw separate G hall')}},
      world:{journey:j},stepStreet(){throw Error('G must keep its PassageWalk, not generic mapped hall')},
      begin(this:TestClient,...args:unknown[]){
        const [start,person]=args as [Parameters<MetroJourney['start']>[0],typeof traveler]
        assert.deepEqual(start,{mode:'walk',time:302400,direction:0,index,entrance:KEILA_G})
        assert.equal(args[3],false);assert.equal(args[4],false);assert.equal(args[9],g)
        store.calls++;store.pose={...person}
        j.start(start)
        Object.assign(j.person,person)
        this.nativeKeilaG=true;this.streetSession=true
        this.passageAt(point,true)
      },
    }) as TestClient
    for(let n=0;n<72&&!store.calls;n++){
      client.surface()
      const next=gnd.move(traveler,.048*(gX-x)/len,.048*(gZ-z)/len)
      assert(next)
      Object.assign(traveler,next)
      client.surface()
    }
    assert.equal(store.calls,1);assert(j.access)
    assert.deepEqual(j.person,store.pose,'physical lip does not relocate body or steer camera')
    const originalWalk=j.access,l=realPassage.keila!.link,dt=1/60
    const gait=(until:()=>boolean,strafe=0)=>{
      for(let n=0;n<10000&&!until();n++){
        const old={...j.person}
        const f=originalWalk.inSideCorridor?l.side(originalWalk.s):realPassage.sample(originalWalk.s)
        const yaw=f.bearing+strafe*l.sign*Math.PI/2, err=Math.atan2(Math.sin(yaw-old.bearing),Math.cos(yaw-old.bearing))
        j.advance(dt,{forward:1,turn:err/dt})
        client.stepAccess(old.x,old.z,old.y)
        assert(Math.hypot(j.person.x-old.x,j.person.y-old.y,j.person.z-old.z)<.20)
      }
      assert(until())
    }
    gait(()=>!originalWalk.inSideCorridor)
    gait(()=>Math.abs(originalWalk.offset)<1.8,-1)
    // A hypothetical separately owned B room cannot take over G's last
    // platform step simply because both share a station and packed island.
    Object.defineProperty(j,'mappedWalk',{configurable:true,value:{contact:{}}})
    gait(()=>j.access===undefined)
    assert.equal(originalWalk.reached,'platform')
    assert.equal(j.person.y,-20)
    const island=realPassage.sample(realPassage.length)
    assert(Math.hypot(j.person.x-island.x,j.person.z-island.z)<.081)
    assert.equal(j.station,station)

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
  assert.equal(contract.doors.length,58)
  const stationKeys=new Set(metro.stations.map(s=>s.id))
  const surfaceKeys=new Set(Object.keys(checked('paths.rc').routes))
  assert.equal(nativeStreetAdmission(at,pair,pair,contract,metro.stations).mode,'public')
  assert.equal(nativeStreetAdmission(at,{...pair,appSource:'a'.repeat(64)},pair,contract,metro.stations).mode,'none')
  for(const tier of tiers){
    const scene=new Scene(),doors=withStationCanvas(()=>build(tier,metro.stations,{vuorikatuCover:true},contract.doors))
    try{
      const registry=new StreetPortals(doors,stationKeys,surfaceKeys,
        new Set(contract.doors.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
        new Set(contract.doors.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
      assert.equal(registerNativeStreetRenderers(registry,scene,metro,at,pair,contract),58)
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
  assert.equal(doors.length,64)
  try{
    const registry=new StreetPortals(doors,new Set(metro.stations.map(s=>s.id)),surfaceKeys,
      new Set(contract.doors.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
      new Set(contract.doors.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
    assert.equal(registerNativeStreetRenderers(registry,scene,metro,at,pair,contract),64)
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
    assert.equal(registerNativeStreetRenderers(registry,scene,metro,at,pair,contract,ready.unavailable),wrong?59:64)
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
