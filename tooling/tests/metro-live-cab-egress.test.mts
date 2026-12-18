import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {Group,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/metro/east-access/release.js'
import {openLocalCorridorBase,exactLocalCorridorSeal} from '../web/metro/access/signed-local-corridor.js'
import {activateReleasedEast,decodeEastAsset} from '../web/metro/east-access/contract.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {metroEastCabPractice} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {routesFrom} from '../web/core/route.js'
import {dutyRoutes,DutyTable} from '../web/core/duties.js'
import {fitBridges} from '../web/bridges/index.js'
import {Session} from '../web/core/session.js'
import {createM300} from '../web/metro/m300/index.js'
import {createCarriage} from '../web/metro/passengers/index.js'
import {createLiveCabEgress} from '../web/metro/access/live-cab-egress.js'
import {drawMetroInNativeStage} from '../web/metro/access/native-stage-frame.js'
import {metroControlMode} from '../web/gamepad/index.js'
import type {CabStudyInput} from '../web/metro/m300/cab-egress-study.js'

test('cab egress maps movement rather than steering a drive-mode camera',()=>{
  const metro={journey:{mode:'drive' as const},look:()=>{},zoom:()=>{}}
  assert.equal(metroControlMode(metro),'drive')
  assert.equal(metroControlMode({...metro,inputMode:'walk'}),'walk')
  assert.equal(metro.journey.mode,'drive','input does not change the actual owning lease or train state')
})

const pack=process.env.RATIKKA_MANUAL_EXACT_PACKAGE
test('normal M300 live egress walks the original mounted car, riders, lens and clock without mount authority',
  {skip:!pack},async t=>{
    if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto})
    const meta=JSON.parse(readFileSync(join(pack!,'delivery/local-only.json'),'utf8'))
    assert.deepEqual([meta.publishCommit,meta.revision,meta.publicationApproved],
      ['596c035d7b31fb38dc3aa8a14681b6f1bcc21580','2f7b9ad211f40a90f2b46ce9d9a4a29684bca916cfa046b0e1348bc8cc4f9d4a',false])
    const raw=(name:string)=>Uint8Array.from(readFileSync(join(pack!,name))).buffer
    const files=await releasedMetroFiles(meta.revision,meta.appSource,async name=>raw('delivery/'+(name==='release.json'?name:'city/'+name)))
    assert.ok(files)
    const proof=await openLocalCorridorBase(files,()=>Promise.resolve(raw('package/dist/metro/access/local-base-companion.rc')),
      {hostname:'127.0.0.1',pathname:'/',search:'',hash:''})
    assert.ok(exactLocalCorridorSeal(proof))
    await assert.rejects(verifyMetroCompanion(files,await files.checked('metro-world.rc')),/Missing reviewed companion approval/)
    const data=await activateReleasedEast(proof.original),grade=gradePrototype(data)
    data.stations=grade.stations;data.directions=grade.directions
    const service=metroEastCabPractice(data)
    const paths=await decodeEastAsset(await proof.original.checked('paths.rc')) as {
      bridges:Parameters<typeof fitBridges>[0];routes:Parameters<typeof fitBridges>[1];turns:unknown
    }
    const tab=await decodeEastAsset(await proof.original.checked('timetable.rc'))
    paths.bridges=fitBridges(paths.bridges,paths.routes)
    const routes=dutyRoutes(routesFrom(paths),paths.turns),table=new DutyTable(routes,tab,paths.turns)
    const ctx=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:160}):()=>{}})
    const old=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
    t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else Reflect.deleteProperty(globalThis,'document')})
    const measures=[]
    for(const dir of [0,1] as const)for(const [line,hz] of [['M1',15],['M2',60]] as const){
      const route=service.routes[dir],i=route.stops.length-1,stop=route.stops[i],station=route.stations[i]
      const j=new MetroJourney(service,[]),start={mode:'drive' as const,index:0,direction:dir,line,time:302400}
      j.start(start)
      const original=j.save(),issued=j.train;assert.ok(original?.train&&issued)
      assert.equal(j.stoppedCabEgressReady(),false,'ordinary route origin is not a final stop')
      const time=issued.run.calls[i].depart+issued.offset
      assert.ok(j.restore({...original,station:stop.station,stationName:station.fi,time,
        train:{...original.train,s:stop.s,speed:0,doors:0,stop:i,next:i,opening:false}}))
      assert.equal(j.train?.run,issued.run)
      const outer=new Scene(),stage=new Scene(),camera=new PerspectiveCamera(),prepEye=new PerspectiveCamera(),host=new Group()
      const stock=createM300({line}),unrelatedRide=createM300({line}),riders=createCarriage('high',113),road=new Group()
      stage.add(road)
      outer.add(stock.group,riders.group,unrelatedRide.group)
      t.after(()=>{stock.dispose();unrelatedRide.dispose();riders.dispose()})
      const lead=stock.leadCab;assert.ok(lead&&unrelatedRide.leadCab)
      stock.update(route,stop.s,0,stop.side);unrelatedRide.update(route,stop.s,0,stop.side)
      riders.update(stock,j.clock,0,false)
      const cab=stock.cab()
      camera.position.set(cab.x,cab.y,cab.z)
      camera.rotation.set(-.17,Math.atan2(-cab.tx,-cab.tz)+.013,0,'YXZ')
      const q0=camera.quaternion.clone(),startEye=camera.position.clone()
      const session=new Session(routes,table)
      const lease=session.beginMetroSurface(j.clock,camera.position);assert.ok(lease)
      const originalSeparation=session.separation
      assert.equal(createLiveCabEgress(stage,camera,session,j,lease,stock),undefined,'detached prep actor cannot acquire an egress')
      let egress:ReturnType<typeof createLiveCabEgress>
      let count=0,maxJump=0,leaseReleased=false
      const mock={localClippingEnabled:false}
      function trace(input:CabStudyInput={}){
        const before=camera.position.clone()
        const qNext=camera.quaternion.clone()
        j.advance(1/hz,{brake:1})
        stock.update(route,j.train!.s,j.train!.doors,stop.side)
        riders.update(stock,j.clock,0,false)
        prepEye.position.copy(startEye);prepEye.quaternion.copy(q0)
        assert.ok(drawMetroInNativeStage(mock,stage,host,[stock.group,riders.group],()=>{
          assert.ok(session.stepMetroSurface(lease!,j.clock,prepEye.position))
          camera.copy(prepEye,false)
          assert.equal(host.parent,stage);assert.equal(stock.group.parent,host);assert.equal(riders.group.parent,host)
          assert.equal(road.parent,stage);assert.equal(unrelatedRide.group.parent,outer)
          if(!egress){
            assert.equal(createLiveCabEgress(stage,camera,session,j,{...lease!},stock),undefined)
            egress=createLiveCabEgress(stage,camera,session,j,lease!,stock);assert.ok(egress)
          }else assert.ok(egress.frame(1/hz,input))
          assert.equal(camera.parent,null);assert.equal(session.clock,j.clock);assert.equal(session.rate,1)
          assert.equal(session.separation,originalSeparation);assert.ok(session.ownsMetroSurface(lease!))
          assert.equal(session.walker,null)
          assert.ok(camera.quaternion.equals(qNext))
          count++;return true
        }))
        assert.equal(stock.group.parent,outer);assert.equal(riders.group.parent,outer)
        assert.equal(host.parent,null);assert.equal(mock.localClippingEnabled,false)
        assert.equal(unrelatedRide.leadCab!.partition.leaf.rotation.y,0)
        maxJump=Math.max(maxJump,camera.position.distanceTo(before))
      }
      trace()
      assert.equal(camera.position.distanceTo(startEye),0)
      assert.ok(egress)
      trace()
      for(let k=0;k<hz*3&&!egress.standing;k++)trace({right:1})
      assert.ok(egress.standing,JSON.stringify(egress.view()))
      function near(x:number,z:number){
        assert.ok(egress)
        for(let k=0;k<hz*5;k++){
          const p=egress.view(),dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)
          if(d<.023){
            for(let n=0;n<Math.ceil(hz*.14);n++)trace()
            const q=egress.view();return Math.hypot(x-q.x,z-q.z)<.056
          }
          trace({right:dx/Math.max(.30,d),forward:-dz/Math.max(.30,d)})
        }
        return false
      }
      assert.ok(near(.61,-8.53)&&near(.075,-8.5),JSON.stringify(egress.view()))
      const renderLead=lead
      function closedIntersects(){
        const m=renderLead.car,ray=new Raycaster()
        m.updateWorldMatrix(true,true)
        const a=m.localToWorld(new Vector3(.075,2.23,-8.50)),b=m.localToWorld(new Vector3(.075,2.23,-7.85))
        ray.far=a.distanceTo(b);ray.set(a,b.sub(a).normalize())
        return ray.intersectObject(renderLead.partition.group,true).length
      }
      assert.ok(closedIntersects()>0)
      assert.ok(!near(.075,-7.78),'normal shut leaf stops live body')
      trace({partition:true})
      for(let k=0;k<hz;k++)trace()
      assert.equal(closedIntersects(),0,'same actual visible leaf cleared the actual contact aperture')
      assert.ok(near(.075,-7.78)&&near(.22,-7.45)&&near(0,-6.86),JSON.stringify(egress.view()))
      assert.ok(egress.aisle)
      assert.equal(session.walker,null,'in-cab egress does not fabricate a platform promotion')
      assert.ok(camera.quaternion.equals(q0))
      assert.ok(maxJump<=2.2/hz+.00005,JSON.stringify({maxJump,hz}))
      assert.equal(createLiveCabEgress(stage,camera,session,j,lease,stock),undefined,'detached actor cannot re-arm from the aisle')
      leaseReleased=session.releaseMetroSurface(lease)
      assert.equal(leaseReleased,true)
      measures.push({dir,line,hz,stop:stop.code,count,maxJump,sameCameraRemainsUnparented:camera.parent===null,
        unchangedPassengerActor:riders.group.parent===outer,door:lead.partition.leaf.rotation.y,platformPromoted:false})
    }
    t.diagnostic(JSON.stringify({app:meta.publishCommit,city:meta.revision,browser:false,registered:false,measures}))
  })
