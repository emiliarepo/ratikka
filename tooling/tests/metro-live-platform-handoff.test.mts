import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {Group,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/metro/east-access/release.js'
import {openLocalCorridorBase,exactLocalCorridorSeal} from '../web/metro/access/signed-local-corridor.js'
import {activateReleasedEast,decodeEastAsset,eastAccess} from '../web/metro/east-access/contract.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {metroEastCabPractice} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {routesFrom} from '../web/core/route.js'
import {dutyRoutes,DutyTable} from '../web/core/duties.js'
import {fitBridges,section} from '../web/bridges/index.js'
import {Session} from '../web/core/session.js'
import {createM300} from '../web/metro/m300/index.js'
import {createCarriage} from '../web/metro/passengers/index.js'
import {createLiveCabEgress} from '../web/metro/access/live-cab-egress.js'
import {drawMetroInNativeStage} from '../web/metro/access/native-stage-frame.js'
import {nativeManualTerminalReceivers,type ManualReceiverStage} from '../web/metro/access/native-manual-terminal-receiver.js'
import {bindManualFinalSill,m300SillBodySweep} from '../web/metro/access/manual-final-sill-study.js'
import {prepareLocalItisWest} from '../web/metro/access/local-itis-west.js'
import {exactOrdinaryManualLaunch} from '../web/metro/access/ordinary-manual-stage.js'
import {createTapiola} from '../web/metro/tapiola/index.js'
import {Ground,hydrate} from '../web/core/spatial.js'
import {fitEastTile} from '../web/metro/east-access/masks.js'
import type {CabStudyInput} from '../web/metro/m300/cab-egress-study.js'

const pack=process.env.RATIKKA_MANUAL_EXACT_PACKAGE
test('normal M300 and original receiver promote the live position, camera, clock and actual retained platform',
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
    const foundSeal=exactLocalCorridorSeal(proof);assert.ok(foundSeal)
    const seal=foundSeal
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
      const originalStage=new Scene(),landmarks=new Group()
      originalStage.add(landmarks)
      const eastern=eastAccess(data);assert.ok(eastern)
      const atlas=eastern.scene('high')
      landmarks.add(atlas.group)
      const ground=new Ground(proof.original.city,paths as ConstructorParameters<typeof Ground>[1],section)
      ground.eastAccess=atlas.street
      if(dir===0)for(const key of ['37_-24','38_-24','38_-25'])
        ground.tiles.set(key,fitEastTile(hydrate(await decodeEastAsset(await proof.original.checked('tiles/'+key+'.rc')) as Parameters<typeof hydrate>[0]),data))
      const west=dir===1?createTapiola(station,'high',{platform:station.platform[0][1],hall:-17.2,westHalf:-9,terminal:1},true):undefined
      if(west)landmarks.add(west.group)
      t.after(()=>{atlas.dispose();west?.dispose()})
      const itisWest=await prepareLocalItisWest(proof.original,data,originalStage)
      const scope={
        scene:originalStage,city:{east:atlas,tapiolaRoom:west,ground,layers:{landmarks}},
        localCorridor:{itisWest,manualSeal:seal,metro:data},
      } as unknown as ManualReceiverStage
      const wrongTile=dir===0?nativeManualTerminalReceivers(data,service,{...scope,city:{...scope.city,
        layers:{landmarks:new Group()}}}).get(dir):undefined
      assert.equal(wrongTile,undefined)
      const foundReceiver=nativeManualTerminalReceivers(data,service,scope).get(dir)?.live
      assert.ok(foundReceiver&&foundReceiver.current())
      const receiver=foundReceiver
      const j=new MetroJourney(service,west?.obstacles??atlas.obstacles,{
        pack:eastern.pack,supports:()=>true,platform:(id,d,from,to)=>atlas.platform(id,d,from,to)})
      const start={mode:'drive' as const,index:0,direction:dir,line,time:302400}
      j.start(start)
      const foundLaunch=exactOrdinaryManualLaunch(data,j,start)
      const original=j.save(),issued=j.train;assert.ok(original?.train&&issued&&foundLaunch)
      const launch=foundLaunch
      assert.equal(j.stoppedCabEgressReady(),false,'ordinary route origin is not a final stop')
      const time=issued.run.calls[i].depart+issued.offset
      assert.ok(j.restore({...original,station:stop.station,stationName:station.fi,time,
        train:{...original.train,s:stop.s,speed:0,doors:0,stop:i,next:i,opening:false}}))
      assert.equal(j.train?.run,issued.run)
      const outer=new Scene(),stage=originalStage,camera=new PerspectiveCamera(),prepEye=new PerspectiveCamera(),host=new Group()
      const stock=createM300({line}),unrelatedRide=createM300({line}),riders=createCarriage('high',113),road=new Group()
      stage.add(road)
      outer.add(stock.group,riders.group,unrelatedRide.group)
      t.after(()=>{stock.dispose();unrelatedRide.dispose();riders.dispose()})
      const foundLead=stock.leadCab;assert.ok(foundLead&&unrelatedRide.leadCab)
      const lead=foundLead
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
      let count=0,maxJump=0,maxPlanar=0,maxRise=0
      let sill:NonNullable<ReturnType<NonNullable<ReturnType<typeof bindManualFinalSill>>['startFromAisle']>>|undefined
      let sillRequested=false
      let inFrame=false
      const requests={wrongRoom:0,stale:0,wrongSide:0,wrongLease:0}
      const receipt=()=>JSON.stringify({active:!!sill,at:sill?.walker,door:j.train?.doors,look:camera.rotation.toArray()})
      const mock={localClippingEnabled:false}
      function trace(input:CabStudyInput={}){
        const before=camera.position.clone()
        const qNext=camera.quaternion.clone()
        j.advance(1/hz,{brake:1})
        stock.update(route,j.train!.s,j.train!.doors,stop.side)
        riders.update(stock,j.clock,0,false)
        prepEye.position.copy(sill?camera.position:startEye);prepEye.quaternion.copy(sill?camera.quaternion:q0)
        assert.ok(drawMetroInNativeStage(mock,stage,host,[stock.group,riders.group],()=>{
          assert.ok(session.stepMetroSurface(lease!,j.clock,prepEye.position))
          camera.copy(prepEye,false)
          assert.equal(host.parent,stage);assert.equal(stock.group.parent,host);assert.equal(riders.group.parent,host)
          assert.equal(road.parent,stage);assert.equal(unrelatedRide.group.parent,outer)
          if(!egress){
            assert.equal(createLiveCabEgress(stage,camera,session,j,{...lease!},stock),undefined)
            egress=createLiveCabEgress(stage,camera,session,j,lease!,stock);assert.ok(egress)
          }else{
            inFrame=true
            try{
              if(sill){
                const before=session.traffic
                if(j.train!.doors>.94&&requests.wrongSide===0){
                  assert.equal(sill.step(1/hz,input,stop.side==='right'?'left':'right'),false)
                  requests.wrongSide++
                }
                assert.ok(sill.step(1/hz,input,stop.side),receipt())
                if(sill.promoted)assert.equal(session.traffic,before,'promotion does not reset traffic')
                else if(requests.stale===0){assert.equal(sill.step(1/hz,input,stop.side),false);requests.stale++}
              }else{
                assert.ok(egress.frame(1/hz,input))
                if(sillRequested){
                  const room=receiver.room
                  const common={seal,data,scene:stage,outer,camera,session,room,stock:stock.group,car:lead.car,
                    floor:receiver.floor,bodyClear:receiver.bodyClear,stockClear:m300SillBodySweep(lead.car),
                    ownsFrame:()=>inFrame&&camera.parent===null&&receiver.current(),
                    promote:(owner:typeof lease,walker:MetroJourney['person'],velocity:{x:number;z:number})=>
                      j.adoptManualTerminalPlatform(session,owner!,walker,velocity)}
                  assert.equal(bindManualFinalSill({...common,room:new Group()},j,launch),undefined)
                  requests.wrongRoom++
                  const bound=bindManualFinalSill(common,j,launch)
                  assert.ok(bound)
                  assert.equal(bound.startFromAisle(egress.aisleReceipt(),{...lease!}),undefined)
                  requests.wrongLease++
                  sill=bound.startFromAisle(egress.aisleReceipt(),lease!)
                  assert.ok(sill&&j.toggleDoors(),receipt())
                  sillRequested=false
                }
              }
            }finally{inFrame=false}
          }
          assert.equal(camera.parent,null);assert.equal(session.clock,j.clock);assert.equal(session.rate,1)
          assert.equal(session.separation,originalSeparation)
          if(!sill?.promoted){assert.ok(session.ownsMetroSurface(lease!));assert.equal(session.walker,null)}
          else{assert.equal(session.walker,j.person);assert.ok(!session.ownsMetroSurface(lease!))}

          assert.ok(camera.quaternion.equals(qNext))
          count++;return true
        }))
        assert.equal(stock.group.parent,outer);assert.equal(riders.group.parent,outer)
        assert.equal(host.parent,null);assert.equal(mock.localClippingEnabled,false)
        assert.equal(unrelatedRide.leadCab!.partition.leaf.rotation.y,0)
        maxJump=Math.max(maxJump,camera.position.distanceTo(before))
        maxPlanar=Math.max(maxPlanar,Math.hypot(camera.position.x-before.x,camera.position.z-before.z))
        maxRise=Math.max(maxRise,Math.abs(camera.position.y-before.y))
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
      sillRequested=true
      trace()
      assert.ok(sill)
      const local=()=>lead.car.worldToLocal(new Vector3(sill!.walker.x,sill!.walker.y,sill!.walker.z))
      const side=stop.side==='left'?-1:1
      function toward(x:number,z:number){
        for(let k=0;k<hz*5;k++){
          const p=local(),dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)
          if(d<.023)return true
          trace({right:dx/Math.max(.30,d),forward:-dz/Math.max(.30,d)})
        }
        return false
      }
      assert.ok(toward(0,-6.20),receipt())
      for(let k=0;k<hz*4&&!sill.promoted;k++)trace({right:side})
      assert.ok(sill.promoted,receipt())
      const walker=session.walker,retainedRoom=receiver.room.parent
      assert.equal(walker,sill.walker);assert.equal(walker,j.person);assert.ok(receiver.current())
      assert.ok(j.frames(dir).some(f=>f.run===issued.run&&f.s===stop.s&&f.doors>.94))
      const parked=sill.walker,point=[parked.x,parked.y,parked.z]
      for(let k=0;k<5;k++){
        const clock=session.clock
        j.advance(1/hz,{right:side})
        assert.ok(drawMetroInNativeStage(mock,stage,host,[stock.group,riders.group],()=>{
          assert.equal(receiver.room.parent,retainedRoom);assert.ok(receiver.current())
          return session.shareWalk(j.clock,j.person,j.walkVelocity)
        }))
        assert.ok(session.clock>clock);assert.equal(session.walker,walker)
      }
      assert.ok(Math.hypot(parked.x-point[0],parked.z-point[2])>.025)
      assert.ok(Object.values(requests).every(v=>v>0))
      assert.ok(camera.quaternion.equals(q0))
      assert.ok(maxPlanar<=2.2/hz+.00005&&maxRise<=.46/hz+.011,JSON.stringify({maxJump,maxPlanar,maxRise,hz}))
      assert.equal(createLiveCabEgress(stage,camera,session,j,lease,stock),undefined,'detached actor cannot re-arm from the aisle')
      assert.equal(session.releaseMetroSurface(lease),false)
      measures.push({dir,line,hz,stop:stop.code,count,maxJump,maxPlanar,maxRise,sameCameraRemainsUnparented:camera.parent===null,
        unchangedPassengerActor:riders.group.parent===outer,door:lead.partition.leaf.rotation.y,platformPromoted:true,requests})
    }
    t.diagnostic(JSON.stringify({app:meta.publishCommit,city:meta.revision,browser:false,registered:false,measures}))
  })
