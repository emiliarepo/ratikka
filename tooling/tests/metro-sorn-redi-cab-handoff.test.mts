import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {webcrypto} from 'node:crypto'
import {test} from 'node:test'
import {Group,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/metro/east-access/release.js'
import {activateReleasedEast,decodeEastAsset} from '../web/metro/east-access/contract.js'
import {openLocalCorridorBase} from '../web/metro/access/signed-local-corridor.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {rediRailJoinHalf,sornRediCabHandoffStudy} from '../web/metro/access/sorn-redi-cab-handoff.js'
import {sornOriginalEastCab} from '../web/metro/access/sorn-east-cab-owner.js'
import {drawMetroInNativeStage} from '../web/metro/access/native-stage-frame.js'
import {createMetrosilta,originalEastSornApproach} from '../web/metrosilta/index.js'
import {createRedi,originalRediMetro} from '../web/landmarks/redi/index.js'
import {createKalasatama,originalKalasatamaCabPlatform} from '../web/metro/kalasatama/index.js'
import {createM300} from '../web/metro/m300/index.js'
import {m300DoorFrame,M300_DOORS} from '../web/metro/m300/geometry.js'
import {metroEastCabPractice} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {routesFrom} from '../web/core/route.js'
import {Session} from '../web/core/session.js'
import {DutyTable,dutyRoutes} from '../web/core/duties.js'
import {fitBridges} from '../web/bridges/index.js'

const sealed=process.env.RATIKKA_REDI_MANUAL_PACKAGE
type Paths=Parameters<typeof routesFrom>[0]&{metrosilta:unknown;bridges:Parameters<typeof fitBridges>[0];
  turns:Parameters<typeof dutyRoutes>[1];routes:Parameters<typeof fitBridges>[1]}
test('exact current eastbound open approach hands to original REDI rail and near/far Stage owners at 15 and 60 Hz',
  {skip:!sealed},async t=>{
    if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto})
    const meta=JSON.parse(readFileSync(join(sealed!,'delivery/local-only.json'),'utf-8'))
    assert.equal(meta.publishCommit,'95d10f3ae1895d0f5f1e4f1cd036916be47078d7')
    assert.equal(meta.revision,'331d761ffcb350e7c07fd8f819837e2dc692bde7dd775470e87f464905d84cb8')
    const raw=(name:string)=>Uint8Array.from(readFileSync(join(sealed!,name))).buffer
    const load=async(name:string)=>raw('delivery/'+(name==='release.json'?name:'city/'+name))
    const files=await releasedMetroFiles(meta.revision,meta.appSource,load);assert.ok(files)
    const host={hostname:'127.0.0.1',pathname:'/',search:'',hash:''}
    const original=async()=>raw('package/dist/metro/access/local-base-companion.rc')
    const proof=await openLocalCorridorBase(files,original,host)
    await assert.rejects(verifyMetroCompanion(files,await files.checked('metro-world.rc')),/Missing reviewed companion approval/)
    const data=await activateReleasedEast(proof.original),grade=gradePrototype(data)
    data.stations=grade.stations;data.directions=grade.directions
    const read=async(name:string)=>decodeEastAsset(await proof.original.checked(name))
    const paths=await read('paths.rc') as Paths
    const context=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:160}):()=>{}})
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
    const stage=new Scene(),outer=new Scene(),crossings=new Group(),landmarks=new Group(),layer=new Group()
    stage.add(layer,landmarks);layer.add(crossings)
    const metrosilta=createMetrosilta(crossings,paths.metrosilta,true,data.directions,true)
    assert.ok(metrosilta)
    const redi=createRedi(true,true,true,true),kala=createKalasatama('high',true),model=createM300({detail:'far'})
    landmarks.add(redi.group,kala.group);outer.add(model.group)
    t.after(()=>{
      model.dispose();redi.dispose();kala.dispose()
      for(const o of crossings.children)o.userData.dispose?.()
      if(descriptor)Object.defineProperty(globalThis,'document',descriptor);else Reflect.deleteProperty(globalThis,'document')
    })
    const args={data,approaches:paths.metrosilta,stage,outer,landmarks,crossings,metrosilta,redi,kala}
    const owner=await sornRediCabHandoffStudy(proof,args)
    assert.ok(owner);assert.equal(owner.publicationApproved,false);assert.equal(owner.matchedOptics,false)
    assert.equal(await sornRediCabHandoffStudy({...proof},args),undefined)
    assert.equal(await sornRediCabHandoffStudy(proof,{...args,redi:{...redi}}),undefined)
    assert.equal(await sornRediCabHandoffStudy(proof,{...args,kala:{...kala}}),undefined)
    assert.equal(await sornRediCabHandoffStudy(proof,{...args,stage:outer}),undefined)
    const touched=await releasedMetroFiles(meta.revision,meta.appSource,async k=>{
      if(k!=='tiles/8_-11.rc')return load(k)
      const a=new Uint8Array(await load(k));a[41]^=1;return a.buffer
    })
    assert.ok(touched)
    const copied=await openLocalCorridorBase(touched,original,host)
    assert.ok(copied.accepted)
    assert.equal(await sornRediCabHandoffStudy(copied,args),undefined)
    const crossing=originalEastSornApproach(metrosilta,data.directions,paths.metrosilta,stage,crossings,0)
    const deck=originalRediMetro(redi,stage,landmarks),platform=originalKalasatamaCabPlatform(kala,stage,landmarks)
    assert.ok(crossing&&deck&&platform)
    assert.equal(originalEastSornApproach(metrosilta,data.directions,paths.metrosilta,stage,crossings,1),undefined)
    const p=sornOriginalEastCab,service=metroEastCabPractice(data),route=service.routes[0]
    const wrong=new MetroJourney(service,[])
    wrong.start({mode:'drive',direction:1,index:service.routes[1].stops.findIndex(s=>s.code==='H0026'),line:'M1',time:302400})
    assert.equal(owner.at(wrong,wrong.train!),undefined)
    wrong.start({mode:'drive',direction:0,index:10,line:'M2',time:302400})
    assert.equal(owner.at(wrong,wrong.train!),undefined)
    const camera=new PerspectiveCamera(64,16/9,.045,8000),cast=new Raycaster(),origin=new Vector3(),down=new Vector3(0,-1,0)
    stage.updateMatrixWorld(true)
    let approachHit=0,rediHit=0,maxDelta=0
    for(let s=p.witnessedEnd+.051;s<=p.kala+.125;s+=.25){
      const rail=route.pose(s)
      for(const d of [-.762,.762]){
        cast.near=0;cast.far=3
        cast.set(origin.set(rail.x-rail.tz*d,rail.y+2,rail.z+rail.tx*d),down)
        const hit=cast.intersectObject(s<p.approachEnd?crossing[0]:deck.rail)
          .find(h=>Math.abs(h.point.y-rail.y)<.13)
        assert.ok(hit,'existing steel must exist in the matching owner at '+s+'/'+d)
        maxDelta=Math.max(maxDelta,Math.abs(hit.point.y-rail.y))
        if(s<p.approachEnd)approachHit++;else rediHit++
      }
    }
    assert.deepEqual([approachHit,rediHit],[2956,522]);assert.ok(maxDelta<.002)
    let seamHit=0
    const measured:Record<string,number>={}
    for(let i=-100;i<=100;i++){
      const n=i*.001,r=route.pose(p.approachEnd+n)
      for(const d of [-.762,.762]){
        cast.near=0;cast.far=3
        cast.set(origin.set(r.x-r.tz*d,r.y+2,r.z+r.tx*d),down)
        const bearing=(part:(typeof crossing)[number])=>cast.intersectObject(part).some(h=>Math.abs(h.point.y-r.y)<.03)
        const old=bearing(crossing[0]),next=bearing(deck.rail)
        assert.ok(old||next,'no missing running rail at the authored join '+n+'/'+d)
        if(next&&measured[String(d)]===undefined)measured[String(d)]=i
        if(Math.abs(n)>rediRailJoinHalf)assert.ok(n<0?old:next,'outside the transition the active nominal owner must own this rail')
        seamHit++
      }
    }
    assert.deepEqual([measured['-0.762'],measured['0.762']],[-8,8])
    // Independent obstruction checks of the authored REDI near/far building
    // and platform. No scene draw or clipping change is used to make these pass.
    let bodyProbes=0
    for(let s=p.approachEnd-8;s<=p.kala+43;s+=.5){
      const r=route.pose(s)
      for(const side of [-1,1])for(const dy of [.25,.85,1.10,1.75,2.5,3.35]){
        cast.near=.03;cast.far=1.58
        const out=new Vector3(r.tz*side,0,-r.tx*side)
        cast.set(origin.set(r.x,r.y+dy,r.z),out)
        const obstacle=cast.intersectObjects([redi.group,kala.group],true)[0]
        assert.equal(obstacle,undefined,'REDI/platform body clip at '+s+'/'+dy+'/'+side)
        bodyProbes++
      }
    }
    let doorFloors=0
    for(const ds of [-.60,0,.60])for(let i=0;i<M300_DOORS.length;i++){
      const f=m300DoorFrame(route,p.kala+ds,i,'right',1)
      assert.ok(f)
      cast.near=.015;cast.far=.87
      cast.set(f.sill.clone().add(new Vector3(0,.54,0)),f.out)
      assert.equal(cast.intersectObjects([redi.group,kala.group],true).length,0,'REDI/platform blocks right door '+ds+'/'+i)
      const y=route.stations[11].platform[0][1],foot=f.sill.clone().addScaledVector(f.out,.85)
      cast.near=0;cast.far=2
      cast.set(foot.setY(y+1),down)
      assert.ok(cast.intersectObject(kala.group,true).some(h=>Math.abs(h.point.y-y)<.10),'missing actual platform at '+ds+'/'+i)
      doorFloors++
    }
    assert.equal(doorFloors,36)

    const road=new Group(),otherCity=new Group(),hostGroup=new Group()
    stage.add(road,otherCity)
    paths.bridges=fitBridges(paths.bridges,paths.routes)
    const routes=dutyRoutes(routesFrom(paths),paths.turns),table=new DutyTable(routes,await read('timetable.rc'),paths.turns)
    const out=[]
    for(const hz of [15,60]){
      const j=new MetroJourney(service,[]),g=new Session(routes,table),dt=1/hz
      j.start({mode:'drive',direction:0,index:10,line:'M1',time:302400})
      const f=j.train!,run=f.run
      let farViews=0,nearViews=0,views=0,approachViews=0,rediViews=0,doors=0,arrival=0,leftBefore=false
      const lens=()=>{
        model.update(route,f.s,f.doors,route.stops[f.stop??f.next].side)
        const eye=model.cab()
        camera.position.set(eye.x,eye.y,eye.z)
        camera.rotation.set(-.12,Math.atan2(-eye.tx,-eye.tz),0,'YXZ')
        metrosilta.update(eye);redi.update({night:.48},camera)
        return eye
      }
      const lease=g.beginMetroSurface(j.clock,lens());assert.ok(lease)
      assert.equal(owner.at(j,f),undefined,'the prior lip is separately owned')
      assert.ok(j.toggleDoors())
      const draw=()=>{
        const eye=lens(),a=owner.at(j,f)
        assert.ok(g.stepMetroSurface(lease,j.clock,eye))
        if(deck.near.every(p=>!p.visible))farViews++;else nearViews++
        if(f.s<=p.witnessedEnd){assert.equal(a,undefined);leftBefore=true;return}
        assert.ok(a)
        if(Math.abs(f.s-p.approachEnd)<=rediRailJoinHalf)assert.deepEqual(a.physicalRail,[crossing[0],deck.rail])
        else if(f.s<p.approachEnd)assert.equal(a.physicalRail,crossing)
        else assert.deepEqual(a.physicalRail,[deck.rail])
        if(f.s<p.approachEnd)approachViews++;else rediViews++
        assert.equal(a.farRedi,deck.far);assert.equal(a.nearRedi,deck.near)
        assert.equal(a.platform,platform.parts)
        assert.ok(a.physicalRail[0].visible)
        if(f.s>p.approachEnd)assert.ok(deck.near.some(p=>p.visible))
        assert.ok(deck.rail.visible&&deck.far.visible)
        const display={localClippingEnabled:false}
        const originalCamera=camera
        assert.ok(drawMetroInNativeStage(display,stage,hostGroup,[model.group],()=>{
          assert.equal(camera,originalCamera);assert.equal(hostGroup.parent,stage)
          assert.equal(model.group.parent,hostGroup);assert.equal(road.parent,stage);assert.equal(otherCity.parent,stage)
          assert.equal(deck.root.parent,landmarks);assert.equal(deck.rail.parent,deck.root)
          assert.equal(platform.root.parent,landmarks)
          assert.ok(crossing.every(x=>x.parent===crossings))
          assert.equal(g.clock,j.clock);assert.equal(g.walker,null)
          return true
        }))
        assert.equal(model.group.parent,outer)
        assert.equal(display.localClippingEnabled,false)
        views++
      }
      for(let k=0;k<160*hz;k++){
        const distance=p.kala-f.s,speed=f.speed,next=Math.min(route.limit(f.s),speed+1.12*dt)
        const now=speed*speed/2.5,later=(speed+next)*dt/2+next*next/2.5
        const brake=distance<280&&speed>11||distance<=(now+later)/2+.55
        j.advance(dt,brake?{brake:1}:{power:1})
        assert.equal(f.run,run)
        if(f.speed>0)assert.equal(f.doors,0)
        if(k%(hz/5)===0)draw()
        if(f.stop===11){
          arrival=f.s
          assert.ok(Math.abs(f.s-p.kala)<.60)
          assert.equal(f.speed,0);assert.ok(j.toggleDoors())
          for(let i=0;i<hz*2;i++){
            j.advance(dt,{power:1})
            if(i%(hz/5)===0)draw()
            assert.equal(f.speed,0)
          }
          assert.equal(f.doors,1);doors=f.doors
          break
        }
      }
      assert.ok(leftBefore&&farViews>0&&nearViews>0&&approachViews>30&&rediViews>20&&doors===1)
      assert.equal(owner.at(j,{...f}),undefined)
      const stopped={s:f.s,speed:f.speed,stop:f.stop,doors:f.doors}
      Object.assign(f,{s:p.approachEnd,stop:undefined,doors:0})
      assert.deepEqual(owner.at(j,f)?.physicalRail,[crossing[0],deck.rail])
      Object.assign(f,stopped)
      const clone=deck.rail.clone();stage.add(clone);assert.equal(owner.at(j,f),undefined);clone.removeFromParent()
      outer.add(platform.root);assert.equal(owner.at(j,f),undefined);landmarks.add(platform.root)
      const prev=f.s;f.s=p.kala+.001;assert.equal(owner.at(j,f),undefined);f.s=prev
      assert.ok(g.releaseMetroSurface(lease))
      out.push({hz,views,approachViews,rediViews,farViews,nearViews,arrival,doors})
    }
    t.diagnostic(JSON.stringify({app:meta.publishCommit,city:meta.revision,approachHit,rediHit,seamHit,measured,maxDelta,bodyProbes,doorFloors,controls:out,optics:false}))
  })
