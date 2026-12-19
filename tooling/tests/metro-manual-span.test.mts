import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {Group,PerspectiveCamera,Scene} from 'three'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {activateReleasedEast} from '../web/metro/east-access/contract.js'
import {manualPassengerProofSpan,manualSpanInventory,resolveManualCommonRail} from '../web/metro/access/manual-span-inventory.js'
import {drawManualSpanInNativeStage} from '../web/metro/access/manual-span-frame.js'
import {eastRailDrawPlan} from '../web/metro/east/track-bounds.js'
import {createEastTracks} from '../web/metro/east/tracks.js'
import {boreDrawPlan,createBores} from '../web/metro/bore/index.js'
import {createStations} from '../web/metro/stations/index.js'
import {createKalasatama} from '../web/metro/kalasatama/index.js'
import {createRedi} from '../web/landmarks/redi/index.js'
import {createM300} from '../web/metro/m300/index.js'
import {routesFrom} from '../web/core/route.js'
import {fitBridges} from '../web/bridges/index.js'
import {dutyRoutes,DutyTable} from '../web/core/duties.js'
import {Session} from '../web/core/session.js'
import {metroEastCabPractice} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'

const archive=process.env.RATIKKA_METRO_PRIVATE_PACK
const revision='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
async function exact(){
  assert.ok(archive)
  const raw=(key:string)=>readFileSync(join(archive,key==='release.json'?key:'city/'+key))
  assert.equal(createHash('sha256').update(raw('release.json')).digest('hex'),revision)
  const app=JSON.parse(raw('metro-world.rc').toString()).core.appSourceSha256
  const files=await releasedMetroFiles(revision,app,async k=>Uint8Array.from(raw(k)).buffer)
  assert.ok(files)
  const data=await activateReleasedEast(files)
  const rc=async (name:string)=>JSON.parse(gunzipSync(Buffer.from(await files.checked(name))).toString())
  const paths=await rc('paths.rc')
  const inv=manualSpanInventory(data,paths.metrosilta)
  return {data,inv,paths,rc}
}
test('exact compiled rail chunk, walled portal and real REDI deck joins populate both full route inventories, not new authority',
  {skip:!archive},async t=>{
    const {data,inv,paths}=await exact()
    assert.equal(inv.publicationApproved,false);assert.equal(inv.stations.length,16)
    const bore=boreDrawPlan(data.directions,data.stations),east=eastRailDrawPlan(data.directions)
    assert.ok(bore.length>350&&east.length>150)
    const stats=[]
    for(const d of data.directions){
      const rows=inv.spans[d.id],first=d.stops[0],last=d.stops.at(-1)!
      assert.equal(rows[0].a,first.s);assert.equal(rows.at(-1)!.b,last.s)
      let prior=first.s
      const covered=new Set<string>(),over=new Set<string>()
      for(const r of rows){
        assert.ok(Math.abs(r.a-prior)<1e-6);assert.ok(r.b>r.a);prior=r.b
        covered.add(r.environment)
        if(r.qualification!=='passenger-proof-only')over.add(r.rail)
      }
      assert.equal(covered.size,3)
      assert.ok(over.has('city-eastern-track')&&over.has('bore'))
      const c=d.stops.find(s=>s.station==='1000103')!,k=d.stops.find(s=>s.station==='1000107')!
      const westOfC=rows.find(r=>r.a<=c.s&&c.s<r.b)!
      const atCentral=manualPassengerProofSpan(inv,d.id,c.s+(d.id?-.001:.001))
      const atKala=manualPassengerProofSpan(inv,d.id,k.s+(d.id?.001:-.001))
      assert.ok(atCentral&&atKala)
      assert.equal(westOfC.rail,'bore');assert.equal(atCentral.platform,c.station)
      assert.equal(atKala.rail,'city-redi-deck');assert.equal(atKala.platform,k.station)
      assert.equal(manualPassengerProofSpan(inv,d.id,d.stops.find(p=>p.station==='1000109')!.s),undefined)
      assert.equal(manualPassengerProofSpan({...inv},d.id,c.s),undefined)
      assert.ok(rows.some(r=>r.rail==='city-kulosaari-cut'&&r.environment==='mixed-portal'))
      stats.push({d:d.id,rows:rows.length,passengerScoped:rows.filter(r=>r.qualification==='passenger-proof-only').length,
        intentionallyDetached:rows.filter(r=>r.qualification==='intentionally-detached').length})
    }
    assert.throws(()=>manualSpanInventory({...data},paths.metrosilta),/Exact private/)
    const altered=structuredClone(paths.metrosilta);altered[0].rows[0][0]-=.09
    assert.throws(()=>manualSpanInventory(data,altered),/endpoint disagrees|Wrong authored/)
    t.diagnostic(JSON.stringify({bore:bore.length,east:east.length,stats}))
})
test('one original Stage draw keeps an actual covered Central room or original REDI rail and real Kalasatama platform, never both',
  {skip:!archive},async t=>{
    const {data,inv,paths,rc}=await exact()
    const context=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:180}):()=>{}})
    const restore=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
    t.after(()=>{if(restore)Object.defineProperty(globalThis,'document',restore);else Reflect.deleteProperty(globalThis,'document')})
    paths.bridges=fitBridges(paths.bridges,paths.routes)
    const trams=dutyRoutes(routesFrom(paths),paths.turns),table=new DutyTable(trams,await rc('timetable.rc'),paths.turns)
    const g=new Session(trams,table),scene=new Scene(),outer=new Scene(),landmarks=new Group(),host=new Group()
    const stageActors=[new Group(),new Group(),new Group()]
    scene.add(landmarks,...stageActors)
    const bores=createBores(data.directions,data.stations,'light')
    const rooms=createStations(data.stations.filter(s=>s.id==='1000103'),'light',false,data.stations)
    const kala=createKalasatama('light',true)
    const redi=createRedi(true,true,true,true)
    const train=createM300({detail:'far'}),cab=new MetroJourney(metroEastCabPractice(data),[])
    outer.add(bores.group,rooms.group,train.group)
    landmarks.add(kala.group,redi.group)
    t.after(()=>{bores.dispose();rooms.dispose();kala.dispose();redi.dispose();train.dispose()})
    const originalCamera=new PerspectiveCamera(),otherEye=new PerspectiveCamera()
    const display={localClippingEnabled:false}
    const route=cab.service.routes[0]
    const c=route.stops.find(s=>s.station==='1000103')!,k=route.stops.find(s=>s.station==='1000107')!
    const lease=g.beginMetroSurface(302400,route.pose(c.s))
    assert.ok(lease);assert.equal(g.walker,null)
    const clock=302400
    for(const [i,where] of [c,k].entries()){
      const s=where.s-.001+(i?0:.002),span=manualPassengerProofSpan(inv,0,s)
      assert.ok(span)
      train.update(route,s,1,where.side)
      const cameraPose=route.pose(s)
      otherEye.position.set(cameraPose.x,cameraPose.y+2,cameraPose.z)
      const bore=bores.chunks.find(o=>o.owner.direction===0&&o.owner.a<=s&&s<o.owner.b)
      const track=i===0?bore?.group:redi.group.getObjectByName('Junatie ja Kalasataman metroasema')
      const platform=i===0?rooms.group.children.find(o=>o.userData.stationId==='1000103'):kala.group
      assert.ok(track&&platform)
      const originalTrackParent=track.parent,originalPlatformParent=platform.parent
      const p=i===0?'borrow-compiled':'keep-original'
      const proof={inventory:inv,dir:0 as const,s,stage:scene,outerWorld:outer,host,cityLandmarks:landmarks,compiledBore:bores,
        rail:{key:span.key,object:track,placement:p as 'borrow-compiled'|'keep-original'},
        platform:{key:where.station,object:platform,placement:p as 'borrow-compiled'|'keep-original'},
        vehicles:[train.group],stageActors}
      let calls=0
      const render=()=>{
        calls++
        assert.ok(g.stepMetroSurface(lease,clock+(i+1)*.1,otherEye.position))
        originalCamera.copy(otherEye,false)
        assert.equal(originalCamera.position.distanceTo(otherEye.position),0)
        const submitted=new Map<object,number>()
        scene.traverse(o=>submitted.set(o,(submitted.get(o)??0)+1))
        for(const o of [track,platform,train.group,...stageActors])assert.equal(submitted.get(o),1)
        assert.equal(scene.children.filter(x=>x===host).length,1)
        if(i===1){assert.equal(track.parent,originalTrackParent);assert.equal(platform.parent,originalPlatformParent)}
        return true
      }
      assert.equal(drawManualSpanInNativeStage(display,{...proof,rail:{...proof.rail,key:span.key+'-wrong'}},render),false)
      assert.equal(drawManualSpanInNativeStage(display,{...proof,vehicles:[train.group,train.group]},render),false)
      if(i===0){
        const impostor=track.clone()
        outer.add(impostor)
        assert.equal(drawManualSpanInNativeStage(display,{...proof,rail:{...proof.rail,object:impostor}},render),false)
      }
      assert.equal(drawManualSpanInNativeStage(display,{...proof,stageActors:[...stageActors,platform]},render),false)
      assert.equal(calls,0)
      assert.equal(drawManualSpanInNativeStage(display,proof,render),true)
      assert.equal(calls,1)
      assert.equal(track.parent,originalTrackParent);assert.equal(platform.parent,originalPlatformParent)
      assert.equal(train.group.parent,outer);assert.equal(host.parent,null)
      assert.equal(host.children.length,0);assert.equal(display.localClippingEnabled,false)
      assert.throws(()=>drawManualSpanInNativeStage(display,proof,()=>{throw Error('one original draw failed')}),/one original/)
      assert.equal(host.parent,null);assert.equal(host.children.length,0)
      assert.equal(train.group.parent,outer);assert.equal(display.localClippingEnabled,false)
    }
    assert.ok(g.releaseMetroSurface(lease));assert.equal(g.walker,null);assert.equal(g.metroSurfaceActive,false)
})

test('the two shared owner contracts retain exact original mesh identity in both directions without cab authority',
  {skip:!archive},async t=>{
    const {data,inv}=await exact()
    const stage=new Scene(),legacy=new Scene(),cityLandmarks=new Group(),duplicateHost=new Group()
    stage.add(cityLandmarks,duplicateHost)
    const bore=createBores(data.directions,data.stations,'light'),east=createEastTracks(data.directions,data.stations,false)
    legacy.add(bore.group);cityLandmarks.add(east.group)
    t.after(()=>{bore.dispose();east.dispose()})
    const counts=[]
    for(const dir of [0,1] as const){
      const group=inv.spans[dir].filter(p=>p.qualification==='intentionally-detached')
      const western=group.filter(p=>p.rail==='bore'),eastern=group.filter(p=>p.rail==='city-eastern-track')
      const rest=group.filter(p=>!western.includes(p)&&!eastern.includes(p))
      assert.equal(rest.length,5)
      counts.push([dir,western.length,eastern.length,rest.length])
      const q={inventory:inv,dir,stage,outerWorld:legacy,cityLandmarks}
      const resolve=(span:typeof group[number],compiled:object)=>resolveManualCommonRail({...q,s:(span.a+span.b)/2,compiled})
      for(const p of western){
        const plan=resolve(p,bore)
        assert.equal(plan?.kind,'borrow-western-bore')
        assert.equal(plan.span,p)
        assert.equal(plan.gate,'manual-provenance-only')
        assert.equal(plan.parts[0].parent,bore.group)
      }
      for(const p of eastern){
        const plan=resolve(p,east)
        assert.equal(plan?.kind,'retain-eastern-stage-rail')
        assert.equal(plan.span,p);assert.equal(plan.gate,'manual-provenance-only')
        assert.ok(plan.parts.length>=1&&plan.parts.every(part=>part.parent===east.group))
      }
      for(const p of rest){assert.equal(resolve(p,bore),undefined);assert.equal(resolve(p,east),undefined)}
      const westernRoom=western.find(p=>p.platform)!,westernTunnel=western.find(p=>!p.platform)!
      assert.ok(westernRoom&&westernTunnel)
      assert.notEqual(resolve(westernRoom,bore)?.parts[0],resolve(westernTunnel,bore)?.parts[0])
      const eastCovered=eastern.find(p=>p.environment==='covered')!,eastOpen=eastern.find(p=>p.environment==='shared-city-at-grade')!
      assert.ok(eastCovered&&eastOpen)
      assert.notEqual(resolve(eastCovered,east)?.parts[0],resolve(eastOpen,east)?.parts[0])
      assert.equal(resolve(westernRoom,{...bore}),undefined)
      assert.equal(resolve(eastCovered,{...east}),undefined)
      assert.equal(resolve(westernRoom,east),undefined)
      assert.equal(resolve(eastCovered,bore),undefined)
      assert.equal(resolveManualCommonRail({...q,inventory:{...inv},s:(westernRoom.a+westernRoom.b)/2,compiled:bore}),undefined)
      const original=resolve(westernRoom,bore)!.parts[0]
      duplicateHost.add(original)
      assert.equal(resolve(westernTunnel,bore),undefined,'do not borrow from a second bore while a known chunk still belongs to Stage')
      bore.group.add(original)
      const originalEast=resolve(eastCovered,east)!.parts[0]
      legacy.add(originalEast)
      assert.equal(resolve(eastOpen,east),undefined,'existing eastern mesh in detached world must veto otherwise valid Stage rail')
      east.group.add(originalEast)
      // CPU-only membership test: true pre-mounted rail should appear in
      // one original scene submission and never be re-parented to a host.
      const eastParts=resolve(eastOpen,east)!.parts
      const renderCounts=new Map()
      stage.traverse(part=>renderCounts.set(part,(renderCounts.get(part)??0)+1))
      assert.ok(eastParts.every(part=>part.parent===east.group&&renderCounts.get(part)===1))
    }
    assert.deepEqual(counts,[[0,158,87,5],[1,157,86,5]])
    east.dispose()
    const p=inv.spans[0].find(p=>p.rail==='city-eastern-track')!
    assert.equal(resolveManualCommonRail({inventory:inv,dir:0,s:(p.a+p.b)/2,stage,outerWorld:legacy,cityLandmarks,compiled:east}),undefined)
  })
