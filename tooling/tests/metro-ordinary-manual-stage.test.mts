import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {webcrypto} from 'node:crypto'
import {test} from 'node:test'
import {Group,PerspectiveCamera,Scene} from 'three'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/metro/east-access/release.js'
import {activateReleasedEast,decodeEastAsset} from '../web/metro/east-access/contract.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {exactLocalCorridorSeal,openLocalCorridorBase} from '../web/metro/access/signed-local-corridor.js'
import {metroEastCabPractice,metroService} from '../web/metro/service.js'
import {M300_DOORS,m300DoorFrame} from '../web/metro/m300/geometry.js'
import type {Pedestrian} from '../web/core/session.js'
import {MetroJourney,type MetroStart} from '../web/metro/journey.js'
import {findManualPassengerOwner,manualPassengerProofSpan,manualSpanInventory} from '../web/metro/access/manual-span-inventory.js'
import {exactOrdinaryManualLaunch,ordinaryManualStage,qualifyOrdinaryManual,type ManualTerminalReceiver} from '../web/metro/access/ordinary-manual-stage.js'

const pack=process.env.RATIKKA_SIGNED_MANUAL_PACKAGE
const expectedApp='d91720630f03cd159ab4585d88644915d3318ef5'
const expectedSource='56dd26cf7b42679e9f408a67a1b87682f64630c096fe12b955559f9f0234d168'
const expectedCity='9d188efcf0ef4097342d533c2d59263f91b7885709953095b64fa2943f7fbba6'
const publicHost={hostname:'ratikka.emiliarepo.dev',pathname:'/',search:'',hash:''}
const localHost={...publicHost,hostname:'127.0.0.1'}
async function exact(){
  assert.ok(pack)
  if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto})
  const build=JSON.parse(readFileSync(join(pack,'delivery/local-only.json'),'utf-8'))
  assert.equal(build.publishCommit,expectedApp)
  assert.equal(build.appSource,expectedSource)
  assert.equal(build.revision,expectedCity)
  const bytes=(path:string)=>Uint8Array.from(readFileSync(join(pack!,path))).buffer
  const archive=await releasedMetroFiles(expectedCity,expectedSource,async name=>bytes('delivery/'+(name==='release.json'?name:'city/'+name)))
  assert.ok(archive)
  const original=async()=>bytes('package/dist/metro/access/local-base-companion.rc')
  const proof=await openLocalCorridorBase(archive,original,localHost)
  assert.ok(proof.accepted)
  const seal=exactLocalCorridorSeal(proof)
  assert.deepEqual(seal,{appSource:expectedSource,revision:expectedCity,profile:'ratikka:local-corridor-companion:v1'})
  assert.ok(seal&&Object.isFrozen(seal))
  const data=await activateReleasedEast(proof.original)
  const grade=gradePrototype(data)
  data.directions=grade.directions;data.stations=grade.stations
  const paths=await decodeEastAsset(await proof.original.checked('paths.rc')) as {metrosilta:unknown}
  return {data,proof,seal,archive,original,approaches:paths.metrosilta}
}
const directions=[0,1] as const
const lines=['M1','M2'] as const
const fresh=(direction:0|1,line:'M1'|'M2'):MetroStart=>({mode:'drive',index:0,direction,line,time:302400})

test('ordinary endpoint Cab Practice launches exactly four real runs; Ride/Explore and exact private admission remain distinct',
  {skip:!pack},async t=>{
    const {data,seal,proof,archive,original,approaches}=await exact()
    await assert.rejects(openLocalCorridorBase(archive,original,publicHost),/ordinary local root/)
    await assert.rejects(openLocalCorridorBase(archive,original,{...localHost,search:'?qa'}),/ordinary local root/)
    await assert.rejects(verifyMetroCompanion(archive,await archive.checked('metro-world.rc')),/Missing reviewed companion approval/)
    const stale=await openLocalCorridorBase({...archive,appSource:'a'.repeat(64)},original,localHost)
    assert.equal(exactLocalCorridorSeal(stale),undefined)
    assert.equal(exactLocalCorridorSeal({...proof}),undefined)
    const service=metroEastCabPractice(data),ride=metroService(data)
    assert.equal(ride.tapiola?.duties.length,876)
    assert.equal(service.tapiola,undefined)
    for(const dir of directions)for(const line of lines){
      const start=fresh(dir,line),j=new MetroJourney(service,[])
      j.start(start)
      assert.ok(exactOrdinaryManualLaunch(data,j,start))
      assert.equal(exactOrdinaryManualLaunch(data,j,{...start,index:1}),undefined)
      assert.equal(exactOrdinaryManualLaunch(data,j,{...start,line:line==='M1'?'M2':'M1'}),undefined)
      assert.equal(exactOrdinaryManualLaunch(data,j,{...start,mode:'ride'}),undefined)
      assert.deepEqual(j.route.runs.map(r=>[r.id,r.calls]),ride.routes[dir].runs.map(r=>[r.id,r.calls]))
      j.train!.speed=.05
      assert.equal(exactOrdinaryManualLaunch(data,j,start),undefined)
      for(const mode of ['ride','walk'] as const){
        const normal=new MetroJourney(ride,[])
        normal.start({...start,mode})
        assert.equal(normal.mode,mode)
        assert.equal(exactOrdinaryManualLaunch(data,normal,start),undefined)
      }
    }
    const inv=manualSpanInventory(data,approaches)
    assert.deepEqual(inv.spans.map(rows=>rows.length),[297,297])
    for(const dir of directions){
      const last=data.directions[dir].stops.at(-1)!.s,first=data.directions[dir].stops[0].s
      assert.equal(findManualPassengerOwner(inv,dir,last),inv.spans[dir].at(-1))
      assert.equal(findManualPassengerOwner(inv,dir,last+.001),undefined)
      assert.equal(findManualPassengerOwner(inv,dir,first-.001),undefined)
      assert.equal(findManualPassengerOwner({...inv},dir,first),undefined)
      assert.equal(manualPassengerProofSpan(inv,dir,last),undefined)
    }
    let touched=0
    const stage=new Scene(),outer=new Scene()
    const reviewer={data,seal,service,approaches,scene:stage,outer,arrivals:new Map(),owners:()=>{touched++;return undefined},
      railClasses:new Set<'bore'|'city-eastern-track'>(['bore','city-eastern-track'])}
    const result=qualifyOrdinaryManual(reviewer,seal)
    assert.equal(result.reason,'rail-class')
    assert.equal(touched,0,'held candidate should not walk all scene meshes before the first frame')
    assert.equal(qualifyOrdinaryManual({...reviewer,seal:Object.freeze({...seal})},Object.freeze({...seal})).reason,'terminal-source')
    const bad=structuredClone(approaches) as {rows:number[][]}[]
    bad[0].rows[0][0]-=.09
    assert.equal(qualifyOrdinaryManual({...reviewer,approaches:bad},seal).reason,'rail-inventory')
    t.diagnostic(JSON.stringify(result))
  })

test('coordinator unit: first active draw keeps the real Stage scene/camera object and rejects wrong rail and wrong walker',
  {skip:!pack},async t=>{
    const {data,seal,approaches}=await exact()
    const service=metroEastCabPractice(data),scene=new Scene(),outer=new Scene()
    // Node-only double of the not-yet-approved owner table and GPU adapter.
    // The same source defines real geometry and both door frames. This proves
    // transaction behavior, NOT clearance or admission on the actual map.
    const kept=new Group(),borrowed=new Group(),other=new Group(),wrong=new Group(),car=new Group()
    scene.add(kept,wrong);outer.add(borrowed,other,car)
    const eye=new PerspectiveCamera(),original=new PerspectiveCamera()
    const inv=manualSpanInventory(data,approaches)
    const railClasses=new Set(inv.spans.flat().map(r=>r.rail))
    const arrivals=new Map<0|1,ManualTerminalReceiver>()
    let walks=0,swapped=false,failFloor=false,badHandoff=false,drops=0,opens=0,draws=0,clock=0
    let walker:Pedestrian|null=null
    type Lease=NonNullable<ReturnType<Parameters<typeof ordinaryManualStage>[3]['beginSharedMetroCab']>>
    let held:Lease|undefined
    for(const dir of directions)arrivals.set(dir,{owner:kept,floor:p=>!failFloor&&p.every(Number.isFinite),
      clearFromSill:(sill,foot)=>!failFloor&&Math.abs(sill[1]-foot[1])<=.18,
      handoff:(lease,foot,camera)=>{
        assert.equal(lease,held);assert.equal(camera,original);assert.ok(foot.every(Number.isFinite))
        if(badHandoff)return true // Deliberate rejected unit double: the callback did not actually transfer.
        const [x,y,z]=foot
        walker={x,y,z,bearing:0,pitch:0};held=undefined;walks++
        return true
      }})
    const reviewer:Parameters<typeof qualifyOrdinaryManual>[0]={data,seal,service,approaches,scene,outer,arrivals,railClasses,
      owners:span=>({parts:[kept,swapped?other:borrowed],borrow:[swapped?other:borrowed],platform:span.platform?kept:undefined})}
    assert.equal(qualifyOrdinaryManual({...reviewer,arrivals:new Map()},seal).reason,'terminal-walker')
    failFloor=true
    assert.equal(qualifyOrdinaryManual(reviewer,seal).reason,'terminal-walker')
    failFloor=false
    assert.equal(qualifyOrdinaryManual({...reviewer,owners:()=>({parts:[wrong],borrow:[wrong]})},seal).reason,'rail-owner')
    const q=qualifyOrdinaryManual(reviewer,seal)
    assert.ok(q.grant)
    const stage={scene,camera:original,game:{get clock(){return clock},get walker(){return walker},
      get walking(){return !!walker},get metroSurfaceActive(){return !!held}},beginSharedMetroCab(t:number){
      assert.equal(held,undefined);opens++;clock=t;walker=null
      return held=Object.freeze({kind:'metro-manual-surface-clock' as const})
    },frameSharedMetroCab(lease:Lease,dt:number,t:number,pose:PerspectiveCamera){
      assert.equal(lease,held);assert.ok(t>=clock&&dt>=0)
      original.copy(pose,false);clock=t
      assert.equal(stage.camera,original)
      assert.equal(stage.scene,scene)
      assert.equal(kept.parent,scene)
      assert.equal(borrowed.parent?.parent,scene)
      assert.equal(car.parent?.parent,scene)
      assert.equal(other.parent,outer)
      draws++
      return true
    },endSharedMetroCab(lease:Lease){assert.equal(lease,held);held=undefined;drops++;return true}}
    const display={localClippingEnabled:false},s=fresh(0,'M1'),j=new MetroJourney(service,[])
    j.start(s)
    const cab=ordinaryManualStage(q.grant,j,s,stage)
    assert.ok(cab)
    assert.equal(cab.alight(original),false)
    assert.ok(cab.frame(display,0,eye,[car]))
    assert.equal(opens,1);assert.equal(draws,1);assert.equal(drops,0)
    assert.equal(display.localClippingEnabled,false)
    assert.equal(borrowed.parent,outer);assert.equal(car.parent,outer);assert.equal(kept.parent,scene)
    j.advance(.01,{})
    assert.ok(cab.frame(display,.01,eye,[car]))
    swapped=true
    assert.equal(cab.frame(display,.01,eye,[car]),false)
    assert.equal(drops,1);assert.equal(draws,2)
    assert.equal(cab.frame(display,.01,eye,[car]),false)
    assert.equal(opens,1,'a lost owner cannot fall back or reopen')
    assert.equal(walks,0)
    swapped=false
    const doors=new Map<0|1,number>()
    const nearDoor=(j:MetroJourney,door:number)=>{
      const f=j.train!,p=m300DoorFrame(j.route,f.s,door,j.route.stops[f.stop!].side,f.doors)!
      original.position.copy(p.sill).addScaledVector(p.out,-.25)
      original.position.y+=1.6
    }
    for(const dir of directions){
      const s=fresh(dir,'M2'),j=new MetroJourney(service,[])
      j.start(s)
      const proof=ordinaryManualStage(q.grant,j,s,stage)
      assert.ok(proof)
      assert.ok(proof.frame(display,0,eye,[car]))
      // Synthetic terminal berth in the unit test, deliberately not a drive.
      const f=j.train!,last=j.route.stops.length-1
      f.stop=last;f.s=j.route.stops[last].s;f.doors=1;f.speed=0
      assert.equal(proof.alight(eye),false,'wrong eye cannot leave the cab')
      assert.equal(proof.alight(original),false,'an eye away from the open physical sill cannot teleport to it')
      nearDoor(j,6)
      failFloor=true
      assert.equal(proof.alight(original),false,'lost original floor cannot leave the cab')
      failFloor=false
      for(let slot=0;slot<M300_DOORS.length;slot++){
        nearDoor(j,slot)
        if(proof.alight(original)){doors.set(dir,slot);break}
      }
      assert.ok(doors.has(dir),'test fixture must present an authentic physical door frame')
      assert.equal(held,undefined)
    }
    assert.equal(held,undefined)
    assert.equal(walks,2,'Node fixture accepted one correctly owned physical sill each way')
    const second=fresh(1,'M1'),stalled=new MetroJourney(service,[])
    stalled.start(second)
    const trial=ordinaryManualStage(q.grant,stalled,second,stage)!
    assert.ok(trial.frame(display,0,eye,[car]))
    stalled.train!.stop=15;stalled.train!.s=stalled.route.stops[15].s
    nearDoor(stalled,doors.get(1)!)
    badHandoff=true
    assert.equal(trial.alight(original),false)
    assert.equal(trial.closed,true)
    assert.equal(held,undefined)
    assert.equal(walks,2)
  })
