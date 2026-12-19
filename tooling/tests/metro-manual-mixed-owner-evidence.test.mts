import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {Group,Raycaster,Scene,Vector3} from 'three'
import {mixedManualOwnerEvidence} from '../web/metro/access/manual-mixed-owner-evidence.js'
import {qualifyOrdinaryManual} from '../web/metro/access/ordinary-manual-stage.js'
import {exactLocalCorridorSeal,openLocalCorridorBase} from '../web/metro/access/signed-local-corridor.js'
import {sornOriginalEastCab as sorn} from '../web/metro/access/sorn-east-cab-owner.js'
import {westCutBounds} from '../web/metro/access/west-kulosaari-rail-owner.js'
import {activateReleasedEast,decodeEastAsset} from '../web/metro/east-access/contract.js'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/metro/east-access/release.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {createBores} from '../web/metro/bore/index.js'
import {createStations} from '../web/metro/stations/index.js'
import {createKalasatama} from '../web/metro/kalasatama/index.js'
import {createMetrosilta,originalWestKulosaariCut} from '../web/metrosilta/index.js'
import {createRedi} from '../web/landmarks/redi/index.js'
import {MetroJourney} from '../web/metro/journey.js'
import {metroEastCabPractice} from '../web/metro/service.js'
import {hydrate,localSurface} from '../web/core/spatial.js'

const pack=process.env.RATIKKA_MANUAL_EXACT_PACKAGE
test('bound original mixed ownership: east optics stay narrow, west obstructed and CPU-only REDI/bridge retained but not granted',
  {skip:!pack},async t=>{
    if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto})
    const meta=JSON.parse(readFileSync(join(pack!,'delivery/local-only.json'),'utf8'))
    assert.deepEqual([meta.publishCommit,meta.revision,meta.publicationApproved],
      ['596c035d7b31fb38dc3aa8a14681b6f1bcc21580','2f7b9ad211f40a90f2b46ce9d9a4a29684bca916cfa046b0e1348bc8cc4f9d4a',false])
    const raw=(name:string)=>Uint8Array.from(readFileSync(join(pack!,name))).buffer
    const load=async(name:string)=>raw('delivery/'+(name==='release.json'?name:'city/'+name))
    const files=await releasedMetroFiles(meta.revision,meta.appSource,load);assert.ok(files)
    const original=async()=>raw('package/dist/metro/access/local-base-companion.rc')
    const host={hostname:'127.0.0.1',pathname:'/',search:'',hash:''}
    const proof=await openLocalCorridorBase(files,original,host)
    const seal=exactLocalCorridorSeal(proof);assert.ok(seal)
    await assert.rejects(verifyMetroCompanion(files,await files.checked('metro-world.rc')),/Missing reviewed companion approval/)
    const data=await activateReleasedEast(proof.original),grade=gradePrototype(data)
    data.stations=grade.stations;data.directions=grade.directions
    const paths=await decodeEastAsset(await proof.original.checked('paths.rc')) as {metrosilta:unknown}
    const ctx=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:160}):()=>{}})
    const old=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
    const stage=new Scene(),detached=new Scene(),crossings=new Group(),landmarks=new Group()
    stage.add(crossings,landmarks)
    const metrosilta=createMetrosilta(crossings,paths.metrosilta,true,data.directions,true);assert.ok(metrosilta)
    const bores=createBores(data.directions,data.stations,'high'),
      stations=createStations(data.stations.filter(s=>s.id==='1000106'),'high',false,data.stations)
    const redi=createRedi(true,true,true,true),kala=createKalasatama('high',true)
    landmarks.add(redi.group,kala.group);detached.add(bores.group,stations.group)
    t.after(()=>{
      bores.dispose();stations.dispose();redi.dispose();kala.dispose()
      for(const o of crossings.children)o.userData.dispose?.()
      if(old)Object.defineProperty(globalThis,'document',old);else Reflect.deleteProperty(globalThis,'document')
    })
    const service=metroEastCabPractice(data),args={data,service,approaches:paths.metrosilta,stage,detached,
      crossings,landmarks,metrosilta,bores,stations,redi,kala}
    const source=await mixedManualOwnerEvidence(proof,args)
    assert.ok(source);assert.equal(source.seal,seal)
    assert.deepEqual([source.diagnosticOnly,source.routeQualified,source.publicationApproved],[true,false,false])
    assert.equal(await mixedManualOwnerEvidence({...proof},args),undefined,'no cloned/unsigned proof')
    assert.equal(await mixedManualOwnerEvidence(proof,{...args,stage:detached}),undefined,'no detached world')
    const damaged=await releasedMetroFiles(meta.revision,meta.appSource,async name=>{
      if(name!=='tiles/6_-12.rc')return load(name)
      const b=new Uint8Array(await load(name));b[41]^=1;return b.buffer
    });assert.ok(damaged)
    const damagedProof=await openLocalCorridorBase(damaged,original,host)
    assert.ok(damagedProof.accepted,'archive content guard independent from signed receipt')
    const missingLip=await mixedManualOwnerEvidence(damagedProof,args);assert.ok(missingLip)
    const absentOriginal=await mixedManualOwnerEvidence(proof,{...args,metrosilta:{...metrosilta}});assert.ok(absentOriginal)

    const run=(direction:0|1,line:'M1'|'M2',index:number)=>{
      const j=new MetroJourney(service,stations.obstacles)
      j.start({mode:'drive',direction,line,index,time:302400})
      assert.ok(j.train)
      return j
    }
    const update=(j:MetroJourney)=>{
      const p=j.route.pose(j.train!.s),eye={x:p.x,y:p.y+2.52,z:p.z}
      metrosilta.update(eye);bores.update(eye);stations.update(eye);redi.update({night:.48},{position:eye})
    }
    const east=run(0,'M1',10),eFrame=east.train!
    assert.ok(east.toggleDoors())
    for(let i=0;eFrame.s<sorn.lip&&i<2800;i++)east.advance(1/15,{power:1})
    assert.ok(eFrame.s>=sorn.lip&&eFrame.s<sorn.lip+3)
    const eastActual=eFrame.s
    update(east)
    const bound=source.at(east,eFrame);assert.ok(bound?.status==='bounded-optics')
    assert.equal(bound.span.a,sorn.lip);assert.equal(bound.until,sorn.witnessedEnd)
    assert.ok(bound.retain.every(p=>p.parent===crossings))
    assert.equal(source.at(east,{...eFrame}),undefined)
    assert.equal(missingLip.at(east,eFrame)?.status,'held')
    assert.equal(absentOriginal.at(east,eFrame)?.status,'held')
    eFrame.s=sorn.lip-.001;assert.equal(source.at(east,eFrame),undefined);eFrame.s=eastActual
    const originalRail=bound.retain[0],twin=originalRail.clone()
    stage.add(twin);assert.equal(source.at(east,eFrame)?.status,'held');twin.removeFromParent()
    originalRail.visible=false;assert.equal(source.at(east,eFrame)?.status,'held');originalRail.visible=true
    detached.add(originalRail);assert.equal(source.at(east,eFrame)?.status,'held');crossings.add(originalRail)
    const m2=run(0,'M2',10),m2frame=m2.train!
    Object.assign(m2frame,{s:eastActual,speed:6,doors:0,stop:undefined,next:11})
    const wrongLine=source.at(m2,m2frame)
    assert.ok(wrongLine?.status==='held');assert.equal(wrongLine.reason,'direction-and-line')

    // Exact finite route frame samples only. Further positions below are not
    // an end-to-end drive, and its CPU-only hits expose no draw handles.
    const check=(j:MetroJourney,s:number,next:number,reason:string,positive=false)=>{
      const frame=j.train!
      Object.assign(frame,{s,next,speed:6,doors:0,stop:undefined})
      update(j)
      const found=source.at(j,frame)
      assert.ok(found?.status==='held')
      assert.equal(found.reason,reason)
      assert.equal('retain' in found,false)
      assert.equal(found.retainedParts>0,positive)
      return found
    }
    check(east,sorn.witnessedEnd+.001,11,'no-matched-optics',true)
    check(east,sorn.approachEnd+.001,11,'no-matched-optics',true)
    check(east,sorn.kala+.001,12,'unmeasured-interval')
    check(east,14842.252155952412+.001,12,'no-matched-optics',true)
    check(east,15570.97027+.02,12,'direction-and-line')
    const west=run(1,'M2',2),westFrame=west.train!,[from,to]=westCutBounds
    assert.ok(west.toggleDoors())
    for(let i=0;westFrame.s<from&&i<2800;i++)west.advance(1/15,{power:1})
    assert.ok(westFrame.s>=from&&westFrame.s<from+3)
    const westActual=westFrame.s
    update(west)
    const obstruction=source.at(west,westFrame)
    assert.ok(obstruction?.status==='held');assert.equal(obstruction.reason,'terrain-occlusion')
    assert.equal(obstruction.span.a,from);assert.equal(obstruction.retainedParts,3)
    assert.equal('retain' in obstruction,false)
    westFrame.s=from-.001;assert.equal(source.at(west,westFrame),undefined);westFrame.s=westActual
    const tile=hydrate(await decodeEastAsset(await proof.original.checked('tiles/18_-12.rc')))
    const x=3480.8554037930976,z=-2121.866624696812
    const cut=originalWestKulosaariCut(metrosilta,data.directions,paths.metrosilta,stage,crossings,1,westActual)
    assert.ok(cut)
    stage.updateMatrixWorld(true)
    const cast=new Raycaster(new Vector3(x,16,z),new Vector3(0,-1,0))
    const steel=cast.intersectObject(cut[0]).find(h=>Math.abs(h.point.y-12.155)<.025);assert.ok(steel)
    const packedRise=localSurface(tile,x,z).y-steel.point.y
    assert.ok(Math.abs(packedRise-.39811)<.001)
    check(west,to+.001,4,'no-matched-optics',true)
    check(west,6572.020267755598+.001,4,'no-matched-optics',true)
    check(west,6857.020108561481+.02,5,'unmeasured-interval')
    assert.equal(qualifyOrdinaryManual({seal,data,service,approaches:paths.metrosilta,scene:stage,outer:detached,
      railClasses:new Set(['bore','city-eastern-track']),arrivals:new Map(),owners:()=>assert.fail('never request unsupported lease')},seal).reason,
      'rail-class')
    t.diagnostic(JSON.stringify({eastFirstActual:eastActual,westFirstActual:westActual,eastFirst:sorn.lip,westFirst:from,
      opticalPrefixEnd:sorn.witnessedEnd,confirmedPackedRise:packedRise,distinctSamples:9,
      cpuOnlyBridgeAndRedi:true,rendered:false,stageUnchanged:true,routeQualified:false}))
})
