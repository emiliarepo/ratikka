import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {webcrypto} from 'node:crypto'
import {test} from 'node:test'
import {Group,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {openLocalCorridorBase,exactLocalCorridorSeal} from '../web/metro/access/signed-local-corridor.js'
import {activateReleasedEast,decodeEastAsset,eastAccess} from '../web/metro/east-access/contract.js'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/metro/east-access/release.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {metroEastCabPractice} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {createTapiola,exactNativeTapiolaRoom} from '../web/metro/tapiola/index.js'
import {ITAKESKUS} from '../web/metro/itakeskus/layout.js'
import {m300CabEgressStockStudy} from '../web/metro/m300/cab-egress-stock-study.js'
import {createM300CabEgressStudy,type CabStudyBody,type CabStudyInput} from '../web/metro/m300/cab-egress-study.js'
import {prepareManualFinalSillStudy} from '../web/metro/access/manual-final-sill-study.js'
import {dutyRoutes,DutyTable} from '../web/core/duties.js'
import {routesFrom} from '../web/core/route.js'
import {fitBridges} from '../web/bridges/index.js'
import {Session} from '../web/core/session.js'
import type {Point} from '../web/metro/stations/frame.js'
import type {EasternScene} from '../web/metro/east-access/scene.js'
import {stepWalker} from '../web/core/stride.js'

const pack=process.env.RATIKKA_MANUAL_EXACT_PACKAGE
test('exact joined manual cab, lead passenger door and native same-Session platform study',
  {skip:!pack},async t=>{
    if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto})
    const meta=JSON.parse(readFileSync(join(pack!,'delivery/local-only.json'),'utf8'))
    assert.deepEqual([meta.publishCommit,meta.revision,meta.publicationApproved],
      ['596c035d7b31fb38dc3aa8a14681b6f1bcc21580','2f7b9ad211f40a90f2b46ce9d9a4a29684bca916cfa046b0e1348bc8cc4f9d4a',false])
    const raw=(name:string)=>Uint8Array.from(readFileSync(join(pack!,name))).buffer
    const load=async(name:string)=>raw('delivery/'+(name==='release.json'?name:'city/'+name))
    const files=await releasedMetroFiles(meta.revision,meta.appSource,load);assert.ok(files)
    const proof=await openLocalCorridorBase(files,()=>Promise.resolve(raw('package/dist/metro/access/local-base-companion.rc')),
      {hostname:'127.0.0.1',pathname:'/',search:'',hash:''})
    const seal=exactLocalCorridorSeal(proof);assert.ok(seal)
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
    const reports=[],eastern=eastAccess(data);assert.ok(eastern)
    for(const dir of [0,1] as const)for(const line of ['M1','M2'] as const)for(const hz of [15,60]){
      const s=service.routes[dir],i=s.stops.length-1,stop=s.stops[i],station=s.stations[i],level=station.platform[0][1]
      const scene=new Scene(),outer=new Scene(),camera=new PerspectiveCamera(),layer=new Group()
      scene.add(layer,camera)
      const atlas:EasternScene=eastern.scene('high')
      const west=dir===0?undefined:createTapiola(station,'high',{platform:level,hall:-17.2,westHalf:-9,terminal:1},true)
      const room:Group=!west?atlas.itisArtwork:west.group
      if(!west)layer.add(atlas.group)
      else {layer.add(west.group);assert.equal(exactNativeTapiolaRoom(west,station),room)}
      const j=new MetroJourney(service,west?.obstacles??atlas.obstacles,
        {pack:eastern.pack,supports:()=>true,platform:(id,d,a,b)=>atlas.platform(id,d,a,b)})
      const session=new Session(routes,table),hold=session.clock,roads={starts:0,ticks:0}
      session.roads={begin(){roads.starts++},room:()=>Infinity,advance(dt){if(dt)roads.ticks++}}
      const art=m300CabEgressStockStudy(),{car,stock}=art
      layer.add(stock.group)
      t.after(()=>{art.dispose();atlas.dispose();west?.dispose()})
      const start={mode:'drive' as const,index:0,direction:dir,line,time:302400}
      j.start(start)
      const run=j.train!.run,offset=j.train!.offset
      const ray=new Raycaster(),inRoom=new Raycaster(),direction=new Vector3(),down=new Vector3(0,-1,0)
      const w=(x:number,y:number,z:number)=>car.localToWorld(new Vector3(x,y,z))
      const segment=(a:Vector3,b:Vector3,owner:Group,tool:Raycaster)=>{
        tool.far=direction.copy(b).sub(a).length()
        if(tool.far<.00001)return []
        tool.near=.000005;tool.set(a,direction.normalize())
        return tool.intersectObject(owner,true)
      }
      const floor=(x:number,z:number)=>{
        inRoom.set(new Vector3(x,level+.16,z),down);inRoom.near=1e-5;inRoom.far=.28
        return inRoom.intersectObject(room,true).find(h=>Math.abs(h.point.y-level)<=.025)?.point.y
      }
      let blocked:unknown
      const stockClear=(from:Point,to:Point)=>{
        for(const h of [.17,.55,1.1,1.64,1.77])for(const z of [-.25,0,.25]){
          const along=new Vector3(0,0,1).transformDirection(car.matrixWorld)
          const a=new Vector3(from[0],from[1]+h,from[2]).addScaledVector(along,z),b=new Vector3(to[0],to[1]+h,to[2]).addScaledVector(along,z)
          const hits=segment(a,b,car,ray)
          if(hits.length){blocked={by:'stock',from,to,h,z,hit:hits[0].point.toArray()};return false}
        }
        return true
      }
      const bodyClear=(a:Point,b:Point)=>{
        if(dir===0)return !atlas.walker(ITAKESKUS)!.obstructed(a,b)
        for(const h of [.1,.55,1.16,1.64]){
          if(segment(new Vector3(a[0],a[1]+h,a[2]),new Vector3(b[0],b[1]+h,b[2]),room,inRoom).length)return false
        }
        return true
      }
      scene.updateMatrixWorld(true)
      const pending=prepareManualFinalSillStudy({seal,data,scene,outer,camera,session,room,stock:stock.group,car,stockClear,bodyClear,floor},j,start)
      assert.ok(pending)
      const original=j.save(),time=run.calls[i].depart+offset
      assert.ok(original?.train)
      assert.ok(j.restore({...original,station:stop.station,stationName:station.fi,time,train:{...original.train,s:stop.s,speed:0,doors:0,next:i,stop:i,opening:false}}))
      assert.equal(j.train?.run,run)
      stock.update(s,stop.s,0,stop.side);scene.updateMatrixWorld(true)
      const cab=stock.cab(),local=car.worldToLocal(new Vector3(cab.x,cab.y,cab.z))
      const yaw=Math.atan2(cab.tx,-cab.tz),pitch=.08
      camera.position.set(cab.x,cab.y,cab.z);camera.rotation.set(pitch,-yaw,0,'YXZ')
      const lease=session.beginMetroSurface(j.clock,camera.position);assert.ok(lease)
      const identity={separation:session.separation,velocity:session.velocity,elapsed:session.elapsed}
      let seen:CabStudyBody|undefined,angle=0
      const contact=(_previous:Readonly<CabStudyBody>,body:Readonly<CabStudyBody>)=>{
        if(seen&&Math.hypot(body.x-seen.x,body.z-seen.z,body.footZ-seen.footZ,body.torsoLow-seen.torsoLow)<.046)return true
        const a=seen??body
        for(const [aY,bY] of [[a.torsoLow+.016,body.torsoLow+.016],[a.headY-.02,body.headY-.02],[a.y-.45,body.y-.45]]){
          for(const [x,z] of [[0,0],[0,-.25],[0,.25],[-.25,0],[.25,0]]){
            const hit=segment(w(a.x+x,aY,a.z+z),w(body.x+x,bY,body.z+z),car,ray)
            if(hit.length){blocked={by:'cab',body,angle,hit:car.worldToLocal(hit[0].point.clone()).toArray()};return false}
          }
        }
        for(const [x,z] of [[0,0],[-.101,0],[.101,0],[0,-.101],[0,.101]]){
          if(!segment(w(body.x+x,1.26,body.footZ+z),w(body.x+x,.98,body.footZ+z),car,ray)
            .some(h=>Math.abs(car.worldToLocal(h.point.clone()).y-1.1)<.014))return false
        }
        seen={...body};return true
      }
      const owners={stage:scene,camera,clock:session,stock:stock.group}
      const egress=createM300CabEgressStudy({x:local.x,y:local.y,z:local.z,bearing:0,pitch},owners,contact)
      assert.ok(egress)
      assert.equal(pending.startFromAisle(egress,lease),undefined,'fixed driver eye must fail')
      let anyJump=0
      function advance(){
        const before=j.clock
        j.advance(1/hz,{brake:1})
        assert.ok(Math.abs(j.clock-before-1/hz)<1e-7)
        assert.ok(session.stepMetroSurface(lease!,j.clock,camera.position))
        stock.update(s,j.train!.s,j.train!.doors,stop.side);scene.updateMatrixWorld(true)
      }
      const get=()=>egress.snapshot().body
      function cabStep(input:CabStudyInput={}){
        advance()
        const before=camera.position.clone()
        const next=egress!.step(input,1/hz,{...owners,time:j.clock,speed:j.train!.speed,traction:j.handle.power,
          brakeSecured:j.handle.brake===1,outerDoorsLocked:j.train!.doors===0})
        angle=next.doorAngle;art.leaf(angle)
        camera.position.copy(w(next.body.x,next.body.y,next.body.z))
        anyJump=Math.max(anyJump,camera.position.distanceTo(before))
      }
      function near(x:number,z:number,tick:(p:CabStudyInput)=>void,at:()=>{x:number;z:number}){
        for(let k=0;k<hz*6;k++){
          const p=at(),dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)
          if(d<.023){
            for(let d=0;d<Math.ceil(hz*.14);d++)tick({})
            const q=at();return Math.hypot(x-q.x,z-q.z)<.056
          }
          tick({right:dx/Math.max(.30,d),forward:-dz/Math.max(.30,d)})
        }
        return false
      }
      cabStep({leaveSeat:true})
      for(let k=0;k<hz*2&&get().phase!=='standing';k++)cabStep({right:1})
      assert.equal(get().phase,'standing',JSON.stringify({blocked,last:get()}))
      assert.ok(near(.61,-8.53,cabStep,get)&&near(.075,-8.50,cabStep,get),JSON.stringify({blocked,last:get()}))
      assert.ok(!near(.075,-7.78,cabStep,get),'actual drawn partition blocks closed')
      cabStep({partition:true});for(let n=0;n<hz;n++)cabStep()
      assert.ok(angle>1.45,'real hinged leaf mesh has swung open')
      assert.ok(near(.075,-7.78,cabStep,get)&&near(.22,-7.45,cabStep,get)&&near(0,-6.86,cabStep,get),JSON.stringify({blocked,last:get()}))
      assert.equal(pending.startFromAisle(egress,{...lease}),undefined,'copied lease cannot touch the camera')
      const transfer=pending.startFromAisle(egress,lease)
      assert.ok(transfer,'continuous verified standing aisle witness')
      const inverse=()=>car.worldToLocal(new Vector3(transfer!.walker.x,transfer!.walker.y,transfer!.walker.z))
      function sillStep(input:CabStudyInput={}){
        const prior=camera.position.clone();advance()
        const liveTraffic=session.traffic,liveElapsed=session.elapsed
        assert.ok(transfer!.step(1/hz,input,stop.side))
        if(transfer!.promoted){assert.equal(session.traffic,liveTraffic);assert.equal(session.elapsed,liveElapsed)}
        anyJump=Math.max(anyJump,camera.position.distanceTo(prior))
      }
      assert.ok(near(0,-6.20,sillStep,inverse),JSON.stringify({blocked,last:inverse().toArray()}))
      const sign=stop.side==='left'?-1:1
      assert.ok(!near(sign*2.34,-6.20,sillStep,inverse),'outer leaves block closed')
      advance()
      const wrong=inverse().toArray()
      assert.equal(transfer.step(1/hz,{right:sign},stop.side==='left'?'right':'left'),false)
      assert.deepEqual(inverse().toArray(),wrong)
      // Wrong side and time rejection leave the boundary unadvanced; step
      // again using the same real tick with no walking input.
      assert.ok(transfer.step(1/hz,{},stop.side))
      assert.equal(transfer.step(1/hz,{},stop.side),false)
      assert.ok(j.toggleDoors())
      for(let n=0;n<hz*3;n++)sillStep()
      assert.ok(j.train!.doors>=.94)
      const immutableQ=camera.quaternion.clone()
      for(let n=0;n<hz*5&&!transfer.promoted;n++)sillStep({right:sign})
      assert.ok(transfer.promoted,JSON.stringify({blocked,p:inverse().toArray(),body:transfer.walker,floor:floor(transfer.walker.x,transfer.walker.z)}))
      const actor=session.walker!
      assert.equal(actor,transfer.walker);assert.equal(actor,j.person);assert.equal(session.separation,identity.separation)
      assert.equal(session.velocity,identity.velocity)
      assert.equal(session.clock,j.clock);assert.notEqual(session.clock,hold);assert.equal(session.rate,1)
      assert.equal(session.metroSurfaceActive,false);assert.equal(roads.starts,1)
      assert.ok(camera.quaternion.equals(immutableQ));assert.ok(anyJump<=2.2/hz+.004)
      assert.equal(session.releaseMetroSurface(lease),false)
      const adopted=[actor.x,actor.y,actor.z]
      const turnVelocity={...session.velocity}
      for(let m=0;m<5;m++){
        // Apply original platform contact before the unchanged surface
        // session's next actor/timetable tick. No new walker or menu clock.
        stepWalker(actor,turnVelocity,{right:sign},1/hz,j)
        assert.ok(session.shareWalk(session.clock+1/hz,actor,turnVelocity))
      }
      assert.equal(session.walker,actor)
      assert.ok(Math.hypot(actor.x-adopted[0],actor.z-adopted[2])>.025)
      reports.push({dir,line,hz,station:stop.code,side:stop.side,slot:pending.slot,adopted,end:[actor.x,actor.y,actor.z],
        anyJump,roadTicks:roads.ticks,clock:session.clock,originalStage:camera.parent===scene})
    }
    t.diagnostic(JSON.stringify({app:meta.publishCommit,archive:meta.revision,browser:false,registered:false,reports}))
  })
