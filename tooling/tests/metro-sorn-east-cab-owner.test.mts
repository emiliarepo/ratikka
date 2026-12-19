import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash,webcrypto} from 'node:crypto'
import {test} from 'node:test'
import {Group,Mesh,PerspectiveCamera,Scene} from 'three'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {activateReleasedEast,decodeEastAsset} from '../web/metro/east-access/contract.js'
import {openLocalCorridorBase} from '../web/metro/access/signed-local-corridor.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {sornEastCabOwnerStudy,sornOriginalEastCab} from '../web/metro/access/sorn-east-cab-owner.js'
import {drawMetroInNativeStage} from '../web/metro/access/native-stage-frame.js'
import {createMetrosilta,originalEastSornApproach} from '../web/metrosilta/index.js'
import {createBores} from '../web/metro/bore/index.js'
import {createStations} from '../web/metro/stations/index.js'
import {createM300} from '../web/metro/m300/index.js'
import {m300DoorFrame,M300_FLOOR} from '../web/metro/m300/geometry.js'
import {metroEastCabPractice,metroService} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {routesFrom} from '../web/core/route.js'
import {Session} from '../web/core/session.js'
import {DutyTable,dutyRoutes} from '../web/core/duties.js'
import {fitBridges} from '../web/bridges/index.js'

const packageRoot=process.env.RATIKKA_SIGNED_MANUAL_PACKAGE
const oldOptics=process.env.RATIKKA_SORN_OPTICAL_FIXTURE
const oldReceipt=process.env.RATIKKA_SORN_OPTICAL_RECEIPT
type Paths=Parameters<typeof routesFrom>[0]&{metrosilta:unknown;bridges:Parameters<typeof fitBridges>[0];
  turns:Parameters<typeof dutyRoutes>[1];routes:Parameters<typeof fitBridges>[1]}
test('original eastbound Sörnäinen lip keeps its matching Stage rail through the historic optical prefix only',
  {skip:!packageRoot},async t=>{
    if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto})
    const meta=JSON.parse(readFileSync(join(packageRoot!,'delivery/local-only.json'),'utf-8'))
    const raw=(name:string)=>Uint8Array.from(readFileSync(join(packageRoot!,name))).buffer
    const load=async(name:string)=>raw('delivery/'+(name==='release.json'?name:'city/'+name))
    const files=await releasedMetroFiles(meta.revision,meta.appSource,load);assert.ok(files)
    if(oldOptics){
      const before=JSON.parse(readFileSync(join(oldOptics,'release.json'),'utf8'))
      assert.deepEqual(Object.entries(files.hashMap).filter(([k,v])=>before[k]!==v).map(([k])=>k),['metro-world.rc'])
    }
    if(oldReceipt){
      const archived=readFileSync(oldReceipt)
      assert.equal(createHash('sha256').update(archived).digest('hex'),'64636c77402ea5fffca4c6238e8121cd4d69bfbe7a7dc860cbaa6d435ca4634d')
      const prior=JSON.parse(archived.toString())
      assert.equal(prior.measurement.boundaryS,sornOriginalEastCab.lip)
      assert.equal(prior.stop.s,sornOriginalEastCab.witnessedEnd)
      assert.equal(prior.stop.count.foreign,0)
    }
    const host={hostname:'127.0.0.1',pathname:'/',search:'',hash:''}
    const original=async()=>raw('package/dist/metro/access/local-base-companion.rc')
    const proof=await openLocalCorridorBase(files,original,host)
    const metro=await activateReleasedEast(proof.original),fit=gradePrototype(metro)
    metro.stations=fit.stations;metro.directions=fit.directions
    const read=async(name:string)=>decodeEastAsset(await proof.original.checked(name))
    const paths=await read('paths.rc') as Paths
    const stage=new Scene(),outer=new Scene(),crossings=new Group(),landmarks=new Group(),camera=new PerspectiveCamera(64,16/9,.045,8000)
    stage.add(crossings,landmarks)
    const metrosilta=createMetrosilta(crossings,paths.metrosilta,true,metro.directions,true)
    assert.ok(metrosilta)
    const context=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:160}):()=>{}})
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
    const bores=createBores(metro.directions,metro.stations,'high')
    const stations=createStations(metro.stations.filter(s=>s.id==='1000106'),'high',false,metro.stations)
    const model=createM300({detail:'far'})
    outer.add(bores.group,stations.group,model.group)
    t.after(()=>{
      bores.dispose();stations.dispose();model.dispose()
      for(const o of crossings.children)o.userData.dispose?.()
      if(descriptor)Object.defineProperty(globalThis,'document',descriptor);else Reflect.deleteProperty(globalThis,'document')
    })
    const args={data:metro,approaches:paths.metrosilta,scene:stage,outer,landmarks,crossings,metrosilta,bores,stations}
    const owner=await sornEastCabOwnerStudy(proof,args)
    assert.ok(owner)
    assert.equal(owner.publicationApproved,false)
    assert.equal(owner.fullApproachQualified,false)
    assert.equal(await sornEastCabOwnerStudy({...proof},args),undefined)
    assert.equal(await sornEastCabOwnerStudy(proof,{...args,scene:outer}),undefined)
    assert.equal(await sornEastCabOwnerStudy(proof,{...args,approaches:structuredClone(paths.metrosilta)}),undefined)
    const corrupt=await releasedMetroFiles(meta.revision,meta.appSource,async n=>{
      if(n!=='tiles/6_-12.rc')return load(n)
      const b=new Uint8Array(await load(n));b[41]^=1;return b.buffer
    })
    assert.ok(corrupt)
    const badProof=await openLocalCorridorBase(corrupt,original,host)
    assert.ok(badProof.accepted)
    assert.equal(await sornEastCabOwnerStudy(badProof,args),undefined,'valid signature does not excuse altered archived lip bytes')
    const rails=originalEastSornApproach(metrosilta,metro.directions,paths.metrosilta,stage,crossings,0)
    assert.ok(rails)
    const shape=createHash('sha256')
    for(const part of rails){
      assert.ok(part instanceof Mesh)
      for(const buffer of [part.geometry.getAttribute('position'),part.geometry.index]){
        assert.ok(buffer&&'array' in buffer)
        const a=buffer.array
        shape.update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength))
      }
    }
    assert.equal(shape.digest('hex'),'8b3e483010152b4c4c4dac22e646016179ccb2946619d31009db4c168f2c54e8',
      'original sealed crossing rail positions and indices have not changed')
    assert.equal(originalEastSornApproach(metrosilta,metro.directions,paths.metrosilta,stage,crossings,1),undefined)
    const p=sornOriginalEastCab,service=metroEastCabPractice(metro)
    const roads=new Group(),bridge=new Group()
    stage.add(roads,bridge)
    paths.bridges=fitBridges(paths.bridges,paths.routes)
    const routes=dutyRoutes(routesFrom(paths),paths.turns),table=new DutyTable(routes,await read('timetable.rc'),paths.turns)
    const cpu=[]
    for(const hz of [15,60]){
      const j=new MetroJourney(service,stations.obstacles),g=new Session(routes,table),dt=1/hz
      j.start({mode:'drive',direction:0,line:'M1',index:10,time:302400})
      const f=j.train!,run=f.run
      assert.equal(run.id,'2026-12-17/31M1_20261214_To_1_1125')
      assert.equal(f.s,p.start);assert.equal(f.doors,1);assert.equal(f.speed,0)
      const update=()=>{
        const target=j.route.stops[f.stop??f.next]
        model.update(j.route,f.s,f.doors,target.side)
        const eye=model.cab()
        camera.position.set(eye.x,eye.y,eye.z)
        camera.rotation.set(-.12,Math.atan2(-eye.tx,-eye.tz),0,'YXZ')
        bores.update(eye);stations.update(eye);metrosilta.update(eye)
        return eye
      }
      const baseEye=update(),token=g.beginMetroSurface(j.clock,baseEye)
      assert.ok(token)
      const hold=new Group(),trace=new Map<string,number>()
      let maxSeam=0,missed=0,lipStop=false,done=false,gapFrom=0,clockReleased=false,arrive=0,doorCases=0
      const elided=await sornEastCabOwnerStudy(proof,{...args,bores:{...bores}})
      assert.ok(elided)
      assert.equal(elided.at(j,f),undefined,'looks alike but is not the authenticated bore builder')
      assert.equal(owner.at(j,{...f}),undefined)
      const first=owner.at(j,f)
      assert.ok(first&&first.span.rail==='bore')
      const clone=rails[0].clone();stage.add(clone)
      assert.equal(owner.at(j,f),undefined);clone.removeFromParent()
      outer.add(rails[0]);assert.equal(owner.at(j,f),undefined);crossings.add(rails[0])
      const r=new MetroJourney(service,stations.obstacles)
      r.start({mode:'drive',direction:0,line:'M2',index:10,time:302400})
      assert.equal(owner.at(r,r.train!),undefined)
      const ride=new MetroJourney(metroService(metro),stations.obstacles)
      ride.start({mode:'ride',direction:0,line:'M1',index:10,time:302400})
      assert.equal(owner.at(ride,ride.train!),undefined)
      const draw=()=>{
        const eye=update(),a=owner.at(j,f)
        if(f.s>p.witnessedEnd){
          assert.equal(a,undefined)
          if(!clockReleased){assert.ok(g.releaseMetroSurface(token));clockReleased=true;gapFrom=f.s}
          return
        }
        assert.ok(a)
        const walls=a.span.rail
        trace.set(walls,(trace.get(walls)??0)+1)
        assert.ok(g.stepMetroSurface(token,j.clock,eye))
        assert.equal(a.retained,rails)
        assert.ok(rails[0].visible&&rails.every(part=>part.parent===crossings))
        const sameCamera=camera
        const display={localClippingEnabled:false}
        assert.ok(drawMetroInNativeStage(display,stage,hold,[...a.borrow,model.group],()=>{
          assert.equal(camera,sameCamera)
          assert.equal(hold.parent,stage)
          assert.equal(roads.parent,stage);assert.equal(bridge.parent,stage)
          assert.equal(model.group.parent,hold);assert.ok(rails.every(part=>part.parent===crossings))
          assert.equal(g.clock,j.clock);assert.equal(g.walker,null)
          return true
        }))
        assert.equal(model.group.parent,outer)
        assert.equal(display.localClippingEnabled,false)
      }
      draw()
      for(let k=0;k<hz;k++){
        j.advance(dt,{power:1})
        assert.equal(f.s,p.start);assert.equal(f.doors,1)
        if(k%(hz/5)===0)draw()
      }
      assert.ok(j.toggleDoors());doorCases++
      let prev=f.s,prior=update()
      for(let k=0;k<180*hz&&!done;k++){
        const destination=lipStop?p.kala:p.witnessedEnd-1.1
        const v=f.speed,remaining=destination-f.s
        const next=Math.min(j.route.limit(f.s),v+1.12*dt)
        const now=v*v/2.5,later=(v+next)*dt/2+next*next/2.5
        const braking=remaining<280&&v>11||remaining<=(now+later)/2+.55
        j.advance(dt,braking?{brake:1}:{power:1})
        assert.equal(f.run,run)
        if(f.speed>0)assert.equal(f.doors,0)
        if(prev<p.lip&&f.s>=p.lip){
          const eye=update()
          maxSeam=Math.hypot(eye.x-prior.x,eye.y-prior.y,eye.z-prior.z)
          assert.ok(maxSeam<.95)
          draw()
        }
        if(k%(hz/5)===0)draw()
        if(f.s>=p.lip-1&&f.s<=p.lip+1)prior=update()
        if(!lipStop&&f.speed===0&&remaining<2&&f.s>p.lip){
          assert.equal(f.stop,undefined)
          assert.equal(j.toggleDoors(),false,'cannot open the cab train at the plain track called a lip')
          lipStop=true;doorCases++
        }
        if(f.s>p.witnessedEnd&&!clockReleased)draw()
        if(f.stop===11){
          assert.equal(f.speed,0);assert.equal(f.doors,0)
          assert.ok(Math.abs(f.s-p.kala)<2)
          assert.ok(j.toggleDoors());doorCases++
          for(let i=0;i<hz*2;i++){
            j.advance(dt,{power:1})
            assert.equal(f.speed,0)
            assert.equal(owner.at(j,f),undefined,'REDI and the arrival platform are not this renderer scope')
          }
          assert.equal(f.doors,1)
          const edge=m300DoorFrame(j.route,f.s,6,'right',f.doors)
          assert.ok(edge&&Math.abs(edge.sill.y-(j.route.pose(f.s).y+M300_FLOOR))<.12)
          arrive=f.s;done=true
        }
        assert.ok(f.s>=prev-1e-7);prev=f.s
        if(f.s>p.approachEnd&&!lipStop)missed++
      }
      assert.ok(done&&lipStop&&clockReleased&&missed===0&&maxSeam>0&&gapFrom>p.witnessedEnd)
      assert.ok((trace.get('bore')??0)>60&&(trace.get('city-sornainen-approach')??0)>15)
      cpu.push({hz,native:Object.fromEntries(trace),maxSeam,gapFrom,arrive,doorCases,
        unqualifiedApproach:p.approachEnd-p.witnessedEnd,untestedPlatformRights:true})
    }
    t.diagnostic(JSON.stringify({app:meta.publishCommit,city:meta.revision,cpu,p,accepted:false}))
  })
